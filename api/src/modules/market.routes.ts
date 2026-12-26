import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { db, runInTransaction } from "../db/database.js";
import { createRateLimiter, optionalAuth, requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler, parseOrThrow } from "../middleware/errors.js";
import {
  addLedgerEntry,
  addVaultItem,
  BANK_TIERS,
  computeChangePct,
  computeMinNextBid,
  consumeReadyVaultItems,
  createNotification,
  getAuctionById,
  getBankStatusForUser,
  getExchangeItemWithStock,
  mapAuctionRow,
  MAX_SAFE_CURRENCY,
  settleExpiredAuctions,
} from "../services/economy.js";
import { withLock, withLocks } from "../services/locks.js";
import { wsHub } from "../services/wsHub.js";
import type {
  Auction,
  ExchangeItem,
  ItemCategory,
  PricePoint,
  Rarity,
  Stock,
  StockHolding,
  StockSymbol,
  VaultItem,
  VaultSource,
  VaultStatus,
} from "../types/models.js";

const router = Router();

const tradeRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 60,
  keyPrefix: "trade",
});

const exchangeQuerySchema = z
  .object({
    category: z.enum(["ore", "relic", "essence", "gear", "consumable", ""]).optional(),
    q: z.string().trim().max(64).optional(),
  })
  .strict();

const historyQuerySchema = z
  .object({
    range: z.enum(["1h", "24h", "7d"]).optional().default("24h"),
  })
  .strict();

const instantBuySchema = z
  .object({
    itemId: z.string().min(1).max(64),
    quantity: z.number().int().min(1).max(10_000),
    maxUnitPrice: z.number().int().min(1).max(MAX_SAFE_CURRENCY).optional(),
  })
  .strict();

const instantSellSchema = z
  .object({
    itemId: z.string().min(1).max(64),
    quantity: z.number().int().min(1).max(10_000),
    minUnitPrice: z.number().int().min(1).max(MAX_SAFE_CURRENCY).optional(),
  })
  .strict();

const auctionsQuerySchema = z
  .object({
    status: z.enum(["active", "sold", "expired", "cancelled"]).optional().default("active"),
    q: z.string().trim().max(64).optional(),
    sort: z.enum(["ending", "price", "newest"]).optional().default("ending"),
  })
  .strict();

const createAuctionSchema = z
  .object({
    itemId: z.string().min(1).max(64),
    quantity: z.number().int().min(1).max(1000),
    startingBid: z.number().int().min(1).max(1_000_000_000),
    durationHours: z.union([
      z.literal(1),
      z.literal(6),
      z.literal(12),
      z.literal(24),
      z.literal(48),
    ]),
  })
  .strict();

const bidAuctionSchema = z
  .object({
    amount: z.number().int().min(1).max(MAX_SAFE_CURRENCY),
  })
  .strict();

const bankAmountSchema = z
  .object({
    amount: z.number().int().min(1).max(MAX_SAFE_CURRENCY),
  })
  .strict();

const emptyBodySchema = z.object({}).strict();

const stockTradeSchema = z
  .object({
    symbol: z.enum(["GLAC", "BORE", "CRYO", "NORD"]),
    side: z.enum(["buy", "sell"]),
    shares: z.number().int().min(1).max(10_000),
  })
  .strict();

const vaultQuerySchema = z
  .object({
    status: z.enum(["ready", "queued_mc", "claimed", ""]).optional(),
  })
  .strict();

// --- EXCHANGE (Piața de Gheață) ---

router.get(
  "/api/exchange",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(exchangeQuerySchema, req.query);
    const userId = req.auth?.userId;

    const conditions: string[] = [];
    const params: string[] = [];

    if (query.category && query.category.length > 0) {
      conditions.push("category = ?");
      params.push(query.category);
    }
    if (query.q && query.q.length > 0) {
      conditions.push("(LOWER(name) LIKE ? OR LOWER(item_id) LIKE ?)");
      const like = `%${query.q.toLowerCase()}%`;
      params.push(like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = db
      .prepare(
        `SELECT item_id, name, category, rarity, icon_key, buy_price, sell_price,
                open_price_24h, volume_24h, liquidity, updated_at
         FROM exchange_items
         ${whereClause}
         ORDER BY buy_price ASC`
      )
      .all(...params) as {
      item_id: string;
      name: string;
      category: ItemCategory;
      rarity: Rarity;
      icon_key: string;
      buy_price: number;
      sell_price: number;
      open_price_24h: number;
      volume_24h: number;
      liquidity: number;
      updated_at: string;
    }[];

    const stockMap = new Map<string, number>();
    if (userId) {
      const heldRows = db
        .prepare(
          `SELECT item_id, SUM(quantity) AS total
           FROM vault_items
           WHERE user_id = ? AND status = 'ready'
           GROUP BY item_id`
        )
        .all(userId) as { item_id: string; total: number }[];
      for (const h of heldRows) {
        stockMap.set(h.item_id, h.total);
      }
    }

    const items: ExchangeItem[] = rows.map((r) => ({
      itemId: r.item_id,
      name: r.name,
      category: r.category,
      rarity: r.rarity,
      iconKey: r.icon_key,
      buyPrice: r.buy_price,
      sellPrice: r.sell_price,
      volume24h: r.volume_24h,
      liquidity: r.liquidity,
      change24hPct: computeChangePct(r.buy_price, r.open_price_24h),
      stockHeld: stockMap.get(r.item_id) ?? 0,
      updatedAt: r.updated_at,
    }));

    res.status(200).json({ items, serverTs: new Date().toISOString() });
  })
);

