import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

export type UserRole = 'player' | 'mod' | 'admin' | 'owner';
export type MarketCategory = 'gear' | 'resources' | 'relics';
export type MarketRarity = 'common' | 'rare' | 'epic' | 'legendary';

export const ROLE_LEVEL: Record<UserRole, number> = {
  player: 0,
  mod: 1,
  admin: 2,
  owner: 3,
};

export interface UserDto {
  id: number;
  username: string;
  role: UserRole;
  coins: number;
  level: number;
  xp: number;
  playtimeHours: number;
  dailyClaimed: boolean;
  online: boolean;
  clanName: string | null;
  vaultCount: number;
}

export interface MarketItemDto {
  id: string;
  name: string;
  category: MarketCategory;
  rarity: MarketRarity;
  price: number;
  seller: string;
  isPlayerListing: boolean;
}

export interface VaultItemDto {
  id: number;
  itemName: string;
  rarity: string;
  quantity: number;
  createdAt: string;
}

export interface ChatMessageDto {
  id: number;
  username: string;
  role: string;
  text: string;
  createdAt: string;
}

export interface ClanDto {
  id: number;
  name: string;
  tag: string;
  leader: string;
  members: number;
  level: number;
}

export interface BountyDto {
  id: number;
  target: string;
  placer: string;
  amount: number;
}

export interface ActivityDto {
  id: number;
  text: string;
  createdAt: string;
}

export interface AdminPlayerDto {
  username: string;
  role: string;
  coins: number;
  online: boolean;
}

interface RawUserRow {
  id: number;
  username: string;
  role: UserRole;
  coins: number;
  level: number;
  xp: number;
  playtime_hours: number;
  daily_claimed_at: string | null;
  online: number;
  clan_name: string | null;
  vault_count: number;
}

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function isUniqueConstraintError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.message.includes('UNIQUE constraint failed');
}

function mapUserRow(row: RawUserRow): UserDto {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    coins: row.coins,
    level: row.level,
    xp: row.xp,
    playtimeHours: row.playtime_hours,
    dailyClaimed: row.daily_claimed_at === todayUtc(),
    online: row.online === 1,
    clanName: row.clan_name ?? null,
    vaultCount: row.vault_count,
  };
}

export function getUserById(db: DatabaseSync, id: number): UserDto | null {
  const row = db
    .prepare(
      `SELECT
        u.id,
        u.username,
        u.role,
        u.coins,
        u.level,
        u.xp,
        u.playtime_hours,
        u.daily_claimed_at,
        u.online,
        c.name AS clan_name,
        COALESCE((SELECT SUM(v.quantity) FROM vault_items v WHERE v.user_id = u.id AND v.claimed = 0), 0) AS vault_count
      FROM users u
      LEFT JOIN clans c ON c.id = u.clan_id
      WHERE u.id = ?`,
    )
    .get(id) as unknown as RawUserRow | undefined;

  return row ? mapUserRow(row) : null;
}

