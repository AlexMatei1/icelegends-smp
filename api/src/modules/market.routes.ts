import { Router } from 'express';
import { z } from 'zod';
import { getDb, runInTransaction } from '../db/database';
import { AuthRequest, requireAuth } from '../middleware/auth';
import {
  BANK_TIERS,
  addVaultItem,
  adjustCoins,
  notifyUser,
} from '../services/economy';
import { withLock } from '../services/locks';
import { rcon } from '../services/rcon';
import { wsHub } from '../services/wsHub';

const router = Router();

// ── 1. Piața de Gheață (Live Commodity Exchange) ────────────────────────
router.get('/exchange', (_req, res) => {
  const db = getDb();
  const items = db.prepare('SELECT * FROM exchange_items ORDER BY volume_24h DESC').all();
  res.json({ items });
});

router.get('/exchange/:itemId/history', (req, res) => {
  const rows = getDb()
    .prepare('SELECT buy_price, sell_price, ts FROM exchange_price_history WHERE item_id = ? ORDER BY ts ASC LIMIT 48')
    .all(req.params.itemId);
  res.json({ history: rows });
});

router.post('/exchange/instant-buy', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    itemId: z.string().min(1),
    quantity: z.number().int().min(1).max(256),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Cantitate invalidă (1-256).' });
    return;
  }

  try {
    const result = await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      const item = db.prepare('SELECT * FROM exchange_items WHERE id = ?').get(parsed.data.itemId) as
        | { id: string; name: string; rarity: string; buy_price: number; sell_price: number }
        | undefined;
      if (!item) throw new Error('Resursă inexistentă pe Piața de Gheață.');

      const totalCost = Math.ceil(item.buy_price * parsed.data.quantity);
      const balanceAfter = adjustCoins(req.user!.id, -totalCost, 'exchange_buy', `${parsed.data.quantity}x ${item.name}`);

      // Dynamic price bump (+0.2% per batch, capped)
      const nextBuy = Number((item.buy_price * (1 + Math.min(0.03, parsed.data.quantity * 0.0005))).toFixed(2));
      const nextSell = Number((nextBuy * 0.92).toFixed(2));
      db.prepare('UPDATE exchange_items SET buy_price = ?, sell_price = ?, volume_24h = volume_24h + ?, updated_at = unixepoch() WHERE id = ?')
        .run(nextBuy, nextSell, parsed.data.quantity, item.id);
      db.prepare('INSERT INTO exchange_price_history (item_id, buy_price, sell_price) VALUES (?, ?, ?)').run(item.id, nextBuy, nextSell);

      const vaultId = addVaultItem({
        accountId: req.user!.id,
        itemId: item.id,
        itemName: item.name,
        rarity: item.rarity,
        quantity: parsed.data.quantity,
        source: 'Piața de Gheață',
      });

      wsHub.broadcast('exchange_tick', { itemId: item.id, buyPrice: nextBuy, sellPrice: nextSell });
      return { totalCost, balanceAfter, vaultId, nextBuy };
    });

    res.json({ ok: true, ...result });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.post('/exchange/order', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    itemId: z.string().min(1),
    side: z.enum(['buy', 'sell']),
    unitPrice: z.number().positive().max(1_000_000),
    quantity: z.number().int().min(1).max(1000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Parametri ordin invalizi.' });
    return;
  }

  try {
    const orderId = await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      const item = db.prepare('SELECT id, name FROM exchange_items WHERE id = ?').get(parsed.data.itemId) as
        | { id: string; name: string }
        | undefined;
      if (!item) throw new Error('Resursă inexistentă.');

      if (parsed.data.side === 'buy') {
        const escrow = Math.ceil(parsed.data.unitPrice * parsed.data.quantity);
        adjustCoins(req.user!.id, -escrow, 'exchange_order', `Ordin cumpărare ${parsed.data.quantity}x ${item.name}`);
      }
      const ins = db
        .prepare('INSERT INTO exchange_orders (account_id, item_id, side, unit_price, quantity) VALUES (?, ?, ?, ?, ?)')
        .run(req.user!.id, item.id, parsed.data.side, parsed.data.unitPrice, parsed.data.quantity);
      return Number(ins.lastInsertRowid);
    });
    res.status(201).json({ ok: true, orderId });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