router.get(
  "/api/exchange/:itemId/history",
  asyncHandler(async (req, res) => {
    const itemId = String(req.params.itemId ?? "").trim();
    const query = parseOrThrow(historyQuerySchema, req.query);

    const exists = db
      .prepare(`SELECT item_id FROM exchange_items WHERE item_id = ?`)
      .get(itemId);
    if (!exists) {
      throw new AppError(404, "NOT_FOUND", "Obiectul nu există pe Piața de Gheață.");
    }

    const rangeMs =
      query.range === "1h"
        ? 3600 * 1000
        : query.range === "7d"
          ? 7 * 24 * 3600 * 1000
          : 24 * 3600 * 1000;
    const cutoffIso = new Date(Date.now() - rangeMs).toISOString();

    let rows = db
      .prepare(
        `SELECT ts, buy_price, sell_price, volume
         FROM exchange_price_history
         WHERE item_id = ? AND ts >= ?
         ORDER BY ts ASC`
      )
      .all(itemId, cutoffIso) as {
      ts: string;
      buy_price: number;
      sell_price: number;
      volume: number;
    }[];

    if (rows.length === 0) {
      rows = db
        .prepare(
          `SELECT ts, buy_price, sell_price, volume
           FROM exchange_price_history
           WHERE item_id = ?
           ORDER BY ts DESC
           LIMIT 12`
        )
        .all(itemId) as typeof rows;
      rows.reverse();
    }

    const points: PricePoint[] = rows.map((r) => ({
      ts: r.ts,
      buyPrice: r.buy_price,
      sellPrice: r.sell_price,
      volume: r.volume,
    }));

    res.status(200).json({ itemId, range: query.range, points });
  })
);