export function logActivity(db: DatabaseSync, text: string): ActivityDto {
  const createdAt = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO activity (text, created_at) VALUES (?, ?)')
    .run(text, createdAt);
  return {
    id: Number(result.lastInsertRowid),
    text,
    createdAt,
  };
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS clans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      tag TEXT NOT NULL UNIQUE COLLATE NOCASE,
      leader TEXT NOT NULL,
      members INTEGER NOT NULL DEFAULT 1,
      level INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'mod', 'admin', 'owner')),
      coins INTEGER NOT NULL DEFAULT 2500 CHECK (coins >= 0),
      level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      playtime_hours INTEGER NOT NULL DEFAULT 0,
      daily_claimed_at TEXT,
      online INTEGER NOT NULL DEFAULT 1,
      clan_id INTEGER REFERENCES clans(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS market_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('gear', 'resources', 'relics')),
      rarity TEXT NOT NULL CHECK (rarity IN ('common', 'rare', 'epic', 'legendary')),
      price INTEGER NOT NULL CHECK (price > 0),
      seller TEXT NOT NULL,
      is_player_listing INTEGER NOT NULL DEFAULT 0,
      mc_item TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vault_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_name TEXT NOT NULL,
      rarity TEXT NOT NULL,
      mc_item TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      claimed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bounties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target TEXT NOT NULL,
      placer TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK (amount >= 100),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_vault_user_claimed ON vault_items(user_id, claimed);
    CREATE INDEX IF NOT EXISTS idx_chat_id ON chat_messages(id DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_id ON activity(id DESC);
  `);
}

function seedDatabase(db: DatabaseSync): void {
  const now = new Date().toISOString();

  withTransaction(db, () => {
    const clanCount = (db.prepare('SELECT COUNT(*) AS count FROM clans').get() as { count: number }).count;
    if (clanCount === 0) {
      const insertClan = db.prepare(
        'INSERT INTO clans (name, tag, leader, members, level) VALUES (?, ?, ?, ?, ?)',
      );
      insertClan.run('FrostGuard', 'FRST', 'Admin', 12, 4);
      insertClan.run('NordicWolves', 'WOLF', 'FrostArcher', 8, 3);
      insertClan.run('GlacierBorn', 'GLAC', 'KairoMC', 5, 2);
    }

    const adminExists = db
      .prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE')
      .get('Admin') as { id: number } | undefined;

    if (!adminExists) {
      const frostGuard = db
        .prepare('SELECT id FROM clans WHERE name = ? COLLATE NOCASE')
        .get('FrostGuard') as { id: number } | undefined;
      const passwordHash = bcrypt.hashSync('IceLegends2026!', 10);

      db.prepare(
        `INSERT INTO users (username, password_hash, role, coins, level, xp, playtime_hours, daily_claimed_at, online, clan_id, created_at)
         VALUES (?, ?, 'owner', 25000, 14, 420, 86, NULL, 1, ?, ?)`,
      ).run('Admin', passwordHash, frostGuard?.id ?? null, now);
    }

    const marketCount = (
      db.prepare('SELECT COUNT(*) AS count FROM market_items').get() as { count: number }
    ).count;
    if (marketCount === 0) {
      const insertItem = db.prepare(
        `INSERT INTO market_items (id, name, category, rarity, price, seller, is_player_listing, mc_item)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const items: Array<
        [string, string, MarketCategory, MarketRarity, number, string, number, string]
      > = [
        ['frostblade-netherite', 'Sabie Frostblade Netherite', 'gear', 'legendary', 1800, 'IceMarket', 0, 'netherite_sword'],
        ['elytra-glaciala', 'Elytra Glacială', 'gear', 'epic', 1400, 'IceMarket', 0, 'elytra'],
        ['tarnacop-fortuna', 'Târnăcop Fortuna III', 'gear', 'rare', 750, 'IceMarket', 0, 'diamond_pickaxe'],
        ['blocuri-diamant-x8', 'Pachet 8 Blocuri Diamant', 'resources', 'rare', 600, 'IceMarket', 0, 'diamond_block'],
        ['lingouri-netherite-x4', 'Set 4 Lingouri Netherite', 'resources', 'epic', 950, 'IceMarket', 0, 'netherite_ingot'],
        ['stack-lemn-molid', 'Stack Bușteni Molid', 'resources', 'common', 120, 'IceMarket', 0, 'spruce_log'],
        ['totem-nemuririi', 'Totemul Nemuririi', 'relics', 'legendary', 1500, 'Admin', 1, 'totem_of_undying'],
        ['far-arctic', 'Farul Arctic (Beacon)', 'relics', 'epic', 2100, 'IceMarket', 0, 'beacon'],
      ];
      for (const item of items) {
        insertItem.run(...item);
      }
    }

    const chatCount = (
      db.prepare('SELECT COUNT(*) AS count FROM chat_messages').get() as { count: number }
    ).count;
    if (chatCount === 0) {
      const insertChat = db.prepare(
        'INSERT INTO chat_messages (username, role, text, created_at) VALUES (?, ?, ?, ?)',
      );
      const baseMs = Date.now() - 180_000;
      insertChat.run(
        'Admin',
        'owner',
        'Bine ați venit pe IceLegends SMP! Verifică piața și recompensa zilnică.',
        new Date(baseMs).toISOString(),
      );
      insertChat.run(
        'FrostArcher',
        'mod',
        'Evenimentul de minerit glacial începe diseară la 20:00.',
        new Date(baseMs + 60_000).toISOString(),
      );
      insertChat.run(
        'KairoMC',
        'player',
        'Clanul GlacierBorn recrutează constructori și exploratori!',
        new Date(baseMs + 120_000).toISOString(),
      );
    }

    const bountyCount = (
      db.prepare('SELECT COUNT(*) AS count FROM bounties').get() as { count: number }
    ).count;
    if (bountyCount === 0) {
      const insertBounty = db.prepare(
        'INSERT INTO bounties (target, placer, amount, created_at) VALUES (?, ?, ?, ?)',
      );
      insertBounty.run('ShadowVex', 'Admin', 1200, now);
      insertBounty.run('KairoMC', 'FrostArcher', 750, now);
    }

    const activityCount = (
      db.prepare('SELECT COUNT(*) AS count FROM activity').get() as { count: number }
    ).count;
    if (activityCount === 0) {
      const insertActivity = db.prepare('INSERT INTO activity (text, created_at) VALUES (?, ?)');
      const baseMs = Date.now() - 240_000;
      insertActivity.run('IceLegends SMP a pornit pe Paper 26.1.2.', new Date(baseMs).toISOString());
      insertActivity.run('Clanul FrostGuard a atins nivelul 4.', new Date(baseMs + 60_000).toISOString());
      insertActivity.run('Admin a listat Totemul Nemuririi în piață.', new Date(baseMs + 120_000).toISOString());
    }
  });
}

export function createDb(dbPath = './data/icelegends.sqlite'): DatabaseSync {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  initSchema(db);
  seedDatabase(db);
  return db;
}
