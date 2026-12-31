import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import {
  getRpgClassById,
  isValidRpgClassId,
  RPG_CLASSES,
  RPG_COLLECTIONS,
  RPG_DUNGEONS,
  type RarityId,
  type RpgAbilityDef,
  type RpgClassDef,
  type RpgClassId,
  type RpgStatsDto,
} from './catalog.js';

export type UserRole = 'player' | 'mod' | 'admin' | 'owner';
export type MarketCategory = 'gear' | 'resources' | 'relics';
export type ChatChannel = 'global' | 'guild' | 'private';
export type ChatSource = 'web' | 'minecraft';

export const ROLE_LEVEL: Record<UserRole, number> = {
  player: 0,
  mod: 1,
  admin: 2,
  owner: 3,
};

export interface BootstrapOwnerConfig {
  username?: string;
  password?: string;
}

export interface UserDto {
  id: number;
  username: string;
  role: UserRole;
  coins: number;
  bankCoins: number;
  reservedCoins: number;
  level: number;
  xp: number;
  playtimeHours: number;
  dailyClaimed: boolean;
  online: boolean;
  clanId: number | null;
  clanName: string | null;
  vaultCount: number;
  rpgClass: RpgClassId;
  skillPoints: number;
  minecraftUuid: string | null;
  minecraftName: string | null;
  minecraftLinked: boolean;
  lastSyncAt: string | null;
  stats: Record<string, unknown> | null;
  equipment: Record<string, unknown> | null;
  professions: Record<string, unknown> | null;
}

export interface InternalUserRecord extends UserDto {
  tokenVersion: number;
}

export interface RpgAbilityDto extends RpgAbilityDef {
  rank: number;
}

export interface RpgClassDto extends Omit<RpgClassDef, 'abilities'> {
  abilities: RpgAbilityDto[];
}

export interface RpgCollectionDto {
  id: string;
  name: string;
  category: string;
  current: number;
  goal: number;
  tier: number;
  rewardText: string;
}

export interface RpgDungeonDto {
  id: string;
  name: string;
  bossName: string;
  difficulty: 'normal' | 'eroic' | 'mitic';
  partySize: string;
  recommendedLevel: number;
  rewardGalbeni: number;
  rewardXp: number;
  mechanics: string[];
  activeRun: boolean;
}

export interface RpgProfileDto {
  rpgClass: RpgClassId;
  skillPoints: number;
  stats: RpgStatsDto;
  equipment: Record<string, unknown> | null;
  classes: RpgClassDto[];
  skillTree: RpgClassDef['skillTree'];
  collections: RpgCollectionDto[];
  dungeons: RpgDungeonDto[];
}

export interface MarketItemDto {
  id: string;
  name: string;
  category: MarketCategory;
  rarity: RarityId;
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
  channel: ChatChannel;
  source: ChatSource;
  guildId: number | null;
  recipientUserId: number | null;
  createdAt: string;
}

export interface ClanDto {
  id: number;
  name: string;
  tag: string;
  leader: string;
  description: string;
  members: number;
  level: number;
  xp: number;
  bankEnabled: false;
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
  id: number;
  username: string;
  role: UserRole;
  coins: number;
  bankCoins: number;
  reservedCoins: number;
  level: number;
  online: boolean;
  minecraftUuid: string | null;
  minecraftName: string | null;
  minecraftLinked: boolean;
}

export interface AuditLogInput {
  actorUserId: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown> | null;
}

interface RawUserRow {
  id: number;
  username: string;
  role: UserRole;
  coins: number;
  bank_coins: number;
  reserved_coins: number;
  level: number;
  xp: number;
  playtime_hours: number;
  daily_claimed_at: string | null;
  online: number;
  clan_id: number | null;
  clan_name: string | null;
  vault_count: number;
  rpg_class: string;
  skill_points: number;
  token_version: number;
  minecraft_uuid: string | null;
  minecraft_name: string | null;
  stats_json: string | null;
  equipment_json: string | null;
  professions_json: string | null;
  last_sync_at: string | null;
}

const SAFE_USERNAME_RE = /^[a-zA-Z0-9_]{3,16}$/;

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

function safeParseJsonObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function mapUserRow(row: RawUserRow): InternalUserRecord {
  const rpgClass: RpgClassId = isValidRpgClassId(row.rpg_class) ? row.rpg_class : 'warden';
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    coins: row.coins,
    bankCoins: row.bank_coins ?? 0,
    reservedCoins: row.reserved_coins ?? 0,
    level: row.level,
    xp: row.xp,
    playtimeHours: row.playtime_hours,
    dailyClaimed: row.daily_claimed_at === todayUtc(),
    online: row.online === 1,
    clanId: row.clan_id ?? null,
    clanName: row.clan_name ?? null,
    vaultCount: row.vault_count,
    rpgClass,
    skillPoints: row.skill_points,
    minecraftUuid: row.minecraft_uuid ?? null,
    minecraftName: row.minecraft_name ?? null,
    minecraftLinked: Boolean(row.minecraft_uuid),
    lastSyncAt: row.last_sync_at ?? null,
    stats: safeParseJsonObject(row.stats_json),
    equipment: safeParseJsonObject(row.equipment_json),
    professions: safeParseJsonObject(row.professions_json),
    tokenVersion: row.token_version ?? 1,
  };
}

export function toPublicUser(record: InternalUserRecord): UserDto {
  const { tokenVersion: _tv, ...user } = record;
  return user;
}

const USER_SELECT_SQL = `SELECT
  u.id,
  u.username,
  u.role,
  u.coins,
  u.bank_coins,
  u.reserved_coins,
  u.level,
  u.xp,
  u.playtime_hours,
  u.daily_claimed_at,
  u.online,
  u.clan_id,
  u.rpg_class,
  u.skill_points,
  u.token_version,
  u.minecraft_uuid,
  u.minecraft_name,
  u.stats_json,
  u.equipment_json,
  u.professions_json,
  u.last_sync_at,
  c.name AS clan_name,
  COALESCE((SELECT SUM(v.quantity) FROM vault_items v WHERE v.user_id = u.id AND v.claimed = 0), 0) AS vault_count
FROM users u
LEFT JOIN clans c ON c.id = u.clan_id`;

export function getInternalUserById(db: DatabaseSync, id: number): InternalUserRecord | null {
  const row = db.prepare(`${USER_SELECT_SQL} WHERE u.id = ?`).get(id) as unknown as
    | RawUserRow
    | undefined;
  return row ? mapUserRow(row) : null;
}

export function getUserById(db: DatabaseSync, id: number): UserDto | null {
  const record = getInternalUserById(db, id);
  return record ? toPublicUser(record) : null;
}