router.post(
  "/api/exchange/instant-buy",
  requireAuth,
  tradeRateLimiter,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(instantBuySchema, req.body);
    const userId = req.auth!.userId;

    const result = await withLocks([`account:${userId}`, `exchange:${body.itemId}`], () =>
      runInTransaction(() => {
        const item = db
          .prepare(
            `SELECT item_id, name, buy_price, sell_price, open_price_24h, volume_24h, liquidity
             FROM exchange_items
             WHERE item_id = ?`
          )
          .get(body.itemId) as
          | {
              item_id: string;
              name: string;
              buy_price: number;
              sell_price: number;
              open_price_24h: number;
              volume_24h: number;
              liquidity: number;
            }
          | undefined;

        if (!item) {
          throw new AppError(404, "NOT_FOUND", "Obiectul nu există pe Piața de Gheață.");
        }

        if (body.maxUnitPrice !== undefined && item.buy_price > body.maxUnitPrice) {
          throw new AppError(
            409,
            "CONFLICT",
            `Prețul curent (${item.buy_price} Glaci) depășește limita ta (${body.maxUnitPrice} Glaci).`
          );
        }

        const totalCost = item.buy_price * body.quantity;
        if (!Number.isSafeInteger(totalCost) || totalCost > MAX_SAFE_CURRENCY) {
          throw new AppError(400, "VALIDATION_ERROR", "Valoarea tranzacției depășește limita permisă.");
        }

        const user = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(userId) as {
          glaci: number;
        };
        if (user.glaci < totalCost) {
          throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu ai suficienți Glaci pentru această achiziție.");
        }

        const nowIso = new Date().toISOString();
        const newPurse = user.glaci - totalCost;
        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);

        const vaultItem = addVaultItem({
          userId,
          itemId: item.item_id,
          quantity: body.quantity,
          source: "exchange",
        });

        // Price impact from buy pressure
        const impactPct = Math.min(0.05, (body.quantity / Math.max(100, item.liquidity)) * 0.12);
        const nextBuy = Math.max(1, Math.min(MAX_SAFE_CURRENCY, Math.ceil(item.buy_price * (1 + impactPct))));
        const nextSell = Math.max(1, Math.min(nextBuy, Math.round(nextBuy * 0.94)));
        const nextVolume = item.volume_24h + body.quantity;

        db.prepare(
          `UPDATE exchange_items
           SET buy_price = ?, sell_price = ?, volume_24h = ?, updated_at = ?
           WHERE item_id = ?`
        ).run(nextBuy, nextSell, nextVolume, nowIso, item.item_id);

        db.prepare(
          `INSERT INTO exchange_price_history (id, item_id, ts, buy_price, sell_price, volume)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(
          `eph_${crypto.randomUUID().slice(0, 12)}`,
          item.item_id,
          nowIso,
          nextBuy,
          nextSell,
          body.quantity
        );

        addLedgerEntry({
          userId,
          kind: "exchange_buy",
          deltaGlaci: -totalCost,
          balanceAfter: newPurse,
          refId: vaultItem.id,
          note: `Cumpărare Piață: ${body.quantity}x ${item.name} @ ${item.buy_price}`,
          createdAt: nowIso,
        });

        const updatedItem = getExchangeItemWithStock(item.item_id, userId)!;
        return {
          item: updatedItem,
          spentGlaci: totalCost,
          purseGlaci: newPurse,
          vaultItem,
        };
      })
    );

    wsHub.broadcastPublic("exchange_tick", {
      items: [
        {
          itemId: result.item.itemId,
          buyPrice: result.item.buyPrice,
          sellPrice: result.item.sellPrice,
          change24hPct: result.item.change24hPct,
          volume24h: result.item.volume24h,
        },
      ],
    });

    res.status(200).json(result);
  })
);

router.post(
  "/api/exchange/instant-sell",
  requireAuth,
  tradeRateLimiter,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(instantSellSchema, req.body);
    const userId = req.auth!.userId;

    const result = await withLocks([`account:${userId}`, `exchange:${body.itemId}`], () =>
      runInTransaction(() => {
        const item = db
          .prepare(
            `SELECT item_id, name, buy_price, sell_price, open_price_24h, volume_24h, liquidity
             FROM exchange_items
             WHERE item_id = ?`
          )
          .get(body.itemId) as
          | {
              item_id: string;
              name: string;
              buy_price: number;
              sell_price: number;
              open_price_24h: number;
              volume_24h: number;
              liquidity: number;
            }
          | undefined;

        if (!item) {
          throw new AppError(404, "NOT_FOUND", "Obiectul nu există pe Piața de Gheață.");
        }

        if (body.minUnitPrice !== undefined && item.sell_price < body.minUnitPrice) {
          throw new AppError(
            409,
            "CONFLICT",
            `Prețul curent de vânzare (${item.sell_price} Glaci) este sub limita ta (${body.minUnitPrice} Glaci).`
          );
        }

        const remainingVaultQty = consumeReadyVaultItems(userId, item.item_id, body.quantity);
        if (remainingVaultQty < 0) {
          throw new AppError(
            409,
            "INSUFFICIENT_FUNDS",
            "Nu ai suficiente obiecte disponibile ('ready') în Seiful Offline."
          );
        }

        const earnedGlaci = item.sell_price * body.quantity;
        const user = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(userId) as {
          glaci: number;
        };
        const newPurse = Math.min(MAX_SAFE_CURRENCY, user.glaci + earnedGlaci);
        const nowIso = new Date().toISOString();

        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);

        const impactPct = Math.min(0.05, (body.quantity / Math.max(100, item.liquidity)) * 0.12);
        const nextBuy = Math.max(1, Math.floor(item.buy_price * (1 - impactPct)));
        const nextSell = Math.max(1, Math.min(nextBuy, Math.round(nextBuy * 0.94)));
        const nextVolume = item.volume_24h + body.quantity;

        db.prepare(
          `UPDATE exchange_items
           SET buy_price = ?, sell_price = ?, volume_24h = ?, updated_at = ?
           WHERE item_id = ?`
        ).run(nextBuy, nextSell, nextVolume, nowIso, item.item_id);

        db.prepare(
          `INSERT INTO exchange_price_history (id, item_id, ts, buy_price, sell_price, volume)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(
          `eph_${crypto.randomUUID().slice(0, 12)}`,
          item.item_id,
          nowIso,
          nextBuy,
          nextSell,
          body.quantity
        );

        addLedgerEntry({
          userId,
          kind: "exchange_sell",
          deltaGlaci: earnedGlaci,
          balanceAfter: newPurse,
          refId: item.item_id,
          note: `Vânzare Piață: ${body.quantity}x ${item.name} @ ${item.sell_price}`,
          createdAt: nowIso,
        });

        const updatedItem = getExchangeItemWithStock(item.item_id, userId)!;
        return {
          item: updatedItem,
          earnedGlaci,
          purseGlaci: newPurse,
          remainingVaultQty,
        };
      })
    );

    wsHub.broadcastPublic("exchange_tick", {
      items: [
        {
          itemId: result.item.itemId,
          buyPrice: result.item.buyPrice,
          sellPrice: result.item.sellPrice,
          change24hPct: result.item.change24hPct,
          volume24h: result.item.volume24h,
        },
      ],
    });

    res.status(200).json(result);
  })
);

