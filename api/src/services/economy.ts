import crypto from "node:crypto";
import { db, runInTransaction } from "../db/database.js";
import type {
  Auction,
  AuctionStatus,
  BankStatus,
  ExchangeItem,
  Extractor,
  FrostHunt,
  HuntCode,
  HuntTier,
  ItemCategory,
  LedgerKind,
  NotificationItem,
  Rarity,
  Role,
  ServerEvent,
  UserSummary,
  VaultItem,
  VaultSource,
  VaultStatus,
} from "../types/models.js";
import { withLocks } from "./locks.js";
import { wsHub } from "./wsHub.js";

export const MAX_SAFE_CURRENCY = 9_000_000_000_000;

export function xpForNextLevel(level: number): number {
  return Math.floor(250 * Math.pow(Math.max(1, level), 1.45));
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeChangePct(current: number, open24h: number): number {
  if (open24h <= 0) return 0;
  return round2(((current - open24h) / open24h) * 100);
}

export function computeMinNextBid(startingBid: number, currentBid: number): number {
  if (currentBid <= 0) return startingBid;
  return Math.max(startingBid, Math.ceil(currentBid * 1.05));
}

export interface BankTierConfig {
  tier: number;
  tierName: string;
  capacity: number;
  interestRatePct: number;
  upgradeCost: number | null;
}

export const BANK_TIERS: Record<number, BankTierConfig> = {
  1: { tier: 1, tierName: "Seif Boreal", capacity: 50_000, interestRatePct: 2, upgradeCost: 10_000 },
  2: { tier: 2, tierName: "Criptă de Gheață", capacity: 250_000, interestRatePct: 3, upgradeCost: 45_000 },
  3: { tier: 3, tierName: "Trezorerie Polară", capacity: 1_000_000, interestRatePct: 4, upgradeCost: 180_000 },
  4: { tier: 4, tierName: "Cetatea Aurorei", capacity: 5_000_000, interestRatePct: 5, upgradeCost: 650_000 },
  5: { tier: 5, tierName: "Vistieria Arhontelui", capacity: 25_000_000, interestRatePct: 6, upgradeCost: null },
};

export interface HuntDefinition {
  id: string;
  code: HuntCode;
  name: string;
  tier: HuntTier;
  recommendedLevel: number;
  entryCostGlaci: number;
  durationSeconds: number;
  minRewardGlaci: number;
  maxRewardGlaci: number;
  rewardXp: number;
  victoryBasePct: number;
  lootPreview: { itemId: string; itemName: string; rarity: Rarity; dropPct: number }[];
}

export const HUNT_DEFINITIONS: HuntDefinition[] = [
  {
    id: "hunt_frost_wolf",
    code: "frost_wolf",
    name: "Haita Lupului de Ger",
    tier: "t1",
    recommendedLevel: 1,
    entryCostGlaci: 150,
    durationSeconds: 30,
    minRewardGlaci: 260,
    maxRewardGlaci: 480,
    rewardXp: 120,
    victoryBasePct: 86,
    lootPreview: [
      { itemId: "minereu_criolit", itemName: "Minereu de Criolit", rarity: "common", dropPct: 65 },
      { itemId: "elixir_gerului", itemName: "Elixir al Gerului", rarity: "common", dropPct: 35 },
    ],
  },
  {
    id: "hunt_glacier_golem",
    code: "glacier_golem",
    name: "Golemul Ghețarului Adânc",
    tier: "t2",
    recommendedLevel: 5,
    entryCostGlaci: 600,
    durationSeconds: 60,
    minRewardGlaci: 1050,
    maxRewardGlaci: 1850,
    rewardXp: 340,
    victoryBasePct: 78,
    lootPreview: [
      { itemId: "cristal_bruma", itemName: "Cristal de Brumă", rarity: "frost", dropPct: 60 },
      { itemId: "scut_tundra", itemName: "Scutul Tundrei Eterne", rarity: "frost", dropPct: 22 },
    ],
  },
  {
    id: "hunt_aurora_wyrm",
    code: "aurora_wyrm",
    name: "Wyrmul Aurorei Boreale",
    tier: "t3",
    recommendedLevel: 12,
    entryCostGlaci: 2200,
    durationSeconds: 120,
    minRewardGlaci: 3900,
    maxRewardGlaci: 6800,
    rewardXp: 900,
    victoryBasePct: 70,
    lootPreview: [
      { itemId: "esenta_aurorei", itemName: "Esență a Aurorei", rarity: "rare", dropPct: 55 },
      { itemId: "lama_viscolului", itemName: "Lama Viscolului", rarity: "rare", dropPct: 18 },
    ],
  },
  {
    id: "hunt_arch_lich",
    code: "arch_lich",
    name: "Arh-Lichul Nopții Polare",
    tier: "t4",
    recommendedLevel: 20,
    entryCostGlaci: 6500,
    durationSeconds: 240,
    minRewardGlaci: 11500,
    maxRewardGlaci: 19500,
    rewardXp: 2400,
    victoryBasePct: 62,
    lootPreview: [
      { itemId: "miez_polar", itemName: "Miez Polar Pur", rarity: "mythic", dropPct: 45 },
      { itemId: "relicva_valkyriei", itemName: "Relicva Valkyriei de Gheață", rarity: "mythic", dropPct: 12 },
    ],
  },
];

export interface UserDbRow {
  id: string;
  username: string;
  email: string;
  display_name: string;
  role: Role;
  mc_uuid: string | null;
  avatar_url: string | null;
  bio: string;
  title: string;
  level: number;
  xp: number;
  glaci: number;
  shards: number;
  reputation: number;
  clan_id: string | null;
  clan_tag?: string | null;
  online: number;
  muted_until: string | null;
  banned_until: string | null;
  streak_days: number;
  last_daily_at: string | null;
  created_at: string;
}

export function getUserSummaryById(userId: string): UserSummary | null {
  const row = db
    .prepare(
      `SELECT u.*, c.tag AS clan_tag
       FROM users u
       LEFT JOIN clans c ON c.id = u.clan_id
       WHERE u.id = ?`
    )
    .get(userId) as UserDbRow | undefined;

  if (!row) return null;
  return mapUserSummary(row);
}

export function mapUserSummary(row: UserDbRow): UserSummary {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    mcUuid: row.mc_uuid,
    avatarUrl: row.avatar_url,
    bio: row.bio,
    title: row.title,
    level: row.level,
    xp: row.xp,
    xpNext: xpForNextLevel(row.level),
    glaci: row.glaci,
    shards: row.shards,
    reputation: row.reputation,
    clanId: row.clan_id,
    clanTag: row.clan_tag ?? null,
    online: row.online === 1,
    mutedUntil: row.muted_until,
    bannedUntil: row.banned_until,
    streakDays: row.streak_days,
    lastDailyAt: row.last_daily_at,
    createdAt: row.created_at,
  };
}

