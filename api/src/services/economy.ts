import { getDb, runInTransaction } from '../db/database';
import { wsHub } from './wsHub';

export const BANK_TIERS = [
  { tier: 1, name: 'Începător', maxBalance: 100_000, interestRate: 0.015, upgradeCost: 0 },
  { tier: 2, name: 'Argint',    maxBalance: 500_000, interestRate: 0.02,  upgradeCost: 25_000 },
  { tier: 3, name: 'Aur',       maxBalance: 2_500_000, interestRate: 0.025, upgradeCost: 150_000 },
  { tier: 4, name: 'Imperial',  maxBalance: 15_000_000, interestRate: 0.035, upgradeCost: 750_000 },
] as const;

export function adjustCoins(
  accountId: number,
  delta: number,
  category: string,
  detail: string
): number {
  return runInTransaction((db) => {
    const row = db.prepare('SELECT coins FROM accounts WHERE id = ?').get(accountId) as
      | { coins: number }
      | undefined;
    if (!row) throw new Error('Cont inexistent.');
    const next = row.coins + delta;
    if (next < 0) throw new Error(`Fonduri insuficiente. Ai ${row.coins} coins.`);
    db.prepare('UPDATE accounts SET coins = ? WHERE id = ?').run(next, accountId);
    db.prepare(
      'INSERT INTO ledger (account_id, delta, balance_after, category, detail) VALUES (?, ?, ?, ?, ?)'
    ).run(accountId, delta, next, category, detail);
    return next;
  });
}

export function addVaultItem(params: {
  accountId: number;
  itemId: string;
  itemName: string;
  rarity?: string;
  quantity?: number;
  source: string;
  metadata?: Record<string, unknown>;
}): number {
  const db = getDb();
  const res = db
    .prepare(
      `INSERT INTO vault_items (account_id, item_id, item_name, rarity, quantity, metadata_json, source)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      params.accountId,
      params.itemId,
      params.itemName,
      params.rarity || 'COMMON',
      params.quantity || 1,
      JSON.stringify(params.metadata || {}),
      params.source
    );
  notifyUser(
    params.accountId,
    'vault',
    'Item nou în Seif (/claim)',
    `${params.quantity || 1}x ${params.itemName} (${params.source})`
  );
  return Number(res.lastInsertRowid);
}

export function notifyUser(accountId: number, type: string, title: string, body: string): void {
  const db = getDb();
  db.prepare('INSERT INTO notifications (account_id, type, title, body) VALUES (?, ?, ?, ?)').run(
    accountId,
    type,
    title,
    body
  );
  wsHub.sendToUser(accountId, 'notification', { type, title, body });
}

export function computePlayerSummary(accountId: number) {
  const db = getDb();
  const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId) as
    | Record<string, unknown>
    | undefined;
  if (!acc) return null;

  const skills = db
    .prepare('SELECT element, xp, level FROM element_skills WHERE account_id = ?')
    .all(accountId) as { element: string; xp: number; level: number }[];
  const skillAvg = skills.length
    ? Number((skills.reduce((s, r) => s + r.level, 0) / skills.length).toFixed(1))
    : 1.0;

  const relicPower =
    ((db
      .prepare('SELECT COALESCE(SUM(power_bonus), 0) as p FROM relic_hall WHERE account_id = ?')
      .get(accountId) as { p: number } | undefined)?.p) || 0;

  const legendPower =
    Math.floor(((acc.legend_xp as number) || 0) / 100) +
    Math.floor(skillAvg * 5) +
    relicPower;

  const holdingsVal =
    ((db
      .prepare('SELECT COALESCE(SUM(shares * avg_price), 0) as v FROM stock_holdings WHERE investor_id = ?')
      .get(accountId) as { v: number } | undefined)?.v) || 0;

  const networth = Math.round(
    ((acc.coins as number) || 0) + ((acc.bank_balance as number) || 0) + holdingsVal
  );

  const pendingVault =
    ((db
      .prepare('SELECT COUNT(*) as c FROM vault_items WHERE account_id = ? AND claimed = 0')
      .get(accountId) as { c: number } | undefined)?.c) || 0;

  const unreadNotifs =
    ((db
      .prepare('SELECT COUNT(*) as c FROM notifications WHERE account_id = ? AND read = 0')
      .get(accountId) as { c: number } | undefined)?.c) || 0;

  return {
    id: acc.id,
    uuid: acc.uuid,
    username: acc.username,
    role: acc.role,
    title: acc.title,
    bio: acc.bio,
    discordHandle: acc.discord_handle,
    reputation: acc.reputation,
    coins: acc.coins,
    bankBalance: acc.bank_balance,
    bankTier: acc.bank_tier,
    legendPower,
    legendXp: acc.legend_xp,
    seasonXp: acc.season_xp,
    seasonLevel: Math.min(30, Math.floor(((acc.season_xp as number) || 0) / 250) + 1),
    dailyStreak: acc.daily_streak,
    playtimeMinutes: acc.playtime_minutes,
    kills: acc.kills,
    deaths: acc.deaths,
    online: Boolean(acc.online),
    currentWorld: acc.current_world,
    skillAverage: skillAvg,
    skills,
    networth,
    pendingVault,
    unreadNotifs,
    createdAt: acc.created_at,
  };
}