// --- AUCTIONS (Licitații Mitice) ---

router.get(
  "/api/auctions",
  asyncHandler(async (req, res) => {
    await settleExpiredAuctions();
    const query = parseOrThrow(auctionsQuerySchema, req.query);

    const conditions = ["a.status = ?"];
    const params: string[] = [query.status];

    if (query.q && query.q.length > 0) {
      conditions.push("(LOWER(ei.name) LIKE ? OR LOWER(s.username) LIKE ?)");
      const like = `%${query.q.toLowerCase()}%`;
      params.push(like, like);
    }

    const orderBy =
      query.sort === "price"
        ? "ORDER BY MAX(a.starting_bid, a.current_bid) DESC"
        : query.sort === "newest"
          ? "ORDER BY a.created_at DESC"
          : "ORDER BY a.ends_at ASC";

    const rows = db
      .prepare(
        `SELECT a.id, a.seller_id, s.username AS seller_username,
                a.item_id, ei.name AS item_name, ei.rarity,
                a.quantity, a.starting_bid, a.current_bid, a.bid_count,
                a.highest_bidder_id, b.username AS highest_bidder_username,
                a.status, a.ends_at, a.created_at
         FROM auctions a
         JOIN users s ON s.id = a.seller_id
         JOIN exchange_items ei ON ei.item_id = a.item_id
         LEFT JOIN users b ON b.id = a.highest_bidder_id
         WHERE ${conditions.join(" AND ")}
         ${orderBy}`
      )
      .all(...params) as Parameters<typeof mapAuctionRow>[0][];

    const auctions: Auction[] = rows.map(mapAuctionRow);
    res.status(200).json({ auctions });
  })
);

router.post(
  "/api/auctions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(createAuctionSchema, req.body);
    const userId = req.auth!.userId;

    const auction = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const item = db
          .prepare(`SELECT item_id FROM exchange_items WHERE item_id = ?`)
          .get(body.itemId);
        if (!item) {
          throw new AppError(404, "NOT_FOUND", "Obiectul nu există.");
        }

        const remaining = consumeReadyVaultItems(userId, body.itemId, body.quantity);
        if (remaining < 0) {
          throw new AppError(
            409,
            "INSUFFICIENT_FUNDS",
            "Nu ai suficiente obiecte disponibile în Seiful Offline pentru a crea licitația."
          );
        }

        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const endsAt = new Date(now + body.durationHours * 3600 * 1000).toISOString();
        const auctionId = `auc_${crypto.randomUUID().slice(0, 12)}`;

        db.prepare(
          `INSERT INTO auctions (
            id, seller_id, item_id, quantity, starting_bid, current_bid, bid_count,
            highest_bidder_id, status, ends_at, created_at
          ) VALUES (?, ?, ?, ?, ?, 0, 0, NULL, 'active', ?, ?)`
        ).run(auctionId, userId, body.itemId, body.quantity, body.startingBid, endsAt, nowIso);

        return getAuctionById(auctionId)!;
      })
    );

    res.status(201).json({ auction });
  })
);