// ── 2. Casa de Licitații (BIN + Bid + Noaptea Polară) ──────────────────
router.get('/auctions', (req, res) => {
  const mode = typeof req.query.mode === 'string' ? req.query.mode : '';
  const db = getDb();
  const rows = mode
    ? db.prepare("SELECT * FROM auctions WHERE status = 'active' AND mode = ? ORDER BY ends_at ASC").all(mode)
    : db.prepare("SELECT * FROM auctions WHERE status = 'active' ORDER BY CASE WHEN mode='polar_night' THEN 0 ELSE 1 END, ends_at ASC").all();
  res.json({ auctions: rows });
});

router.post('/auctions', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    itemId: z.string().min(1).max(64),
    itemName: z.string().trim().min(2).max(80),
    rarity: z.enum(['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC']).default('RARE'),
    quantity: z.number().int().min(1).max(64).default(1),
    mode: z.enum(['bin', 'bid']).default('bin'),
    price: z.number().int().min(10).max(50_000_000),
    hours: z.number().int().min(1).max(72).default(24),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Date licitație invalide.' });
    return;
  }

  try {
    const auctionId = await withLock(`account:${req.user!.id}`, () => {
      const fee = Math.max(5, Math.ceil(parsed.data.price * 0.02));
      adjustCoins(req.user!.id, -fee, 'auction_fee', `Taxă listare ${parsed.data.itemName}`);
      const endsAt = Math.floor(Date.now() / 1000) + parsed.data.hours * 3600;
      const ins = getDb()
        .prepare(
          `INSERT INTO auctions (seller_id, seller_name, item_id, item_name, rarity, quantity, mode, starting_price, current_bid, ends_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.id,
          req.user!.username,
          parsed.data.itemId,
          parsed.data.itemName,
          parsed.data.rarity,
          parsed.data.quantity,
          parsed.data.mode,
          parsed.data.price,
          parsed.data.price,
          endsAt
        );
      return Number(ins.lastInsertRowid);
    });
    wsHub.broadcast('auction_new', { id: auctionId, itemName: parsed.data.itemName, price: parsed.data.price });
    res.status(201).json({ ok: true, auctionId });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.post('/auctions/:id/bid', requireAuth, async (req: AuthRequest, res) => {
  const auctionId = Number(req.params.id);
  const amount = Number(req.body?.amount);
  if (!Number.isSafeInteger(auctionId) || !Number.isSafeInteger(amount) || amount < 1) {
    res.status(400).json({ error: 'Sumă licitată invalidă.' });
    return;
  }

  try {
    const result = await withLock(`auction:${auctionId}`, () =>
      withLock(`account:${req.user!.id}`, () => {
        const db = getDb();
        const auc = db.prepare("SELECT * FROM auctions WHERE id = ? AND status = 'active'").get(auctionId) as
          | {
              id: number;
              seller_id: number | null;
              item_id: string;
              item_name: string;
              rarity: string;
              quantity: number;
              mode: string;
              current_bid: number;
              highest_bidder_id: number | null;
              ends_at: number;
            }
          | undefined;

        if (!auc) throw new Error('Licitația nu mai este activă.');
        if (auc.seller_id === req.user!.id) throw new Error('Nu poți cumpăra/licita la propriul tău obiect.');

        if (auc.mode === 'bin') {
          if (amount < auc.current_bid) throw new Error(`Prețul fix este ${auc.current_bid} coins.`);
          adjustCoins(req.user!.id, -auc.current_bid, 'auction_buy', `Cumpărat ${auc.item_name}`);
          if (auc.seller_id) {
            adjustCoins(auc.seller_id, auc.current_bid, 'auction_sale', `Vândut ${auc.item_name}`);
            notifyUser(auc.seller_id, 'auction', 'Obiect vândut!', `${req.user!.username} a cumpărat ${auc.item_name} pentru ${auc.current_bid} coins.`);
          }
          db.prepare("UPDATE auctions SET status = 'sold', highest_bidder_id = ?, highest_bidder_name = ? WHERE id = ?")
            .run(req.user!.id, req.user!.username, auc.id);
          addVaultItem({
            accountId: req.user!.id,
            itemId: auc.item_id,
            itemName: auc.item_name,
            rarity: auc.rarity,
            quantity: auc.quantity,
            source: 'Casa de Licitații',
          });
          wsHub.broadcast('auction_sold', { id: auc.id, buyer: req.user!.username, price: auc.current_bid });
          return { status: 'sold', paid: auc.current_bid };
        }

        // Timed bidding / Polar Night live auction
        const minBid = auc.highest_bidder_id ? Math.ceil(auc.current_bid * 1.05) : auc.current_bid;
        if (amount < minBid) throw new Error(`Licitația minimă este ${minBid} coins.`);

        adjustCoins(req.user!.id, -amount, 'auction_bid', `Licitat pe ${auc.item_name}`);
        if (auc.highest_bidder_id) {
          adjustCoins(auc.highest_bidder_id, auc.current_bid, 'auction_refund', `Refund depășit la ${auc.item_name}`);
          notifyUser(
            auc.highest_bidder_id,
            'outbid',
            'Ai fost depășit la licitație!',
            `${req.user!.username} a licitat ${amount} coins pe ${auc.item_name}.`
          );
        }

        db.prepare('UPDATE auctions SET current_bid = ?, highest_bidder_id = ?, highest_bidder_name = ? WHERE id = ?')
          .run(amount, req.user!.id, req.user!.username, auc.id);

        wsHub.broadcast('auction_bid', {
          id: auc.id,
          mode: auc.mode,
          itemName: auc.item_name,
          currentBid: amount,
          bidder: req.user!.username,
        });
        if (auc.mode === 'polar_night') {
          rcon.sendSafe(`broadcast &b[Noaptea Polară] &f${req.user!.username} &7a licitat &6${amount} coins &7pe &d${auc.item_name}&7!`).catch(() => {});
        }
        return { status: 'bid_placed', currentBid: amount };
      })
    );
    res.json({ ok: true, ...result });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

// ── 3. Banca Nordului (Deposit, Withdraw, Interest, Tiers) ─────────────
router.get('/bank', requireAuth, (req: AuthRequest, res) => {
  const acc = getDb()
    .prepare('SELECT coins, bank_balance, bank_tier, last_interest_at FROM accounts WHERE id = ?')
    .get(req.user!.id) as { coins: number; bank_balance: number; bank_tier: number; last_interest_at: number };
  const tierInfo = BANK_TIERS.find((t) => t.tier === acc.bank_tier) || BANK_TIERS[0];
  const nextInterestAt = acc.last_interest_at + 31 * 3600;
  res.json({
    coins: acc.coins,
    bankBalance: acc.bank_balance,
    tier: tierInfo,
    tiers: BANK_TIERS,
    nextInterestAt,
    canClaimInterest: Math.floor(Date.now() / 1000) >= nextInterestAt && acc.bank_balance > 0,
  });
});

router.post('/bank/deposit', requireAuth, async (req: AuthRequest, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    res.status(400).json({ error: 'Sumă invalidă.' });
    return;
  }
  try {
    const out = await withLock(`account:${req.user!.id}`, () =>
      runInTransaction((db) => {
        const acc = db.prepare('SELECT coins, bank_balance, bank_tier FROM accounts WHERE id = ?').get(req.user!.id) as {
          coins: number;
          bank_balance: number;
          bank_tier: number;
        };
        const tierInfo = BANK_TIERS.find((t) => t.tier === acc.bank_tier) || BANK_TIERS[0];
        if (acc.coins < amount) throw new Error('Fonduri insuficiente în portofel.');
        if (acc.bank_balance + amount > tierInfo.maxBalance) {
          throw new Error(`Limita Băncii (${tierInfo.name}) este ${tierInfo.maxBalance.toLocaleString('ro-RO')} coins.`);
        }
        db.prepare('UPDATE accounts SET coins = coins - ?, bank_balance = bank_balance + ? WHERE id = ?').run(amount, amount, req.user!.id);
        db.prepare('INSERT INTO ledger (account_id, delta, balance_after, category, detail) VALUES (?, ?, ?, ?, ?)')
          .run(req.user!.id, -amount, acc.coins - amount, 'bank_deposit', `Depunere Bancă`);
        return { coins: acc.coins - amount, bankBalance: acc.bank_balance + amount };
      })
    );
    res.json({ ok: true, ...out });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.post('/bank/withdraw', requireAuth, async (req: AuthRequest, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    res.status(400).json({ error: 'Sumă invalidă.' });
    return;
  }
  try {
    const out = await withLock(`account:${req.user!.id}`, () =>
      runInTransaction((db) => {
        const acc = db.prepare('SELECT coins, bank_balance FROM accounts WHERE id = ?').get(req.user!.id) as {
          coins: number;
          bank_balance: number;
        };
        if (acc.bank_balance < amount) throw new Error('Fonduri insuficiente în Bancă.');
        db.prepare('UPDATE accounts SET coins = coins + ?, bank_balance = bank_balance - ? WHERE id = ?').run(amount, amount, req.user!.id);
        db.prepare('INSERT INTO ledger (account_id, delta, balance_after, category, detail) VALUES (?, ?, ?, ?, ?)')
          .run(req.user!.id, amount, acc.coins + amount, 'bank_withdraw', `Retragere Bancă`);
        return { coins: acc.coins + amount, bankBalance: acc.bank_balance - amount };
      })
    );
    res.json({ ok: true, ...out });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

router.post('/bank/upgrade', requireAuth, async (req: AuthRequest, res) => {
  try {
    const nextTier = await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      const acc = db.prepare('SELECT bank_tier FROM accounts WHERE id = ?').get(req.user!.id) as { bank_tier: number };
      const target = BANK_TIERS.find((t) => t.tier === acc.bank_tier + 1);
      if (!target) throw new Error('Ai atins deja rangul maxim (Imperial)!');
      adjustCoins(req.user!.id, -target.upgradeCost, 'bank_upgrade', `Upgrade Bancă → ${target.name}`);
      db.prepare('UPDATE accounts SET bank_tier = ? WHERE id = ?').run(target.tier, req.user!.id);
      return target;
    });
    res.json({ ok: true, tier: nextTier });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

// ── 4. Bursa de Jucători ───────────────────────────────────────────────
function calcPlayerStockPrice(acc: { legend_xp: number; playtime_minutes: number; kills: number }): number {
  return Math.max(50, Math.round(100 + acc.legend_xp * 0.15 + acc.playtime_minutes * 0.25 + acc.kills * 3));
}

router.get('/stocks', (_req, res) => {
  const rows = getDb()
    .prepare('SELECT id, uuid, username, legend_xp, playtime_minutes, kills FROM accounts ORDER BY legend_xp DESC LIMIT 50')
    .all() as { id: number; uuid: string; username: string; legend_xp: number; playtime_minutes: number; kills: number }[];
  const stocks = rows.map((r) => ({
    accountId: r.id,
    uuid: r.uuid,
    username: r.username,
    price: calcPlayerStockPrice(r),
  }));
  res.json({ stocks });
});

router.get('/stocks/portfolio', requireAuth, (req: AuthRequest, res) => {
  const rows = getDb()
    .prepare(
      `SELECT h.target_id, h.shares, h.avg_price, a.username, a.legend_xp, a.playtime_minutes, a.kills
       FROM stock_holdings h JOIN accounts a ON a.id = h.target_id
       WHERE h.investor_id = ? AND h.shares > 0`
    )
    .all(req.user!.id) as {
    target_id: number;
    shares: number;
    avg_price: number;
    username: string;
    legend_xp: number;
    playtime_minutes: number;
    kills: number;
  }[];

  const portfolio = rows.map((r) => {
    const currentPrice = calcPlayerStockPrice(r);
    return {
      targetId: r.target_id,
      username: r.username,
      shares: r.shares,
      avgPrice: r.avg_price,
      currentPrice,
      pnl: Math.round((currentPrice - r.avg_price) * r.shares),
    };
  });
  res.json({ portfolio });
});

router.post('/stocks/trade', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    targetId: z.number().int().positive(),
    side: z.enum(['buy', 'sell']),
    shares: z.number().int().min(1).max(500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Date tranzacție invalide.' });
    return;
  }

  try {
    const result = await withLock(`account:${req.user!.id}`, () => {
      const db = getDb();
      const { targetId, side, shares } = parsed.data;
      if (side === 'buy' && targetId === req.user!.id) throw new Error('Nu poți cumpăra propriile acțiuni.');
      const target = db.prepare('SELECT id, username, legend_xp, playtime_minutes, kills FROM accounts WHERE id = ?').get(targetId) as
        | { id: number; username: string; legend_xp: number; playtime_minutes: number; kills: number }
        | undefined;
      if (!target) throw new Error('Jucător inexistent pe bursă.');

      const price = calcPlayerStockPrice(target);
      const total = price * shares;

      if (side === 'buy') {
        adjustCoins(req.user!.id, -total, 'stock_buy', `${shares}x ${target.username} @ ${price}`);
        const cur = db.prepare('SELECT shares, avg_price FROM stock_holdings WHERE investor_id = ? AND target_id = ?').get(req.user!.id, targetId) as
          | { shares: number; avg_price: number }
          | undefined;
        if (cur) {
          const newAvg = (cur.avg_price * cur.shares + total) / (cur.shares + shares);
          db.prepare('UPDATE stock_holdings SET shares = shares + ?, avg_price = ? WHERE investor_id = ? AND target_id = ?')
            .run(shares, newAvg, req.user!.id, targetId);
        } else {
          db.prepare('INSERT INTO stock_holdings (investor_id, target_id, shares, avg_price) VALUES (?, ?, ?, ?)')
            .run(req.user!.id, targetId, shares, price);
        }
        return { total, price };
      }

      const cur = db.prepare('SELECT shares FROM stock_holdings WHERE investor_id = ? AND target_id = ?').get(req.user!.id, targetId) as
        | { shares: number }
        | undefined;
      if (!cur || cur.shares < shares) throw new Error('Nu deții suficiente acțiuni.');
      if (cur.shares === shares) {
        db.prepare('DELETE FROM stock_holdings WHERE investor_id = ? AND target_id = ?').run(req.user!.id, targetId);
      } else {
        db.prepare('UPDATE stock_holdings SET shares = shares - ? WHERE investor_id = ? AND target_id = ?')
          .run(shares, req.user!.id, targetId);
      }
      adjustCoins(req.user!.id, total, 'stock_sell', `${shares}x ${target.username} @ ${price}`);
      return { total, price };
    });
    res.json({ ok: true, ...result });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

// ── 5. Seiful Personal (/claim Offline Vault) ──────────────────────────
router.get('/vault', requireAuth, (req: AuthRequest, res) => {
  const items = getDb()
    .prepare('SELECT * FROM vault_items WHERE account_id = ? AND claimed = 0 ORDER BY created_at DESC')
    .all(req.user!.id);
  res.json({ items });
});

router.post('/vault/claim-all', requireAuth, async (req: AuthRequest, res) => {
  const db = getDb();
  const items = db
    .prepare('SELECT * FROM vault_items WHERE account_id = ? AND claimed = 0')
    .all(req.user!.id) as { id: number; item_id: string; item_name: string; quantity: number }[];
  if (items.length === 0) {
    res.status(400).json({ error: 'Seiful tău este gol.' });
    return;
  }
  if (!rcon.isConnected()) {
    res.status(503).json({
      error: 'Serverul Minecraft e offline momentan — itemele rămân în siguranță în Seif. Scrie /claim când intri în joc!',
    });
    return;
  }
  let delivered = 0;
  for (const it of items) {
    const resp = await rcon.sendSafe(`give ${req.user!.username} minecraft:${it.item_id} ${it.quantity}`);
    if (resp && !/no player was found/i.test(resp)) {
      db.prepare('UPDATE vault_items SET claimed = 1, claimed_at = unixepoch() WHERE id = ?').run(it.id);
      delivered += 1;
    }
  }
  res.json({ ok: true, delivered, remaining: items.length - delivered });
});

export default router;