export function addLedgerEntry(params: {
  userId: string;
  kind: LedgerKind;
  deltaGlaci?: number;
  deltaShards?: number;
  balanceAfter: number;
  refId?: string | null;
  note: string;
  createdAt?: string;
}): string {
  const id = `ldg_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `INSERT INTO ledger_entries (
      id, user_id, kind, delta_glaci, delta_shards, balance_after, ref_id, note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.userId,
    params.kind,
    Math.trunc(params.deltaGlaci ?? 0),
    Math.trunc(params.deltaShards ?? 0),
    Math.trunc(params.balanceAfter),
    params.refId ?? null,
    params.note,
    params.createdAt ?? new Date().toISOString()
  );
  return id;
}

export function createNotification(
  userId: string,
  type: string,
  title: string,
  body: string
): NotificationItem {
  const id = `ntf_${crypto.randomUUID().slice(0, 12)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, body, read, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(id, userId, type, title, body, createdAt);

  const item: NotificationItem = {
    id,
    type,
    title,
    body,
    read: false,
    createdAt,
  };
  wsHub.sendNotificationToUser(userId, item);
  return item;
}

export function writeAuditLog(params: {
  actorId: string | null;
  actorUsername: string;
  actorRole: Role;
  action: string;
  target: string;
  payload: Record<string, unknown>;
}): void {
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_username, actor_role, action, target, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `aud_${crypto.randomUUID().slice(0, 12)}`,
    params.actorId,
    params.actorUsername,
    params.actorRole,
    params.action,
    params.target,
    JSON.stringify(params.payload),
    new Date().toISOString()
  );
}

export function grantUserXp(userId: string, xpGain: number): { level: number; xp: number } {
  const row = db
    .prepare(`SELECT level, xp FROM users WHERE id = ?`)
    .get(userId) as { level: number; xp: number } | undefined;
  if (!row) return { level: 1, xp: 0 };

  let level = row.level;
  let xp = row.xp + Math.max(0, Math.trunc(xpGain));

  while (xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level += 1;
  }

  db.prepare(`UPDATE users SET level = ?, xp = ? WHERE id = ?`).run(level, xp, userId);
  return { level, xp };
}

export function addVaultItem(params: {
  userId: string;
  itemId: string;
  quantity: number;
  source: VaultSource;
  status?: VaultStatus;
}): VaultItem {
  const id = `vlt_${crypto.randomUUID().slice(0, 12)}`;
  const createdAt = new Date().toISOString();
  const status = params.status ?? "ready";

  db.prepare(
    `INSERT INTO vault_items (id, user_id, item_id, quantity, source, status, created_at, claimed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`
  ).run(id, params.userId, params.itemId, Math.trunc(params.quantity), params.source, status, createdAt);

  const meta = db
    .prepare(`SELECT name, category, rarity FROM exchange_items WHERE item_id = ?`)
    .get(params.itemId) as { name: string; category: ItemCategory; rarity: Rarity };

  return {
    id,
    itemId: params.itemId,
    itemName: meta.name,
    category: meta.category,
    rarity: meta.rarity,
    quantity: Math.trunc(params.quantity),
    source: params.source,
    status,
    createdAt,
    claimedAt: null,
  };
}

/**
 * Consumes `quantity` of `itemId` from user's `ready` vault items (FIFO).
 * Returns remaining `ready` quantity for that item, or throws if insufficient.
 */
export function consumeReadyVaultItems(userId: string, itemId: string, quantity: number): number {
  const rows = db
    .prepare(
      `SELECT id, quantity FROM vault_items
       WHERE user_id = ? AND item_id = ? AND status = 'ready'
       ORDER BY created_at ASC`
    )
    .all(userId, itemId) as { id: string; quantity: number }[];

  const totalAvailable = rows.reduce((sum, r) => sum + r.quantity, 0);
  if (totalAvailable < quantity) {
    return -1;
  }

  let remainingToConsume = quantity;
  for (const row of rows) {
    if (remainingToConsume <= 0) break;
    if (row.quantity <= remainingToConsume) {
      db.prepare(`DELETE FROM vault_items WHERE id = ?`).run(row.id);
      remainingToConsume -= row.quantity;
    } else {
      db.prepare(`UPDATE vault_items SET quantity = quantity - ? WHERE id = ?`).run(
        remainingToConsume,
        row.id
      );
      remainingToConsume = 0;
    }
  }

  return totalAvailable - quantity;
}

export function getExchangeItemWithStock(itemId: string, userId?: string): ExchangeItem | null {
  const row = db
    .prepare(
      `SELECT item_id, name, category, rarity, icon_key, buy_price, sell_price,
              open_price_24h, volume_24h, liquidity, updated_at
       FROM exchange_items
       WHERE item_id = ?`
    )
    .get(itemId) as
    | {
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
      }
    | undefined;

  if (!row) return null;

  let stockHeld = 0;
  if (userId) {
    const held = db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS total
         FROM vault_items
         WHERE user_id = ? AND item_id = ? AND status = 'ready'`
      )
      .get(userId, itemId) as { total: number };
    stockHeld = held.total;
  }

  return {
    itemId: row.item_id,
    name: row.name,
    category: row.category,
    rarity: row.rarity,
    iconKey: row.icon_key,
    buyPrice: row.buy_price,
    sellPrice: row.sell_price,
    volume24h: row.volume_24h,
    liquidity: row.liquidity,
    change24hPct: computeChangePct(row.buy_price, row.open_price_24h),
    stockHeld,
    updatedAt: row.updated_at,
  };
}