router.post(
  "/api/auctions/:id/bid",
  requireAuth,
  tradeRateLimiter,
  asyncHandler(async (req, res) => {
    const auctionId = String(req.params.id ?? "").trim();
    const body = parseOrThrow(bidAuctionSchema, req.body);
    const bidderId = req.auth!.userId;
    const bidderUsername = req.auth!.username;

    // Peek at current highest bidder to build sorted deadlock-free lock list
    const peek = db
      .prepare(`SELECT id, seller_id, highest_bidder_id FROM auctions WHERE id = ?`)
      .get(auctionId) as
      | { id: string; seller_id: string; highest_bidder_id: string | null }
      | undefined;

    if (!peek) {
      throw new AppError(404, "NOT_FOUND", "Licitația nu a fost găsită.");
    }

    const lockKeys = [`auction:${auctionId}`, `account:${bidderId}`];
    if (peek.highest_bidder_id && peek.highest_bidder_id !== bidderId) {
      lockKeys.push(`account:${peek.highest_bidder_id}`);
    }

    const result = await withLocks(lockKeys, () =>
      runInTransaction(() => {
        const auc = db
          .prepare(
            `SELECT a.*, ei.name AS item_name
             FROM auctions a
             JOIN exchange_items ei ON ei.item_id = a.item_id
             WHERE a.id = ?`
          )
          .get(auctionId) as
          | {
              id: string;
              seller_id: string;
              item_id: string;
              item_name: string;
              starting_bid: number;
              current_bid: number;
              bid_count: number;
              highest_bidder_id: string | null;
              status: string;
              ends_at: string;
            }
          | undefined;

        if (!auc) {
          throw new AppError(404, "NOT_FOUND", "Licitația nu a fost găsită.");
        }
        if (auc.status !== "active" || Date.parse(auc.ends_at) <= Date.now()) {
          throw new AppError(409, "CONFLICT", "Licitația nu mai este activă.");
        }
        if (auc.seller_id === bidderId) {
          throw new AppError(409, "CONFLICT", "Nu poți licita la propria licitație.");
        }

        const minNextBid = computeMinNextBid(auc.starting_bid, auc.current_bid);
        if (body.amount < minNextBid) {
          throw new AppError(
            409,
            "CONFLICT",
            `Oferta minimă este ${minNextBid} Glaci.`
          );
        }

        const now = Date.now();
        const nowIso = new Date(now).toISOString();

        // If bidder is already highest bidder, only charge the increment; otherwise charge full amount and refund previous bidder
        const isSameBidder = auc.highest_bidder_id === bidderId;
        const chargeAmount = isSameBidder ? body.amount - auc.current_bid : body.amount;

        const bidder = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(bidderId) as {
          glaci: number;
        };
        if (bidder.glaci < chargeAmount) {
          throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu ai suficienți Glaci pentru această ofertă.");
        }

        const newBidderPurse = bidder.glaci - chargeAmount;
        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newBidderPurse, bidderId);

        addLedgerEntry({
          userId: bidderId,
          kind: "auction_bid",
          deltaGlaci: -chargeAmount,
          balanceAfter: newBidderPurse,
          refId: auc.id,
          note: `Ofertă licitație: ${auc.item_name} (${body.amount} Glaci)`,
          createdAt: nowIso,
        });

        // Refund outbid previous highest bidder
        if (!isSameBidder && auc.highest_bidder_id && auc.current_bid > 0) {
          const prevUser = db
            .prepare(`SELECT glaci FROM users WHERE id = ?`)
            .get(auc.highest_bidder_id) as { glaci: number } | undefined;
          if (prevUser) {
            const refundedBal = Math.min(MAX_SAFE_CURRENCY, prevUser.glaci + auc.current_bid);
            db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(
              refundedBal,
              auc.highest_bidder_id
            );
            addLedgerEntry({
              userId: auc.highest_bidder_id,
              kind: "auction_refund",
              deltaGlaci: auc.current_bid,
              balanceAfter: refundedBal,
              refId: auc.id,
              note: `Rambursare ofertă depășită: ${auc.item_name}`,
              createdAt: nowIso,
            });
            createNotification(
              auc.highest_bidder_id,
              "auction_outbid",
              "Oferta ta a fost depășită!",
              `${bidderUsername} a oferit ${body.amount} Glaci pentru ${auc.item_name}. Cei ${auc.current_bid} Glaci au fost returnați.`
            );
          }
        }

        // +60s anti-snipe if bid arrives within 60s of end
        let nextEndsAt = auc.ends_at;
        if (Date.parse(auc.ends_at) - now < 60_000) {
          nextEndsAt = new Date(now + 60_000).toISOString();
        }

        db.prepare(
          `UPDATE auctions
           SET current_bid = ?, bid_count = bid_count + 1, highest_bidder_id = ?, ends_at = ?
           WHERE id = ?`
        ).run(body.amount, bidderId, nextEndsAt, auc.id);

        const updatedAuction = getAuctionById(auc.id)!;
        return { auction: updatedAuction, purseGlaci: newBidderPurse };
      })
    );

    wsHub.broadcastPublic("auction_bid", {
      auctionId: result.auction.id,
      currentBid: result.auction.currentBid,
      minNextBid: result.auction.minNextBid,
      bidCount: result.auction.bidCount,
      highestBidderUsername: result.auction.highestBidderUsername ?? bidderUsername,
      endsAt: result.auction.endsAt,
    });

    res.status(200).json(result);
  })
);

// --- BANK (Banca Glaciară) ---

router.get(
  "/api/bank",
  requireAuth,
  asyncHandler(async (req, res) => {
    const status = getBankStatusForUser(req.auth!.userId);
    res.status(200).json(status);
  })
);