export function getUserByMinecraftUuid(db: DatabaseSync, uuid: string): UserDto | null {
  const row = db.prepare(`${USER_SELECT_SQL} WHERE u.minecraft_uuid = ?`).get(uuid) as unknown as
    | RawUserRow
    | undefined;
  return row ? toPublicUser(mapUserRow(row)) : null;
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

export function writeAuditLog(db: DatabaseSync, entry: AuditLogInput): number {
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO audit_logs (actor_user_id, actor_name, actor_role, action, target_type, target_id, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      entry.actorUserId,
      entry.actorName,
      entry.actorRole,
      entry.action,
      entry.targetType,
      entry.targetId ?? null,
      entry.details ? JSON.stringify(entry.details) : null,
      createdAt,
    );
  return Number(result.lastInsertRowid);
}

function computeCollectionProgress(current: number, goals: number[]): { tier: number; goal: number } {
  let tier = 0;
  for (const threshold of goals) {
    if (current >= threshold) {
      tier += 1;
    } else {
      return { tier, goal: threshold };
    }
  }
  return { tier, goal: goals[goals.length - 1] ?? 1 };
}

function computeUserStats(
  user: UserDto,
  activeClass: RpgClassDef,
  abilityRanks: Map<string, number>,
): RpgStatsDto {
  if (user.stats) {
    const s = user.stats;
    if (
      typeof s.hp === 'number' &&
      typeof s.defense === 'number' &&
      typeof s.strength === 'number' &&
      typeof s.critChance === 'number' &&
      typeof s.mana === 'number' &&
      typeof s.speed === 'number'
    ) {
      return {
        hp: s.hp,
        defense: s.defense,
        strength: s.strength,
        critChance: s.critChance,
        mana: s.mana,
        speed: s.speed,
      };
    }
  }

  const levelBonus = Math.max(0, user.level - 1);
  const upgradedRanks = activeClass.abilities.reduce((sum, ability) => {
    const rank = abilityRanks.get(ability.id) ?? 1;
    return sum + Math.max(0, rank - 1);
  }, 0);

  const base = activeClass.baseStats;
  return {
    hp: base.hp + levelBonus * 12 + upgradedRanks * 8,
    defense: base.defense + levelBonus * 3 + upgradedRanks * 2,
    strength: base.strength + levelBonus * 3 + upgradedRanks * 2,
    critChance: Math.min(85, Math.round(base.critChance + levelBonus * 0.5 + upgradedRanks)),
    mana: base.mana + levelBonus * 8 + upgradedRanks * 6,
    speed: base.speed + Math.min(30, levelBonus) + upgradedRanks,
  };
}

export function getRpgProfileForUser(db: DatabaseSync, user: UserDto): RpgProfileDto {
  const abilityRows = db
    .prepare('SELECT ability_id, rank FROM user_abilities WHERE user_id = ?')
    .all(user.id) as Array<{ ability_id: string; rank: number }>;
  const abilityRanks = new Map<string, number>(
    abilityRows.map((row) => [row.ability_id, row.rank]),
  );

  const collectionRows = db
    .prepare('SELECT collection_id, current FROM user_collections WHERE user_id = ?')
    .all(user.id) as Array<{ collection_id: string; current: number }>;
  const collectionMap = new Map<string, number>(
    collectionRows.map((row) => [row.collection_id, row.current]),
  );

  const activeDungeonRows = db
    .prepare("SELECT DISTINCT dungeon_id FROM user_dungeons WHERE user_id = ? AND status = 'active'")
    .all(user.id) as Array<{ dungeon_id: string }>;
  const activeDungeons = new Set<string>(activeDungeonRows.map((row) => row.dungeon_id));

  const activeClass = getRpgClassById(user.rpgClass);
  const stats = computeUserStats(user, activeClass, abilityRanks);

  const classes: RpgClassDto[] = RPG_CLASSES.map((cls) => ({
    ...cls,
    baseStats: { ...cls.baseStats },
    abilities: cls.abilities.map((ability) => ({
      ...ability,
      rank: abilityRanks.get(ability.id) ?? 1,
    })),
  }));

  const collections: RpgCollectionDto[] = RPG_COLLECTIONS.map((col) => {
    const current = collectionMap.get(col.id) ?? 0;
    const { tier, goal } = computeCollectionProgress(current, col.goals);
    return {
      id: col.id,
      name: col.name,
      category: col.category,
      current,
      goal,
      tier,
      rewardText: col.rewardText,
    };
  });

  const dungeons: RpgDungeonDto[] = RPG_DUNGEONS.map((dungeon) => ({
    id: dungeon.id,
    name: dungeon.name,
    bossName: dungeon.bossName,
    difficulty: dungeon.difficulty,
    partySize: dungeon.partySize,
    recommendedLevel: dungeon.recommendedLevel,
    rewardGalbeni: dungeon.rewardGalbeni,
    rewardXp: dungeon.rewardXp,
    mechanics: [...dungeon.mechanics],
    activeRun: activeDungeons.has(dungeon.id),
  }));

  return {
    rpgClass: activeClass.id,
    skillPoints: user.skillPoints,
    stats,
    equipment: user.equipment,
    classes,
    skillTree: activeClass.skillTree,
    collections,
    dungeons,
  };
}

function getColumnSet(db: DatabaseSync, tableName: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function addColumnIfMissing(
  db: DatabaseSync,
  tableName: string,
  colSet: Set<string>,
  columnName: string,
  definition: string,
): void {
  if (!colSet.has(columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
    colSet.add(columnName);
  }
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
      level INTEGER NOT NULL DEFAULT 1,
      description TEXT NOT NULL DEFAULT '',
      xp INTEGER NOT NULL DEFAULT 0,
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'mod', 'admin', 'owner')),
      coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
      bank_coins INTEGER NOT NULL DEFAULT 0 CHECK (bank_coins >= 0),
      reserved_coins INTEGER NOT NULL DEFAULT 0 CHECK (reserved_coins >= 0),
      level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      playtime_hours INTEGER NOT NULL DEFAULT 0,
      daily_claimed_at TEXT,
      online INTEGER NOT NULL DEFAULT 0,
      clan_id INTEGER REFERENCES clans(id) ON DELETE SET NULL,
      rpg_class TEXT NOT NULL DEFAULT 'warden' CHECK (rpg_class IN ('warden', 'berserker', 'mage', 'ranger', 'alchemist')),
      skill_points INTEGER NOT NULL DEFAULT 0 CHECK (skill_points >= 0),
      token_version INTEGER NOT NULL DEFAULT 1,
      minecraft_uuid TEXT,
      minecraft_name TEXT,
      stats_json TEXT,
      equipment_json TEXT,
      professions_json TEXT,
      last_sync_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_abilities (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      ability_id TEXT NOT NULL,
      rank INTEGER NOT NULL DEFAULT 1 CHECK (rank >= 1 AND rank <= 5),
      PRIMARY KEY (user_id, ability_id)
    );

    CREATE TABLE IF NOT EXISTS user_collections (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      collection_id TEXT NOT NULL,
      current INTEGER NOT NULL DEFAULT 0 CHECK (current >= 0),
      PRIMARY KEY (user_id, collection_id)
    );

    CREATE TABLE IF NOT EXISTS user_dungeons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      dungeon_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
      loot_item TEXT NOT NULL,
      reward_coins INTEGER NOT NULL,
      reward_xp INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS market_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('gear', 'resources', 'relics')),
      rarity TEXT NOT NULL,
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
      channel TEXT NOT NULL DEFAULT 'global',
      source TEXT NOT NULL DEFAULT 'web',
      guild_id INTEGER,
      recipient_user_id INTEGER,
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

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS minecraft_link_codes (
      code TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integration_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      online INTEGER,
      version TEXT,
      players_online INTEGER,
      max_players INTEGER,
      tps REAL,
      mspt REAL,
      cpu_usage REAL,
      ram_used_mb INTEGER,
      ram_max_mb INTEGER,
      disk_usage_pct REAL,
      temperature_c REAL,
      loaded_chunks INTEGER,
      entity_count INTEGER,
      uptime_sec INTEGER,
      backup_status TEXT,
      capabilities_json TEXT NOT NULL DEFAULT '{}',
      season_json TEXT,
      last_heartbeat_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS integration_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalog_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      catalog_version TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      user_id INTEGER,
      route TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS player_graves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      external_id TEXT,
      world TEXT NOT NULL,
      x INTEGER NOT NULL,
      y INTEGER NOT NULL,
      z INTEGER NOT NULL,
      item_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      recovered_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      external_id TEXT,
      item_name TEXT NOT NULL,
      mc_item TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bank_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auctions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      seller_name TEXT NOT NULL,
      item_name TEXT NOT NULL,
      rarity TEXT NOT NULL,
      current_bid INTEGER NOT NULL,
      buyout_price INTEGER,
      highest_bidder TEXT,
      ends_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      initiator_name TEXT NOT NULL,
      partner_name TEXT NOT NULL,
      summary_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guild_members (
      guild_id INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member',
      joined_at TEXT NOT NULL,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS guild_invites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id INTEGER NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      invited_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invited_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS territories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      guild_id INTEGER REFERENCES clans(id) ON DELETE SET NULL,
      guild_name TEXT,
      world TEXT NOT NULL DEFAULT 'overworld',
      chunk_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'neutral',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS world_events (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled',
      starts_at TEXT,
      ends_at TEXT,
      payload_json TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pvp_ratings (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL DEFAULT 1000,
      wins INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      streak INTEGER NOT NULL DEFAULT 0,
      mode TEXT NOT NULL DEFAULT '1v1',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pvp_matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      ranked INTEGER NOT NULL DEFAULT 0,
      winner_name TEXT NOT NULL,
      loser_name TEXT NOT NULL,
      rating_delta INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reporter_name TEXT NOT NULL,
      target_name TEXT NOT NULL,
      category TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      resolution_note TEXT,
      resolved_by TEXT,
      resolved_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain TEXT NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      payload_json TEXT NOT NULL,
      validation_errors_json TEXT,
      created_by TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain TEXT NOT NULL,
      draft_id INTEGER REFERENCES content_drafts(id) ON DELETE SET NULL,
      version_number INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      published_by TEXT NOT NULL,
      published_at TEXT NOT NULL
    );
  `);

  // Additive migrations for existing databases
  const userCols = getColumnSet(db, 'users');
  addColumnIfMissing(
    db,
    'users',
    userCols,
    'rpg_class',
    "TEXT NOT NULL DEFAULT 'warden' CHECK (rpg_class IN ('warden', 'berserker', 'mage', 'ranger', 'alchemist'))",
  );
  addColumnIfMissing(db, 'users', userCols, 'skill_points', 'INTEGER NOT NULL DEFAULT 0 CHECK (skill_points >= 0)');
  addColumnIfMissing(db, 'users', userCols, 'bank_coins', 'INTEGER NOT NULL DEFAULT 0 CHECK (bank_coins >= 0)');
  addColumnIfMissing(db, 'users', userCols, 'reserved_coins', 'INTEGER NOT NULL DEFAULT 0 CHECK (reserved_coins >= 0)');
  addColumnIfMissing(db, 'users', userCols, 'token_version', 'INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing(db, 'users', userCols, 'minecraft_uuid', 'TEXT');
  addColumnIfMissing(db, 'users', userCols, 'minecraft_name', 'TEXT');
  addColumnIfMissing(db, 'users', userCols, 'stats_json', 'TEXT');
  addColumnIfMissing(db, 'users', userCols, 'equipment_json', 'TEXT');
  addColumnIfMissing(db, 'users', userCols, 'professions_json', 'TEXT');
  addColumnIfMissing(db, 'users', userCols, 'last_sync_at', 'TEXT');

  const chatCols = getColumnSet(db, 'chat_messages');
  addColumnIfMissing(db, 'chat_messages', chatCols, 'channel', "TEXT NOT NULL DEFAULT 'global'");
  addColumnIfMissing(db, 'chat_messages', chatCols, 'source', "TEXT NOT NULL DEFAULT 'web'");
  addColumnIfMissing(db, 'chat_messages', chatCols, 'guild_id', 'INTEGER');
  addColumnIfMissing(db, 'chat_messages', chatCols, 'recipient_user_id', 'INTEGER');

  const clanCols = getColumnSet(db, 'clans');
  addColumnIfMissing(db, 'clans', clanCols, 'description', "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, 'clans', clanCols, 'xp', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'clans', clanCols, 'created_at', 'TEXT');

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_vault_user_claimed ON vault_items(user_id, claimed);
    CREATE INDEX IF NOT EXISTS idx_chat_id ON chat_messages(id DESC);
    CREATE INDEX IF NOT EXISTS idx_chat_channel ON chat_messages(channel, id DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_id ON activity(id DESC);
    CREATE INDEX IF NOT EXISTS idx_user_dungeons_user_status ON user_dungeons(user_id, dungeon_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_minecraft_uuid ON users(minecraft_uuid) WHERE minecraft_uuid IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_graves_user_id ON player_graves(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_deliveries_user_id ON deliveries(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_id ON audit_logs(id DESC);
    CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, id DESC);
    CREATE INDEX IF NOT EXISTS idx_content_drafts_domain ON content_drafts(domain, id DESC);
    CREATE INDEX IF NOT EXISTS idx_content_versions_domain ON content_versions(domain, version_number DESC);
  `);
}

export function bootstrapOwnerIfConfigured(
  db: DatabaseSync,
  config?: BootstrapOwnerConfig,
): boolean {
  const username = (config?.username ?? process.env.BOOTSTRAP_OWNER_USERNAME ?? '').trim();
  const password = config?.password ?? process.env.BOOTSTRAP_OWNER_PASSWORD ?? '';

  if (!username || !password) {
    return false;
  }

  if (!SAFE_USERNAME_RE.test(username)) {
    console.warn('[db] BOOTSTRAP_OWNER_USERNAME invalid; ignorat.');
    return false;
  }

  if (password.length < 12) {
    console.warn('[db] BOOTSTRAP_OWNER_PASSWORD trebuie să aibă cel puțin 12 caractere; ignorat.');
    return false;
  }

  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id, username, role FROM users WHERE username = ? COLLATE NOCASE')
    .get(username) as { id: number; username: string; role: UserRole } | undefined;

  if (existing) {
    if (existing.role !== 'owner') {
      db.prepare("UPDATE users SET role = 'owner' WHERE id = ?").run(existing.id);
      writeAuditLog(db, {
        actorUserId: null,
        actorName: 'system',
        actorRole: 'system',
        action: 'owner_bootstrap_promote',
        targetType: 'user',
        targetId: String(existing.id),
        details: { username: existing.username },
      });
    }
    return true;
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare(
      `INSERT INTO users (username, password_hash, role, coins, bank_coins, reserved_coins, level, xp, playtime_hours, online, rpg_class, skill_points, token_version, created_at)
       VALUES (?, ?, 'owner', 0, 0, 0, 1, 0, 0, 0, 'warden', 0, 1, ?)`,
    )
    .run(username, passwordHash, now);

  writeAuditLog(db, {
    actorUserId: null,
    actorName: 'system',
    actorRole: 'system',
    action: 'owner_bootstrap_create',
    targetType: 'user',
    targetId: String(result.lastInsertRowid),
    details: { username },
  });

  return true;
}

export function createDb(dbPath = './data/icelegends.sqlite'): DatabaseSync {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  initSchema(db);
  return db;
}
