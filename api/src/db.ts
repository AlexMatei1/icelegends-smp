import { randomInt } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

export type UserRole = 'player' | 'mod' | 'admin' | 'owner';
export type MarketCategory = 'gear' | 'resources' | 'relics';
export type MarketRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type RpgClassId = 'warden' | 'berserker' | 'mage' | 'ranger' | 'alchemist';
export type RpgAbilityType = 'active' | 'passive';

export const RPG_CLASS_IDS = ['warden', 'berserker', 'mage', 'ranger', 'alchemist'] as const;
export const MAX_ABILITY_RANK = 5;
export const XP_PER_LEVEL = 500;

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
  rpgClass: RpgClassId;
  skillPoints: number;
}

export interface RpgStatsDto {
  hp: number;
  defense: number;
  strength: number;
  critChance: number;
  mana: number;
  speed: number;
}

export interface RpgAbilityDef {
  id: string;
  name: string;
  type: RpgAbilityType;
  manaCost: number;
  cooldownSec: number;
  description: string;
  maxRank: number;
}

export interface RpgAbilityDto extends RpgAbilityDef {
  rank: number;
}

export interface RpgClassDef {
  id: RpgClassId;
  name: string;
  role: string;
  description: string;
  baseStats: RpgStatsDto;
  abilities: RpgAbilityDef[];
}

export interface RpgClassDto extends Omit<RpgClassDef, 'abilities'> {
  abilities: RpgAbilityDto[];
}