router.post(
  "/api/bank/deposit",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(bankAmountSchema, req.body);
    const userId = req.auth!.userId;

    const status = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const current = getBankStatusForUser(userId);
        if (current.purseGlaci < body.amount) {
          throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu ai suficienți Glaci în portofel.");
        }
        if (current.balance + body.amount > current.capacity) {
          throw new AppError(
            409,
            "CONFLICT",
            `Depunerea depășește capacitatea seifului (${current.capacity} Glaci).`
          );
        }

        const newPurse = current.purseGlaci - body.amount;
        const newBankBal = current.balance + body.amount;
        const nowIso = new Date().toISOString();

        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);
        db.prepare(`UPDATE bank_accounts SET balance = ? WHERE user_id = ?`).run(newBankBal, userId);

        addLedgerEntry({
          userId,
          kind: "bank_deposit",
          deltaGlaci: -body.amount,
          balanceAfter: newPurse,
          note: `Depunere în ${current.tierName}`,
          createdAt: nowIso,
        });

        return getBankStatusForUser(userId);
      })
    );

    res.status(200).json(status);
  })
);

router.post(
  "/api/bank/withdraw",
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(bankAmountSchema, req.body);
    const userId = req.auth!.userId;

    const status = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const current = getBankStatusForUser(userId);
        if (current.balance < body.amount) {
          throw new AppError(409, "INSUFFICIENT_FUNDS", "Fonduri insuficiente în Bancă.");
        }

        const newPurse = Math.min(MAX_SAFE_CURRENCY, current.purseGlaci + body.amount);
        const newBankBal = current.balance - body.amount;
        const nowIso = new Date().toISOString();

        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);
        db.prepare(`UPDATE bank_accounts SET balance = ? WHERE user_id = ?`).run(newBankBal, userId);

        addLedgerEntry({
          userId,
          kind: "bank_withdraw",
          deltaGlaci: body.amount,
          balanceAfter: newPurse,
          note: `Retragere din ${current.tierName}`,
          createdAt: nowIso,
        });

        return getBankStatusForUser(userId);
      })
    );

    res.status(200).json(status);
  })
);

router.post(
  "/api/bank/claim-interest",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const userId = req.auth!.userId;

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const current = getBankStatusForUser(userId);
        if (current.pendingInterest <= 0) {
          throw new AppError(
            423,
            "COOLDOWN_ACTIVE",
            "Nu ai dobândă acumulată de revendicat încă."
          );
        }

        const nowIso = new Date().toISOString();
        const newBankBal = Math.min(current.capacity, current.balance + current.pendingInterest);
        db.prepare(
          `UPDATE bank_accounts SET balance = ?, last_interest_at = ? WHERE user_id = ?`
        ).run(newBankBal, nowIso, userId);

        addLedgerEntry({
          userId,
          kind: "bank_interest",
          deltaGlaci: current.pendingInterest,
          balanceAfter: current.purseGlaci,
          note: `Dobândă revendicată (${current.interestRatePct}%)`,
          createdAt: nowIso,
        });

        return {
          claimedGlaci: current.pendingInterest,
          bank: getBankStatusForUser(userId),
        };
      })
    );

    res.status(200).json(result);
  })
);

router.post(
  "/api/bank/upgrade",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const userId = req.auth!.userId;

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const current = getBankStatusForUser(userId);
        if (current.upgradeCost === null || current.tier >= 5) {
          throw new AppError(409, "CONFLICT", "Banca este deja la nivelul maxim (Tier 5).");
        }
        if (current.purseGlaci < current.upgradeCost) {
          throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu ai suficienți Glaci pentru upgrade.");
        }

        const nextTier = current.tier + 1;
        const nextCfg = BANK_TIERS[nextTier]!;
        const newPurse = current.purseGlaci - current.upgradeCost;
        const nowIso = new Date().toISOString();

        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);
        db.prepare(`UPDATE bank_accounts SET tier = ? WHERE user_id = ?`).run(nextTier, userId);

        addLedgerEntry({
          userId,
          kind: "bank_upgrade",
          deltaGlaci: -current.upgradeCost,
          balanceAfter: newPurse,
          note: `Upgrade bancă la Tier ${nextTier} (${nextCfg.tierName})`,
          createdAt: nowIso,
        });

        return {
          upgradedToTier: nextTier,
          costGlaci: current.upgradeCost,
          bank: getBankStatusForUser(userId),
        };
      })
    );

    res.status(200).json(result);
  })
);

// --- STOCKS (Bursa Nordică) ---

router.get(
  "/api/stocks",
  asyncHandler(async (_req, res) => {
    const rows = db
      .prepare(
        `SELECT symbol, name, price, open_price_24h, total_shares, updated_at
         FROM stocks
         ORDER BY symbol ASC`
      )
      .all() as {
      symbol: StockSymbol;
      name: string;
      price: number;
      open_price_24h: number;
      total_shares: number;
      updated_at: string;
    }[];

    const histStmt = db.prepare(
      `SELECT ts, buy_price, sell_price, volume
       FROM stock_price_history
       WHERE symbol = ?
       ORDER BY ts DESC
       LIMIT 12`
    );

    const stocks: Stock[] = rows.map((r) => {
      const histRows = histStmt.all(r.symbol) as {
        ts: string;
        buy_price: number;
        sell_price: number;
        volume: number;
      }[];
      histRows.reverse();
      return {
        symbol: r.symbol,
        name: r.name,
        price: r.price,
        change24hPct: computeChangePct(r.price, r.open_price_24h),
        marketCap: r.price * r.total_shares,
        history: histRows.map((h) => ({
          ts: h.ts,
          buyPrice: h.buy_price,
          sellPrice: h.sell_price,
          volume: h.volume,
        })),
      };
    });

    res.status(200).json({ stocks, updatedAt: new Date().toISOString() });
  })
);