export function mapAuctionRow(row: {
  id: string;
  seller_id: string;
  seller_username: string;
  item_id: string;
  item_name: string;
  rarity: Rarity;
  quantity: number;
  starting_bid: number;
  current_bid: number;
  bid_count: number;
  highest_bidder_id: string | null;
  highest_bidder_username: string | null;
  status: AuctionStatus;
  ends_at: string;
  created_at: string;
}): Auction {
  return {
    id: row.id,
    sellerId: row.seller_id,
    sellerUsername: row.seller_username,
    itemId: row.item_id,
    itemName: row.item_name,
    rarity: row.rarity,
    quantity: row.quantity,
    startingBid: row.starting_bid,
    currentBid: row.current_bid,
    minNextBid: computeMinNextBid(row.starting_bid, row.current_bid),
    bidCount: row.bid_count,
    highestBidderId: row.highest_bidder_id,
    highestBidderUsername: row.highest_bidder_username,
    status: row.status,
    endsAt: row.ends_at,
    createdAt: row.created_at,
  };
}

export function getAuctionById(auctionId: string): Auction | null {
  const row = db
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
       WHERE a.id = ?`
    )
    .get(auctionId) as Parameters<typeof mapAuctionRow>[0] | undefined;

  return row ? mapAuctionRow(row) : null;
}

export function getBankStatusForUser(userId: string): BankStatus {
  const now = new Date();
  let bank = db
    .prepare(`SELECT user_id, tier, balance, last_interest_at FROM bank_accounts WHERE user_id = ?`)
    .get(userId) as
    | { user_id: string; tier: number; balance: number; last_interest_at: string }
    | undefined;

  if (!bank) {
    const nowIso = now.toISOString();
    db.prepare(
      `INSERT INTO bank_accounts (user_id, tier, balance, last_interest_at) VALUES (?, 1, 0, ?)`
    ).run(userId, nowIso);
    bank = { user_id: userId, tier: 1, balance: 0, last_interest_at: nowIso };
  }

  const user = db.prepare(`SELECT glaci FROM users WHERE id = ?`).get(userId) as { glaci: number };
  const tierCfg = BANK_TIERS[bank.tier] ?? BANK_TIERS[1]!;

  const lastMs = Date.parse(bank.last_interest_at);
  const cycleMs = 24 * 3600 * 1000;
  const elapsedMs = Math.max(0, now.getTime() - lastMs);
  const fullCycles = Math.floor(elapsedMs / cycleMs);
  const nextInterestAt = new Date(lastMs + cycleMs).toISOString();

  // Compute pending interest capped by remaining capacity
  const rawInterest =
    fullCycles > 0
      ? Math.floor(bank.balance * (tierCfg.interestRatePct / 100) * Math.min(fullCycles, 7))
      : 0;
  const pendingInterest = Math.max(0, Math.min(rawInterest, tierCfg.capacity - bank.balance));

  return {
    tier: tierCfg.tier,
    tierName: tierCfg.tierName,
    balance: bank.balance,
    capacity: tierCfg.capacity,
    interestRatePct: tierCfg.interestRatePct,
    pendingInterest,
    lastInterestAt: bank.last_interest_at,
    nextInterestAt,
    upgradeCost: tierCfg.upgradeCost,
    purseGlaci: user.glaci,
  };
}

export function extractorMetricsForLevel(level: number): {
  ratePerHour: number;
  maxStorage: number;
  maxFuelSeconds: number;
  fuelCostPerRefill: number;
  upgradeCost: number | null;
} {
  const lvl = Math.max(1, Math.min(10, level));
  return {
    ratePerHour: 6 + (lvl - 1) * 4,
    maxStorage: 40 + (lvl - 1) * 25,
    maxFuelSeconds: 21_600 + (lvl - 1) * 3_600,
    fuelCostPerRefill: 150 + (lvl - 1) * 75,
    upgradeCost: lvl >= 10 ? null : Math.round(800 * Math.pow(1.65, lvl - 1)),
  };
}

export function recalculateAndMapExtractor(extractorId: string, now = new Date()): Extractor | null {
  const row = db
    .prepare(
      `SELECT e.id, e.slot_index, e.name, e.item_id, ei.name AS item_name,
              e.level, e.stored_qty, e.fuel_seconds_remaining, e.last_calculated_at
       FROM extractors e
       JOIN exchange_items ei ON ei.item_id = e.item_id
       WHERE e.id = ?`
    )
    .get(extractorId) as
    | {
        id: string;
        slot_index: number;
        name: string;
        item_id: string;
        item_name: string;
        level: number;
        stored_qty: number;
        fuel_seconds_remaining: number;
        last_calculated_at: string;
      }
    | undefined;

  if (!row) return null;

  const metrics = extractorMetricsForLevel(row.level);
  const nowIso = now.toISOString();
  const elapsedSec = Math.max(0, Math.floor((now.getTime() - Date.parse(row.last_calculated_at)) / 1000));
  const activeSec = Math.min(elapsedSec, row.fuel_seconds_remaining);

  let storedQty = row.stored_qty;
  let fuelRemaining = row.fuel_seconds_remaining;

  if (activeSec > 0 && storedQty < metrics.maxStorage) {
    const produced = Math.floor((activeSec * metrics.ratePerHour) / 3600);
    if (produced > 0) {
      storedQty = Math.min(metrics.maxStorage, storedQty + produced);
      fuelRemaining = Math.max(0, fuelRemaining - activeSec);
      db.prepare(
        `UPDATE extractors
         SET stored_qty = ?, fuel_seconds_remaining = ?, last_calculated_at = ?
         WHERE id = ?`
      ).run(storedQty, fuelRemaining, nowIso, row.id);
    } else if (elapsedSec >= 60) {
      fuelRemaining = Math.max(0, fuelRemaining - activeSec);
      db.prepare(
        `UPDATE extractors SET fuel_seconds_remaining = ?, last_calculated_at = ? WHERE id = ?`
      ).run(fuelRemaining, nowIso, row.id);
    }
  }

  return {
    id: row.id,
    slotIndex: row.slot_index,
    name: row.name,
    itemId: row.item_id,
    itemName: row.item_name,
    level: row.level,
    ratePerHour: metrics.ratePerHour,
    storedQty,
    maxStorage: metrics.maxStorage,
    fuelSecondsRemaining: fuelRemaining,
    maxFuelSeconds: metrics.maxFuelSeconds,
    fuelCostPerRefill: metrics.fuelCostPerRefill,
    upgradeCost: metrics.upgradeCost,
    lastCalculatedAt: nowIso,
  };
}

export function settleUserHunts(userId: string): void {
  const nowIso = new Date().toISOString();
  const pendingRuns = db
    .prepare(
      `SELECT id, hunt_code, completes_at
       FROM hunt_runs
       WHERE user_id = ? AND outcome = 'pending' AND completes_at <= ?`
    )
    .all(userId, nowIso) as { id: string; hunt_code: HuntCode; completes_at: string }[];

  if (pendingRuns.length === 0) return;

  runInTransaction(() => {
    const user = db
      .prepare(`SELECT id, level, glaci FROM users WHERE id = ?`)
      .get(userId) as { id: string; level: number; glaci: number } | undefined;
    if (!user) return;

    let currentGlaci = user.glaci;

    for (const run of pendingRuns) {
      const def = HUNT_DEFINITIONS.find((h) => h.code === run.hunt_code);
      if (!def) continue;

      const levelBonus = Math.min(12, Math.max(-10, (user.level - def.recommendedLevel) * 2));
      const winChance = Math.max(25, Math.min(95, def.victoryBasePct + levelBonus));
      const roll = crypto.randomInt(1, 101);
      const victory = roll <= winChance;

      if (victory) {
        const rewardGlaci = crypto.randomInt(def.minRewardGlaci, def.maxRewardGlaci + 1);
        const rewardXp = def.rewardXp;
        currentGlaci = Math.min(MAX_SAFE_CURRENCY, currentGlaci + rewardGlaci);

        db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(currentGlaci, userId);
        grantUserXp(userId, rewardXp);

        let lootItemId: string | null = null;
        for (const loot of def.lootPreview) {
          if (crypto.randomInt(1, 101) <= loot.dropPct) {
            lootItemId = loot.itemId;
            addVaultItem({
              userId,
              itemId: loot.itemId,
              quantity: 1,
              source: "hunt",
            });
            break;
          }
        }

        addLedgerEntry({
          userId,
          kind: "hunt",
          deltaGlaci: rewardGlaci,
          balanceAfter: currentGlaci,
          refId: run.id,
          note: `Victorie Frost Hunt: ${def.name}`,
          createdAt: nowIso,
        });

        db.prepare(
          `UPDATE hunt_runs
           SET outcome = 'victory', reward_glaci = ?, reward_xp = ?, loot_item_id = ?, settled_at = ?
           WHERE id = ?`
        ).run(rewardGlaci, rewardXp, lootItemId, nowIso, run.id);

        createNotification(
          userId,
          "hunt_complete",
          `Victorie: ${def.name}`,
          `Ai câștigat ${rewardGlaci} Glaci și ${rewardXp} XP${lootItemId ? " + pradă în Seif!" : "."}`
        );
      } else {
        const consolationXp = Math.floor(def.rewardXp * 0.25);
        grantUserXp(userId, consolationXp);
        db.prepare(
          `UPDATE hunt_runs
           SET outcome = 'defeat', reward_glaci = 0, reward_xp = ?, settled_at = ?
           WHERE id = ?`
        ).run(consolationXp, nowIso, run.id);

        createNotification(
          userId,
          "hunt_complete",
          `Înfrângere: ${def.name}`,
          `Expediția a eșuat, dar ai acumulat ${consolationXp} XP de experiență.`
        );
      }
    }
  });
}

export function buildFrostHuntsForUser(userId: string): FrostHunt[] {
  settleUserHunts(userId);

  return HUNT_DEFINITIONS.map((def) => {
    const latestRun = db
      .prepare(
        `SELECT id, started_at, completes_at, outcome
         FROM hunt_runs
         WHERE user_id = ? AND hunt_code = ?
         ORDER BY started_at DESC
         LIMIT 1`
      )
      .get(userId, def.code) as
      | {
          id: string;
          started_at: string;
          completes_at: string;
          outcome: "pending" | "victory" | "defeat";
        }
      | undefined;

    // Show activeRun if pending or completed within the last 10 minutes
    let activeRun: FrostHunt["activeRun"] = null;
    if (latestRun) {
      const recentEnough =
        latestRun.outcome === "pending" ||
        Date.now() - Date.parse(latestRun.completes_at) < 10 * 60 * 1000;
      if (recentEnough) {
        activeRun = {
          runId: latestRun.id,
          startedAt: latestRun.started_at,
          completesAt: latestRun.completes_at,
          outcome: latestRun.outcome,
        };
      }
    }

    return {
      id: def.id,
      code: def.code,
      name: def.name,
      tier: def.tier,
      recommendedLevel: def.recommendedLevel,
      entryCostGlaci: def.entryCostGlaci,
      durationSeconds: def.durationSeconds,
      minRewardGlaci: def.minRewardGlaci,
      maxRewardGlaci: def.maxRewardGlaci,
      rewardXp: def.rewardXp,
      lootPreview: def.lootPreview,
      activeRun,
    };
  });
}

export function mapServerEvent(
  row: {
    id: string;
    type: ServerEvent["type"];
    title: string;
    description: string;
    multiplier: number;
    status: ServerEvent["status"];
    starts_at: string;
    ends_at: string;
    launched_by: string;
    rsvp_count: number;
    rsvped_by_me: number;
  }
): ServerEvent {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description,
    multiplier: round2(row.multiplier),
    status: row.status,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    rsvpCount: row.rsvp_count,
    rsvpedByMe: row.rsvped_by_me === 1,
    launchedBy: row.launched_by,
  };
}

export async function settleExpiredAuctions(): Promise<void> {
  const nowIso = new Date().toISOString();
  const expired = db
    .prepare(
      `SELECT id, seller_id, highest_bidder_id
       FROM auctions
       WHERE status = 'active' AND ends_at <= ?`
    )
    .all(nowIso) as { id: string; seller_id: string; highest_bidder_id: string | null }[];

  for (const row of expired) {
    const lockKeys = [`auction:${row.id}`, `account:${row.seller_id}`];
    if (row.highest_bidder_id) {
      lockKeys.push(`account:${row.highest_bidder_id}`);
    }

    await withLocks(lockKeys, () => {
      const settled = runInTransaction(() => {
        const auc = db
          .prepare(
            `SELECT a.*, ei.name AS item_name, b.username AS winner_username
             FROM auctions a
             JOIN exchange_items ei ON ei.item_id = a.item_id
             LEFT JOIN users b ON b.id = a.highest_bidder_id
             WHERE a.id = ? AND a.status = 'active' AND a.ends_at <= ?`
          )
          .get(row.id, nowIso) as
          | {
              id: string;
              seller_id: string;
              item_id: string;
              item_name: string;
              quantity: number;
              current_bid: number;
              highest_bidder_id: string | null;
              winner_username: string | null;
            }
          | undefined;

        if (!auc) return null;

        if (auc.highest_bidder_id && auc.current_bid > 0) {
          // Award item to highest bidder, pay 95% (5% auction house fee) to seller
          addVaultItem({
            userId: auc.highest_bidder_id,
            itemId: auc.item_id,
            quantity: auc.quantity,
            source: "auction",
          });

          const payout = Math.max(1, Math.floor(auc.current_bid * 0.95));
          const seller = db
            .prepare(`SELECT glaci FROM users WHERE id = ?`)
            .get(auc.seller_id) as { glaci: number } | undefined;

          if (seller) {
            const newBal = Math.min(MAX_SAFE_CURRENCY, seller.glaci + payout);
            db.prepare(`UPDATE users SET glaci = ? WHERE id = ?`).run(newBal, auc.seller_id);
            addLedgerEntry({
              userId: auc.seller_id,
              kind: "auction_payout",
              deltaGlaci: payout,
              balanceAfter: newBal,
              refId: auc.id,
              note: `Licitație vândută: ${auc.quantity}x ${auc.item_name}`,
              createdAt: nowIso,
            });
            createNotification(
              auc.seller_id,
              "auction_sold",
              "Licitație vândută!",
              `${auc.quantity}x ${auc.item_name} a fost vândut către ${auc.winner_username ?? "jucător"} pentru ${auc.current_bid} Glaci (încasat ${payout} Glaci).`
            );
          }

          createNotification(
            auc.highest_bidder_id,
            "auction_won",
            "Ai câștigat licitația!",
            `Ai primit ${auc.quantity}x ${auc.item_name} în Seiful Offline.`
          );

          db.prepare(`UPDATE auctions SET status = 'sold' WHERE id = ?`).run(auc.id);
          return {
            auctionId: auc.id,
            itemId: auc.item_id,
            itemName: auc.item_name,
            finalPrice: auc.current_bid,
            winnerUsername: auc.winner_username,
            status: "sold" as const,
          };
        } else {
          // Return escrowed item to seller
          addVaultItem({
            userId: auc.seller_id,
            itemId: auc.item_id,
            quantity: auc.quantity,
            source: "auction",
          });
          db.prepare(`UPDATE auctions SET status = 'expired' WHERE id = ?`).run(auc.id);
          createNotification(
            auc.seller_id,
            "auction_expired",
            "Licitație expirată",
            `${auc.quantity}x ${auc.item_name} nu a primit oferte și a fost returnat în Seif.`
          );
          return {
            auctionId: auc.id,
            itemId: auc.item_id,
            itemName: auc.item_name,
            finalPrice: 0,
            winnerUsername: null,
            status: "expired" as const,
          };
        }
      });

      if (settled) {
        wsHub.broadcastPublic("auction_sold", settled);
      }
    });
  }
}

export function syncServerEventStatuses(): void {
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE server_events SET status = 'live'
     WHERE status = 'scheduled' AND starts_at <= ? AND ends_at > ?`
  ).run(nowIso, nowIso);
  db.prepare(
    `UPDATE server_events SET status = 'ended'
     WHERE status IN ('scheduled', 'live') AND ends_at <= ?`
  ).run(nowIso);
}