export interface RpgCollectionDef {
  id: string;
  name: string;
  category: string;
  goals: number[];
  rewardText: string;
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

export interface RpgLootEntry {
  name: string;
  rarity: MarketRarity;
  mcItem: string;
}

export interface RpgDungeonDef {
  id: string;
  name: string;
  bossName: string;
  recommendedLevel: number;
  rewardCoins: number;
  rewardXp: number;
  lootPool: RpgLootEntry[];
}

export interface RpgDungeonDto {
  id: string;
  name: string;
  bossName: string;
  recommendedLevel: number;
  rewardCoins: number;
  rewardXp: number;
  activeRun: boolean;
}

export interface RpgProfileDto {
  rpgClass: RpgClassId;
  skillPoints: number;
  stats: RpgStatsDto;
  classes: RpgClassDto[];
  collections: RpgCollectionDto[];
  dungeons: RpgDungeonDto[];
}

export const RPG_CLASSES: readonly RpgClassDef[] = [
  {
    id: 'warden',
    name: 'Glacial Warden',
    role: 'Tank / Frost Shield',
    description:
      'Gardian neclintit al ghețurilor veșnice. Excelent la absorbirea daunelor, controlul mulțimilor și protejarea aliaților cu scuturi criogenice.',
    baseStats: { hp: 180, defense: 90, strength: 45, critChance: 10, mana: 80, speed: 95 },
    abilities: [
      {
        id: 'frost-bulwark',
        name: 'Frost Bulwark',
        type: 'active',
        manaCost: 20,
        cooldownSec: 12,
        description: 'Ridică un scut de gheață care absoarbe daunele primite timp de 6 secunde.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'permafrost-slam',
        name: 'Permafrost Slam',
        type: 'active',
        manaCost: 30,
        cooldownSec: 16,
        description: 'Lovește solul și îngheață inamicii din jur, încetinindu-i cu daune de zonă.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'glacial-taunt',
        name: 'Glacial Taunt',
        type: 'active',
        manaCost: 25,
        cooldownSec: 18,
        description: 'Atrage atenția monștrilor și șefilor de temniță într-o rază de 10 blocuri.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'cryo-aegis',
        name: 'Cryo Aegis',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        description: 'Regenerează pasiv scutul criogenic și crește rezistența la lovituri critice.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
  },
  {
    id: 'berserker',
    name: 'Ember Berserker',
    role: 'Melee DPS',
    description:
      'Războinic al jarului vulcanic specializat în daune fizice devastatoare, atacuri rapide și execuții critice la distanță mică.',
    baseStats: { hp: 135, defense: 45, strength: 95, critChance: 28, mana: 60, speed: 112 },
    abilities: [
      {
        id: 'molten-cleave',
        name: 'Molten Cleave',
        type: 'active',
        manaCost: 15,
        cooldownSec: 8,
        description: 'Lovitură circulară aprinsă care arde și rănește toți inamicii din față.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'bloodlust-surge',
        name: 'Bloodlust Surge',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        description: 'Crește forța și șansa de lovitură critică atunci când viața scade sub 50%.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'ash-leap',
        name: 'Ash Leap',
        type: 'active',
        manaCost: 20,
        cooldownSec: 10,
        description: 'Salt exploziv spre țintă care lasă în urmă o undă de cenușă incandescentă.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'inferno-execution',
        name: 'Inferno Execution',
        type: 'active',
        manaCost: 35,
        cooldownSec: 22,
        description: 'Lovitură finală cu daune critice masive împotriva inamicilor slăbiți.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
  },
  {
    id: 'mage',
    name: 'Frostweaver Mage',
    role: 'Arcane / Mana DPS',
    description:
      'Arhimag al furtunii arctice cu rezervă uriașă de mană, capabil să spulbere valuri întregi de inamici prin vrăji elementale.',
    baseStats: { hp: 100, defense: 30, strength: 35, critChance: 18, mana: 200, speed: 102 },
    abilities: [
      {
        id: 'ice-lance',
        name: 'Ice Lance',
        type: 'active',
        manaCost: 18,
        cooldownSec: 4,
        description: 'Lansează o suliță de gheață ascuțită care străpunge armura adversarului.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'blizzard-nova',
        name: 'Blizzard Nova',
        type: 'active',
        manaCost: 45,
        cooldownSec: 16,
        description: 'Declanșează un viscol localizat ce îngheață și sfâșie inamicii din zonă.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'blink-step',
        name: 'Blink Step',
        type: 'active',
        manaCost: 25,
        cooldownSec: 9,
        description: 'Teleportare scurtă printr-un vârtej arcanic pentru eschivă instantanee.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'arcane-tempest',
        name: 'Arcane Tempest',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        description: 'Amplifică regenerarea de mană și puterea vrăjilor după fiecare lovitură.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
  },
  {
    id: 'ranger',
    name: 'Shadow Ranger',
    role: 'Bow / Speed DPS',
    description:
      'Vânător agil al pădurilor boreale, maestru al arcului, al vitezei de mișcare și al ambuscadelor critice de la distanță.',
    baseStats: { hp: 112, defense: 38, strength: 72, critChance: 34, mana: 90, speed: 138 },
    abilities: [
      {
        id: 'piercing-volley',
        name: 'Piercing Volley',
        type: 'active',
        manaCost: 20,
        cooldownSec: 7,
        description: 'Trage o salvă rapidă de săgeți care trec prin mai multe ținte aliniate.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'frost-trap',
        name: 'Frost Trap',
        type: 'active',
        manaCost: 22,
        cooldownSec: 14,
        description: 'Plasează o capcană de brumă care imobilizează inamicii la contact.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'wind-dash',
        name: 'Wind Dash',
        type: 'active',
        manaCost: 15,
        cooldownSec: 6,
        description: 'Sprint rapid lateral care crește temporar viteza și șansa de eschivă.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'phantom-arrow',
        name: 'Phantom Arrow',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        description: 'Fiecare a patra săgeată devine spectrală, ignorând o parte din apărare.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
  },
  {
    id: 'alchemist',
    name: 'Nordic Alchemist',
    role: 'Support / Economy',
    description:
      'Creator de poțiuni runice și elixire rare. Echilibrat în luptă, aduce vindecare echipei și bonusuri de noroc și drop-uri.',
    baseStats: { hp: 128, defense: 58, strength: 52, critChance: 16, mana: 140, speed: 108 },
    abilities: [
      {
        id: 'healing-elixir',
        name: 'Healing Elixir',
        type: 'active',
        manaCost: 28,
        cooldownSec: 12,
        description: 'Aruncă o fiolă vindecătoare ce reface viața utilizatorului și a aliaților.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'midas-brew',
        name: 'Midas Brew',
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        description: 'Oferă bonus pasiv de noroc pentru monede și pradă rară din temnițe.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'frost-vial',
        name: 'Frost Vial',
        type: 'active',
        manaCost: 20,
        cooldownSec: 9,
        description: 'Fiola criogenică reduce armura țintei și aplică efectul de îngheț.',
        maxRank: MAX_ABILITY_RANK,
      },
      {
        id: 'philosophers-aura',
        name: "Philosopher's Aura",
        type: 'passive',
        manaCost: 0,
        cooldownSec: 0,
        description: 'Emană o aură alchimică ce crește regenerarea și eficiența poțiunilor.',
        maxRank: MAX_ABILITY_RANK,
      },
    ],
  },
];

export const RPG_COLLECTIONS: readonly RpgCollectionDef[] = [
  {
    id: 'combat-dungeons',
    name: 'Explorator de Temnițe',
    category: 'Combat',
    goals: [5, 15, 30, 50, 100],
    rewardText: '+1 Punct Abilitate & Cufăr Rar',
  },
  {
    id: 'combat-bosses',
    name: 'Vânător de Șefi',
    category: 'Combat',
    goals: [3, 10, 25, 50, 100],
    rewardText: '+5% Crit & Relicvă Glacială',
  },
  {
    id: 'mining-frost-ores',
    name: 'Minereuri Glaciale',
    category: 'Mining',
    goals: [25, 75, 150, 300, 600],
    rewardText: '+10 Defense & Târnăcop Runic',
  },
  {
    id: 'alchemy-nordic-brews',
    name: 'Elixire Nordice',
    category: 'Alchemy',
    goals: [10, 25, 60, 120, 250],
    rewardText: '+15 Mana & Bonus Noroc',
  },
  {
    id: 'economy-ice-market',
    name: 'Negustor al Nordului',
    category: 'Economy',
    goals: [5, 15, 40, 80, 150],
    rewardText: '+500 Monede Bonus',
  },
  {
    id: 'exploration-peaks',
    name: 'Vârfurile Înghețate',
    category: 'Exploration',
    goals: [5, 12, 25, 50, 100],
    rewardText: '+5 Speed & Titlu Arctic',
  },
];

export const RPG_DUNGEONS: readonly RpgDungeonDef[] = [
  {
    id: 'frost-cavern',
    name: 'Caverna Înghețată',
    bossName: 'Yetiul de Cristal',
    recommendedLevel: 1,
    rewardCoins: 350,
    rewardXp: 180,
    lootPool: [
      { name: 'Cască din Gheață Runică', rarity: 'rare', mcItem: 'diamond_helmet' },
      { name: 'Colț de Yeti Înghețat', rarity: 'rare', mcItem: 'prismarine_shard' },
      { name: 'Mantia Viforului', rarity: 'epic', mcItem: 'elytra' },
    ],
  },
  {
    id: 'obsidian-crypt',
    name: 'Cripta de Obsidian',
    bossName: 'Cavalerul de Cenușă',
    recommendedLevel: 5,
    rewardCoins: 750,
    rewardXp: 340,
    lootPool: [
      { name: 'Sabia Jarului Negru', rarity: 'rare', mcItem: 'diamond_sword' },
      { name: 'Platoșă de Obsidian Runic', rarity: 'epic', mcItem: 'netherite_chestplate' },
      { name: 'Nucleu Vulcanic', rarity: 'legendary', mcItem: 'nether_star' },
    ],
  },
  {
    id: 'glacial-citadel',
    name: 'Citadela Glacială',
    bossName: 'Arhontele Boreal',
    recommendedLevel: 10,
    rewardCoins: 1400,
    rewardXp: 580,
    lootPool: [
      { name: 'Tridentul Furtunii Arctice', rarity: 'epic', mcItem: 'trident' },
      { name: 'Coroana Arhontelui', rarity: 'legendary', mcItem: 'netherite_helmet' },
      { name: 'Inima Ghețarului', rarity: 'legendary', mcItem: 'heart_of_the_sea' },
    ],
  },
  {
    id: 'ember-throne',
    name: 'Tronul de Jar',
    bossName: 'Dragonul de Bazalt',
    recommendedLevel: 15,
    rewardCoins: 2500,
    rewardXp: 950,
    lootPool: [
      { name: 'Secera Infernală', rarity: 'legendary', mcItem: 'netherite_sword' },
      { name: 'Totemul Phoenixului', rarity: 'legendary', mcItem: 'totem_of_undying' },
      { name: 'Sufletul Dragonului', rarity: 'legendary', mcItem: 'dragon_breath' },
    ],
  },
];

const RPG_CLASS_MAP = new Map<RpgClassId, RpgClassDef>(RPG_CLASSES.map((cls) => [cls.id, cls]));
const RPG_ABILITY_MAP = new Map<string, { classDef: RpgClassDef; ability: RpgAbilityDef }>();
for (const cls of RPG_CLASSES) {
  for (const ability of cls.abilities) {
    RPG_ABILITY_MAP.set(ability.id, { classDef: cls, ability });
  }
}
const RPG_DUNGEON_MAP = new Map<string, RpgDungeonDef>(
  RPG_DUNGEONS.map((dungeon) => [dungeon.id, dungeon]),
);

export function getRpgClassById(classId: RpgClassId): RpgClassDef {
  return RPG_CLASS_MAP.get(classId) ?? RPG_CLASSES[0]!;
}

export function getRpgAbilityById(
  abilityId: string,
): { classDef: RpgClassDef; ability: RpgAbilityDef } | null {
  return RPG_ABILITY_MAP.get(abilityId) ?? null;
}

export function getRpgDungeonById(dungeonId: string): RpgDungeonDef | null {
  return RPG_DUNGEON_MAP.get(dungeonId) ?? null;
}

export function pickDungeonLoot(dungeon: RpgDungeonDef): RpgLootEntry {
  const index = randomInt(0, dungeon.lootPool.length);
  return dungeon.lootPool[index] ?? dungeon.lootPool[0]!;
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
    id: cls.id,
    name: cls.name,
    role: cls.role,
    description: cls.description,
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
    recommendedLevel: dungeon.recommendedLevel,
    rewardCoins: dungeon.rewardCoins,
    rewardXp: dungeon.rewardXp,
    activeRun: activeDungeons.has(dungeon.id),
  }));

  return {
    rpgClass: activeClass.id,
    skillPoints: user.skillPoints,
    stats,
    classes,
    collections,
    dungeons,
  };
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
  rpg_class: RpgClassId;
  skill_points: number;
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
    rpgClass: RPG_CLASS_MAP.has(row.rpg_class) ? row.rpg_class : 'warden',
    skillPoints: row.skill_points,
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
        u.rpg_class,
        u.skill_points,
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
      rpg_class TEXT NOT NULL DEFAULT 'warden' CHECK (rpg_class IN ('warden', 'berserker', 'mage', 'ranger', 'alchemist')),
      skill_points INTEGER NOT NULL DEFAULT 3 CHECK (skill_points >= 0),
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
    CREATE INDEX IF NOT EXISTS idx_user_dungeons_user_status ON user_dungeons(user_id, dungeon_id, status);
  `);

  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const colNames = new Set(userCols.map((col) => col.name));
  if (!colNames.has('rpg_class')) {
    db.exec(
      "ALTER TABLE users ADD COLUMN rpg_class TEXT NOT NULL DEFAULT 'warden' CHECK (rpg_class IN ('warden', 'berserker', 'mage', 'ranger', 'alchemist'))",
    );
  }
  if (!colNames.has('skill_points')) {
    db.exec(
      'ALTER TABLE users ADD COLUMN skill_points INTEGER NOT NULL DEFAULT 3 CHECK (skill_points >= 0)',
    );
  }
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
        `INSERT INTO users (username, password_hash, role, coins, level, xp, playtime_hours, daily_claimed_at, online, clan_id, rpg_class, skill_points, created_at)
         VALUES (?, ?, 'owner', 25000, 14, 420, 86, NULL, 1, ?, 'warden', 5, ?)`,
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