router.get(
  "/api/stocks/portfolio",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const rows = db
      .prepare(
        `SELECT h.symbol, s.name, h.shares, h.avg_cost, s.price AS current_price
         FROM stock_holdings h
         JOIN stocks s ON s.symbol = h.symbol
         WHERE h.user_id = ?
         ORDER BY h.symbol ASC`
      )
      .all(userId) as {
      symbol: string;
      name: string;
      shares: number;
      avg_cost: number;
      current_price: number;
    }[];

    const holdings: StockHolding[] = rows.map((r) => {
      const value = r.shares * r.current_price;
      const unrealizedPnl = value - r.shares * r.avg_cost;
      return {
        symbol: r.symbol,
        name: r.name,
        shares: r.shares,
        avgCost: r.avg_cost,
        currentPrice: r.current_price,
        value,
        unrealizedPnl,
      };
    });

    const totalValue = holdings.reduce((acc, h) => acc + h.value, 0);
    const totalPnl = holdings.reduce((acc, h) => acc + h.unrealizedPnl, 0);
    const user = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(userId) as { glaci: number };

    res.status(200).json({
      holdings,
      totalValue,
      totalPnl,
      purseGlaci: user.glaci,
    });
  })
);

router.post(
  "/api/stocks/trade",
  requireAuth,
  tradeRateLimiter,
  asyncHandler(async (req, res) => {
    const body = parseOrThrow(stockTradeSchema, req.body);
    const userId = req.auth!.userId;

    const result = await withLocks([`account:${userId}`, `stock:${body.symbol}`], () =>
      runInTransaction(() => {
        const stock = db
          .prepare(`SELECT symbol, name, price FROM stocks WHERE symbol = ?`)
          .get(body.symbol) as { symbol: StockSymbol; name: string; price: number } | undefined;

        if (!stock) {
          throw new AppError(404, "NOT_FOUND", "Acțiunea nu a fost găsită.");
        }

        const user = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(userId) as {
          glaci: number;
        };
        const existing = db
          .prepare(`SELECT shares, avg_cost FROM stock_holdings WHERE user_id = ? AND symbol = ?`)
          .get(userId, stock.symbol) as { shares: number; avg_cost: number } | undefined;

        const nowIso = new Date().toISOString();
        const executedPrice = stock.price;
        const gross = executedPrice * body.shares;

        if (body.side === "buy") {
          if (user.glaci < gross) {
            throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu ai suficienți Glaci pentru a cumpăra acțiuni.");
          }
          const newPurse = user.glaci - gross;
          const prevShares = existing?.shares ?? 0;
          const prevCost = existing?.avg_cost ?? 0;
          const nextShares = prevShares + body.shares;
          const nextAvgCost = Math.round((prevShares * prevCost + gross) / nextShares);

          db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);
          db.prepare(
            `INSERT INTO stock_holdings (user_id, symbol, shares, avg_cost)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(user_id, symbol) DO UPDATE SET shares = excluded.shares, avg_cost = excluded.avg_cost`
          ).run(userId, stock.symbol, nextShares, nextAvgCost);

          addLedgerEntry({
            userId,
            kind: "stock_trade",
            deltaGlaci: -gross,
            balanceAfter: newPurse,
            refId: stock.symbol,
            note: `Cumpărare ${body.shares}x ${stock.symbol} @ ${executedPrice}`,
            createdAt: nowIso,
          });

          const value = nextShares * executedPrice;
          const holding: StockHolding = {
            symbol: stock.symbol,
            name: stock.name,
            shares: nextShares,
            avgCost: nextAvgCost,
            currentPrice: executedPrice,
            value,
            unrealizedPnl: value - nextShares * nextAvgCost,
          };

          return {
            holding,
            executedPrice,
            deltaGlaci: -gross,
            purseGlaci: newPurse,
          };
        } else {
          if (!existing || existing.shares < body.shares) {
            throw new AppError(409, "INSUFFICIENT_FUNDS", "Nu deții suficiente acțiuni pentru vânzare.");
          }
          const newPurse = Math.min(MAX_SAFE_CURRENCY, user.glaci + gross);
          const nextShares = existing.shares - body.shares;

          db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newPurse, userId);
          if (nextShares === 0) {
            db.prepare(`DELETE FROM stock_holdings WHERE user_id = ? AND symbol = ?`).run(
              userId,
              stock.symbol
            );
          } else {
            db.prepare(`UPDATE stock_holdings SET shares = ? WHERE user_id = ? AND symbol = ?`).run(
              nextShares,
              userId,
              stock.symbol
            );
          }

          addLedgerEntry({
            userId,
            kind: "stock_trade",
            deltaGlaci: gross,
            balanceAfter: newPurse,
            refId: stock.symbol,
            note: `Vânzare ${body.shares}x ${stock.symbol} @ ${executedPrice}`,
            createdAt: nowIso,
          });

          const holding: StockHolding | null =
            nextShares > 0
              ? {
                  symbol: stock.symbol,
                  name: stock.name,
                  shares: nextShares,
                  avgCost: existing.avg_cost,
                  currentPrice: executedPrice,
                  value: nextShares * executedPrice,
                  unrealizedPnl: nextShares * (executedPrice - existing.avg_cost),
                }
              : null;

          return {
            holding,
            executedPrice,
            deltaGlaci: gross,
            purseGlaci: newPurse,
          };
        }
      })
    );

    res.status(200).json(result);
  })
);