let tickCounter = 0;

/**
 * Periodic 10-second market tick: gentle mean-reverting drift on Piața de Gheață & Stocks,
 * settles expired auctions, syncs server event statuses, and broadcasts `exchange_tick`.
 */
export async function runMarketTick(): Promise<void> {
  tickCounter += 1;
  const nowIso = new Date().toISOString();

  syncServerEventStatuses();
  await settleExpiredAuctions();

  const tickItems = runInTransaction(() => {
    const items = db
      .prepare(
        `SELECT item_id, base_price, buy_price, sell_price, open_price_24h, volume_24h
         FROM exchange_items`
      )
      .all() as {
      item_id: string;
      base_price: number;
      buy_price: number;
      sell_price: number;
      open_price_24h: number;
      volume_24h: number;
    }[];

    const updatedList: {
      itemId: string;
      buyPrice: number;
      sellPrice: number;
      change24hPct: number;
      volume24h: number;
    }[] = [];

    const updateStmt = db.prepare(
      `UPDATE exchange_items SET buy_price = ?, sell_price = ?, updated_at = ? WHERE item_id = ?`
    );
    const histStmt = db.prepare(
      `INSERT INTO exchange_price_history (id, item_id, ts, buy_price, sell_price, volume)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const item of items) {
      // Gentle mean reversion + micro noise (-1.2% .. +1.2%)
      const noise = (crypto.randomInt(-120, 121) / 10000);
      const reversion = ((item.base_price - item.buy_price) / Math.max(1, item.base_price)) * 0.04;
      const nextBuy = Math.max(
        1,
        Math.min(MAX_SAFE_CURRENCY, Math.round(item.buy_price * (1 + noise + reversion)))
      );
      const nextSell = Math.max(1, Math.min(nextBuy, Math.round(nextBuy * 0.94)));

      updateStmt.run(nextBuy, nextSell, nowIso, item.item_id);

      // Persist a history point every 6 ticks (~1 minute) to keep DB lean
      if (tickCounter % 6 === 0) {
        histStmt.run(
          `eph_${crypto.randomUUID().slice(0, 12)}`,
          item.item_id,
          nowIso,
          nextBuy,
          nextSell,
          0
        );
      }

      updatedList.push({
        itemId: item.item_id,
        buyPrice: nextBuy,
        sellPrice: nextSell,
        change24hPct: computeChangePct(nextBuy, item.open_price_24h),
        volume24h: item.volume_24h,
      });
    }

    // Gentle stock price drift
    const stocks = db
      .prepare(`SELECT symbol, base_price, price FROM stocks`)
      .all() as { symbol: string; base_price: number; price: number }[];
    const updateStock = db.prepare(`UPDATE stocks SET price = ?, updated_at = ? WHERE symbol = ?`);
    const stockHist = db.prepare(
      `INSERT INTO stock_price_history (id, symbol, ts, buy_price, sell_price, volume)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const st of stocks) {
      const noise = crypto.randomInt(-100, 101) / 10000;
      const reversion = ((st.base_price - st.price) / Math.max(1, st.base_price)) * 0.03;
      const nextPrice = Math.max(5, Math.round(st.price * (1 + noise + reversion)));
      updateStock.run(nextPrice, nowIso, st.symbol);
      if (tickCounter % 6 === 0) {
        stockHist.run(
          `sph_${crypto.randomUUID().slice(0, 12)}`,
          st.symbol,
          nowIso,
          nextPrice,
          Math.max(1, Math.round(nextPrice * 0.99)),
          0
        );
      }
    }

    return updatedList;
  });

  wsHub.broadcastPublic("exchange_tick", { items: tickItems });
}