// --- OFFLINE VAULT (Seif Offline) ---

router.get(
  "/api/vault",
  requireAuth,
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(vaultQuerySchema, req.query);
    const userId = req.auth!.userId;

    const rows = (
      query.status && query.status.length > 0
        ? db
            .prepare(
              `SELECT v.id, v.item_id, ei.name AS item_name, ei.category, ei.rarity,
                      v.quantity, v.source, v.status, v.created_at, v.claimed_at
               FROM vault_items v
               JOIN exchange_items ei ON ei.item_id = v.item_id
               WHERE v.user_id = ? AND v.status = ?
               ORDER BY v.created_at DESC`
            )
            .all(userId, query.status)
        : db
            .prepare(
              `SELECT v.id, v.item_id, ei.name AS item_name, ei.category, ei.rarity,
                      v.quantity, v.source, v.status, v.created_at, v.claimed_at
               FROM vault_items v
               JOIN exchange_items ei ON ei.item_id = v.item_id
               WHERE v.user_id = ?
               ORDER BY v.created_at DESC`
            )
            .all(userId)
    ) as {
      id: string;
      item_id: string;
      item_name: string;
      category: ItemCategory;
      rarity: Rarity;
      quantity: number;
      source: VaultSource;
      status: VaultStatus;
      created_at: string;
      claimed_at: string | null;
    }[];

    const readyCountRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM vault_items WHERE user_id = ? AND status = 'ready'`)
      .get(userId) as { cnt: number };

    const items: VaultItem[] = rows.map((r) => ({
      id: r.id,
      itemId: r.item_id,
      itemName: r.item_name,
      category: r.category,
      rarity: r.rarity,
      quantity: r.quantity,
      source: r.source,
      status: r.status,
      createdAt: r.created_at,
      claimedAt: r.claimed_at,
    }));

    res.status(200).json({ items, readyCount: readyCountRow.cnt });
  })
);

router.post(
  "/api/vault/claim-all",
  requireAuth,
  asyncHandler(async (req, res) => {
    parseOrThrow(emptyBodySchema, req.body ?? {});
    const userId = req.auth!.userId;

    const result = await withLock(`account:${userId}`, () =>
      runInTransaction(() => {
        const readyRows = db
          .prepare(
            `SELECT v.id, v.item_id, ei.name AS item_name, ei.category, ei.rarity,
                    v.quantity, v.source, v.created_at
             FROM vault_items v
             JOIN exchange_items ei ON ei.item_id = v.item_id
             WHERE v.user_id = ? AND v.status = 'ready'
             ORDER BY v.created_at ASC`
          )
          .all(userId) as {
          id: string;
          item_id: string;
          item_name: string;
          category: ItemCategory;
          rarity: Rarity;
          quantity: number;
          source: VaultSource;
          created_at: string;
        }[];

        if (readyRows.length > 0) {
          db.prepare(
            `UPDATE vault_items SET status = 'queued_mc' WHERE user_id = ? AND status = 'ready'`
          ).run(userId);
        }

        const items: VaultItem[] = readyRows.map((r) => ({
          id: r.id,
          itemId: r.item_id,
          itemName: r.item_name,
          category: r.category,
          rarity: r.rarity,
          quantity: r.quantity,
          source: r.source,
          status: "queued_mc",
          createdAt: r.created_at,
          claimedAt: null,
        }));

        return { queuedCount: items.length, items };
      })
    );

    res.status(200).json(result);
  })
);

export default router;
