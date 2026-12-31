export type UserRole = 'player' | 'mod' | 'admin' | 'owner';
export type RpgClassId = 'warden' | 'berserker' | 'mage' | 'ranger' | 'alchemist';
export type RpgAbilityType = 'active' | 'passive' | 'ultimate';
export type RarityId =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic'
  | 'glacial_relic';
export type IntegrationStatus =
  | 'unconfigured'
  | 'disconnected'
  | 'syncing'
  | 'stale'
  | 'connected';
export type ChatChannel = 'global' | 'guild' | 'private';
export type ChatSource = 'web' | 'minecraft';
export type ProfessionId =
  | 'miner'
  | 'fierar'
  | 'herbalist'
  | 'alchimist'
  | 'tamplar'
  | 'bucatar';
export type QuestCategory = 'main' | 'daily' | 'weekly' | 'profession' | 'guild' | 'seasonal';
export type ContentDomain =
  | 'items'
  | 'classes'
  | 'professions'
  | 'quests'
  | 'dungeons'
  | 'bosses'
  | 'shops'
  | 'events'
  | 'seasons'
  | 'cosmetics';

export interface IntegrationCapabilities {
  economy: boolean;
  rpg: boolean;
  professions: boolean;
  quests: boolean;
  dungeons: boolean;
  guilds: boolean;
  chatBridge: boolean;
  graves: boolean;
  pvp: boolean;
  deliveries: boolean;
  contentPublish: boolean;
  rcon: boolean;
  telemetry: boolean;
  syncing: boolean;
}

export interface IntegrationSummary {
  status: IntegrationStatus;
  statusLabel: string;
  configured?: boolean;
  lastHeartbeatAt?: string | null;
  capabilities?: IntegrationCapabilities;
}

export interface RarityDef {
  id: RarityId;
  label: string;
  order: number;
  color: string;
}

export interface BootstrapResponse {
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
    configured: boolean;
    lastHeartbeatAt: string | null;
  };
  capabilities: IntegrationCapabilities;
  featureFlags: {
    currency: string;
    guildBankEnabled: boolean;
    pvpGamblingEnabled: boolean;
    cosmeticsDecorativeOnly: boolean;
    rawConsoleAllowed: boolean;
  };
  rarities: RarityDef[];
}

export interface User {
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

export interface MinecraftLinkStartResponse {
  ok: boolean;
  code: string;
  expiresAt: string;
  command: string;
  instructions: string;
}

export interface RpgStats {
  hp: number;
  defense: number;
  strength: number;
  critChance: number;
  mana: number;
  speed: number;
}

export interface RpgAbility {
  id: string;
  name: string;
  type: RpgAbilityType;
  manaCost: number;
  cooldownSec: number;
  unlockLevel: number;
  description: string;
  maxRank: number;
  rank: number;
}

export interface RpgSpecializationDef {
  id: string;
  name: string;
  focus: string;
  description: string;
}

export interface SkillTreeNodeDef {
  id: string;
  name: string;
  x: number;
  y: number;
  parentIds: string[];
  branch: string;
  tier: number;
  maxRank: number;
  cooldownSec: number;
  manaCost: number;
  unlockLevel: number;
  description: string;
}

export interface RpgClassDef {
  id: RpgClassId;
  name: string;
  role: string;
  description: string;
  baseStats: RpgStats;
  specializations: [RpgSpecializationDef, RpgSpecializationDef];
  abilities: RpgAbility[];
  skillTree: SkillTreeNodeDef[];
}

export interface RpgCollection {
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
  rarity: RarityId;
  mcItem: string;
}

export interface RpgDungeon {
  id: string;
  name: string;
  bossName: string;
  difficulty: 'normal' | 'eroic' | 'mitic';
  partySize: string;
  recommendedLevel: number;
  rewardGalbeni: number;
  rewardXp: number;
  mechanics: string[];
  lootPool?: RpgLootEntry[];
  activeRun?: boolean;
}

export interface RpgProfile {
  rpgClass: RpgClassId | null;
  skillPoints: number;
  stats: RpgStats | null;
  equipment: Record<string, unknown> | null;
  classes: RpgClassDef[];
  skillTree: SkillTreeNodeDef[];
  collections: RpgCollection[];
  dungeons: RpgDungeon[];
  integration?: {
    status: IntegrationStatus;
    statusLabel: string;
    rpgEnabled: boolean;
    dungeonsEnabled?: boolean;
  };
}

export interface RpgClassResponse {
  ok: boolean;
  user: User;
  rpgClass: RpgClassId;
}

export interface RpgUpgradeAbilityResponse {
  ok: boolean;
  abilityId: string;
  newRank: number;
  skillPoints: number;
  user: User;
}

export interface RpgEnterDungeonResponse {
  ok: boolean;
  queued: boolean;
  dungeonId: string;
  message: string;
}

export interface ProfessionRecipeDef {
  id: string;
  name: string;
  requiredLevel: number;
  materials: Array<{ item: string; quantity: number }>;
  output: { item: string; rarity: RarityId; quantity: number };
}

export interface ProfessionDef {
  id: ProfessionId;
  name: string;
  role: string;
  description: string;
  bonuses: string[];
  materials: string[];
  exclusiveProducts: string[];
  recipes: ProfessionRecipeDef[];
}

export interface ActiveProfessionEntry {
  id: ProfessionId;
  level: number;
  xp: number;
  nextLevelXp?: number;
  unlockedRecipeIds?: string[];
}

export interface ArchivedProfessionEntry {
  id: ProfessionId;
  level: number;
  xp?: number;
  archivedAt?: string;
}

export interface ProfessionsResponse {
  maxActive: number;
  professions: ProfessionDef[];
  activeProfessions: ActiveProfessionEntry[];
  archivedProfessions: ArchivedProfessionEntry[];
  switchCooldownEndsAt: string | null;
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
    professionsEnabled: boolean;
  };
}

export interface QuestDef {
  id: string;
  title: string;
  category: QuestCategory;
  categoryLabel: string;
  description: string;
  objective: string;
  recommendedLevel: number;
  rewardSummary: string;
  progress?: number;
  goal?: number;
  completed?: boolean;
}

export interface QuestsResponse {
  categories: Array<{ id: QuestCategory; label: string }>;
  quests: QuestDef[];
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
    questsEnabled: boolean;
  };
}

export interface DungeonsResponse {
  dungeons: RpgDungeon[];
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
    dungeonsEnabled: boolean;
  };
}

export interface BossBestiaryEntry {
  id: string;
  name: string;
  title: string;
  location: string;
  recommendedLevel: number;
  rarity: RarityId;
  lore: string;
  weaknesses: string[];
  phases: string[];
  drops: Array<{ name: string; rarity: RarityId }>;
  discovered?: boolean;
  killCount?: number;
  firstKillAt?: string | null;
  hp?: number | null;
}

export interface BestiaryResponse {
  bosses: BossBestiaryEntry[];
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
  };
}

export interface AchievementEntry {
  id: string;
  title: string;
  category: string;
  description: string;
  rarity: RarityId;
  points: number;
  unlocked: boolean;
  progress?: number;
  goal?: number;
  unlockedAt?: string | null;
}

export interface AchievementsResponse {
  achievements: AchievementEntry[];
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
  };
}

export interface CosmeticEntry {
  id: string;
  name: string;
  slot: 'titlu' | 'particule' | 'mantie' | 'rama_profil' | 'efect_eliminare';
  slotLabel: string;
  rarity: RarityId;
  decorativeOnly: true;
  p2w: false;
  obtainMethod: string;
  description: string;
  unlocked?: boolean;
  equipped?: boolean;
}

export interface CosmeticsResponse {
  decorativeOnly: true;
  p2w: false;
  cosmetics: CosmeticEntry[];
  integrationStatus: IntegrationStatus;
}

export interface ActivityEntry {
  id: string | number;
  text: string;
  createdAt: string | number;
}

export interface WorldEventEntry {
  id: string;
  name: string;
  type: string;
  description: string;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  updatedAt?: string;
}

export interface WorldEventTemplate {
  id: string;
  name: string;
  type: string;
  description: string;
  cadence: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  minecraftName: string | null;
  level: number;
  xp: number;
  playtimeHours: number;
  rpgClass: RpgClassId | string;
}

export interface SeasonInfo {
  id?: string;
  name?: string;
  number?: number;
  theme?: string;
  progressPct?: number;
  startsAt?: string;
  endsAt?: string;
  daysRemaining?: number;
  [key: string]: unknown;
}

export interface ServerInfo {
  name: string;
  ip: string;
  online: boolean | null;
  version: string | null;
  playersOnline: number | null;
  maxPlayers: number | null;
  tps: number | null;
  mspt: number | null;
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
    configured: boolean;
    lastHeartbeatAt: string | null;
    capabilities: IntegrationCapabilities;
  };
  season: SeasonInfo | null;
  activeEvents: WorldEventEntry[];
  recentActivity: ActivityEntry[];
  leaderboard: LeaderboardEntry[];
}

export interface MarketItem {
  id: string;
  name: string;
  category: string;
  rarity: RarityId | string;
  price: number;
  seller: string;
  isPlayerListing: boolean;
}

export interface VaultItem {
  id: number;
  itemName: string;
  rarity: string;
  quantity: number;
  createdAt: string;
}

export interface DeliveryItem {
  id: number;
  externalId: string | null;
  itemName: string;
  mcItem: string;
  quantity: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface BankTransaction {
  id: number;
  type: string;
  amount: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
}

export interface BankSummary {
  wallet: number;
  bankCoins: number;
  reservedCoins: number;
  transactions: BankTransaction[];
}

export interface BankResponse extends BankSummary {
  currency: string;
}

export interface AuctionEntry {
  id: number;
  sellerName: string;
  itemName: string;
  rarity: string;
  currentBid: number;
  buyoutPrice: number | null;
  highestBidder: string | null;
  endsAt: string;
  status: string;
}

export interface AuctionsResponse {
  currency: string;
  auctions: AuctionEntry[];
  integrationStatus: IntegrationStatus;
}

export interface TradeEntry {
  id: number;
  initiatorName: string;
  partnerName: string;
  summary: unknown;
  status: string;
  createdAt: string;
}

export interface EconomyOverviewResponse {
  currency: string;
  shops: MarketItem[];
  marketplace: MarketItem[];
  auctions: AuctionEntry[];
  bank: BankSummary | null;
  vault: VaultItem[];
  deliveries: DeliveryItem[];
  trades: TradeEntry[];
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
    economyEnabled: boolean;
    deliveriesEnabled: boolean;
  };
}

export interface ChatMessage {
  id: string | number;
  username: string;
  role: UserRole | string;
  text: string;
  channel?: ChatChannel;
  source?: ChatSource;
  guildId?: number | null;
  recipientUserId?: number | null;
  createdAt: string | number;
}

export interface Clan {
  id: number;
  name: string;
  tag: string;
  leader: string;
  description?: string;
  members: number;
  level: number;
  xp?: number;
  bankEnabled?: false;
}

export interface GuildMember {
  userId: number;
  username: string;
  level: number;
  online: boolean;
  role: string;
  joinedAt: string;
}

export interface MyGuild extends Clan {
  membersList: GuildMember[];
}

export interface GuildInvite {
  id: number;
  guildId: number;
  guildName: string;
  guildTag: string;
  invitedBy: string;
  status: string;
  createdAt: string;
}

export interface TerritoryEntry {
  id: string;
  name: string;
  guildId: number | null;
  guildName: string | null;
  world: string;
  chunkCount: number;
  status: string;
  updatedAt?: string;
}

export interface GuildsResponse {
  bankEnabled: false;
  roles: Array<{ id: string; label: string }>;
  guilds: Clan[];
  clans: Clan[];
  myGuild: MyGuild | null;
  invites: GuildInvite[];
  objectives: QuestDef[];
  rankings: Array<{
    rank: number;
    id: number;
    name: string;
    tag: string;
    level: number;
    xp: number;
    members: number;
  }>;
  territories: TerritoryEntry[];
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
    guildsEnabled: boolean;
  };
}

export interface Bounty {
  id: number;
  target: string;
  placer: string;
  amount: number;
}

export interface CreateReportPayload {
  targetName: string;
  category: 'limbaj' | 'cheat' | 'grief' | 'spam' | 'altele';
  reason: string;
}

export interface PvpRating {
  rating: number;
  wins: number;
  losses: number;
  streak: number;
  mode: string;
  updatedAt: string | null;
}

export interface PvpLeaderboardEntry {
  rank: number;
  username: string;
  rating: number;
  wins: number;
  losses: number;
  streak: number;
  mode: string;
}

export interface PvpMatchEntry {
  id: number;
  mode: string;
  ranked: boolean;
  winnerName: string;
  loserName: string;
  ratingDelta: number;
  createdAt: string;
}

export interface PvpResponse {
  gamblingEnabled: false;
  bettingEnabled: false;
  modes: Array<{ id: string; label: string; ranked: boolean }>;
  playerRating: PvpRating | null;
  leaderboard: PvpLeaderboardEntry[];
  matches: PvpMatchEntry[];
  tournaments: Array<Record<string, unknown>>;
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
    pvpEnabled: boolean;
  };
}

export interface TerritoriesResponse {
  territories: TerritoryEntry[];
  integrationStatus: IntegrationStatus;
}

export interface GraveEntry {
  id: number;
  externalId: string | null;
  world: string;
  x: number;
  y: number;
  z: number;
  itemCount: number;
  expiresAt: string | null;
  recoveredAt: string | null;
  active: boolean;
  createdAt: string;
}

export interface GravesResponse {
  privateOnly: true;
  graves: GraveEntry[];
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
    gravesEnabled: boolean;
  };
}

export interface SeasonResponse {
  season: SeasonInfo | null;
  active: boolean;
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
  };
}

export interface WorldEventsResponse {
  events: WorldEventEntry[];
  templates: WorldEventTemplate[];
  integration: {
    status: IntegrationStatus;
    statusLabel: string;
  };
}

export interface AdminPlayer {
  id?: number;
  username: string;
  role: UserRole;
  coins: number;
  bankCoins?: number;
  reservedCoins?: number;
  level?: number;
  online: boolean;
  minecraftUuid?: string | null;
  minecraftName?: string | null;
  minecraftLinked?: boolean;
}

export interface AdminStats {
  totalUsers: number;
  totalCoins: number;
  tps: number | null;
  mspt?: number | null;
  online?: boolean | null;
  integrationStatus?: IntegrationStatus;
  rconConnected: boolean;
  players: AdminPlayer[];
}

export interface AdminIntegrationState {
  status: IntegrationStatus;
  statusLabel: string;
  configured: boolean;
  lastHeartbeatAt: string | null;
  online: boolean | null;
  version: string | null;
  playersOnline: number | null;
  maxPlayers: number | null;
  tps: number | null;
  mspt: number | null;
  cpuUsage: number | null;
  ramUsedMb: number | null;
  ramMaxMb: number | null;
  diskUsagePct: number | null;
  temperatureC: number | null;
  loadedChunks: number | null;
  entityCount: number | null;
  uptimeSec: number | null;
  backupStatus: string | null;
  capabilities: IntegrationCapabilities;
  season: SeasonInfo | null;
}

export interface AdminMonitoringResponse {
  integration: AdminIntegrationState;
  rconConfigured: boolean;
  rconConnected: boolean;
  rawConsoleAllowed: boolean;
  metrics: {
    totalUsers: number;
    linkedUsers: number;
    totalWalletCoins: number;
    totalBankCoins: number;
    openReports: number;
  };
}

export interface ModerationReport {
  id: number;
  reporterName: string;
  targetName: string;
  category: string;
  reason: string;
  status: string;
  resolutionNote: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  actorUserId: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: unknown;
  createdAt: string;
}

export interface ContentDraft {
  id: number;
  domain: ContentDomain;
  name: string;
  status: string;
  payload: Record<string, unknown>;
  validationErrors?: string[];
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ContentVersion {
  id: number;
  domain: ContentDomain;
  draftId: number | null;
  versionNumber: number;
  payload: Record<string, unknown>;
  publishedBy: string;
  publishedAt: string;
}

export interface AdminContentResponse {
  domain: ContentDomain;
  publishEnabled: boolean;
  integrationStatus: IntegrationStatus;
  latestVersion: {
    id: number;
    versionNumber: number;
    publishedBy: string;
    publishedAt: string;
  } | null;
  drafts: ContentDraft[];
}

export type WsEvent =
  | { type: 'chat'; message: ChatMessage }
  | { type: 'broadcast'; message: string };

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const TOKEN_STORAGE_KEY = 'icelegends_token';

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures in restricted browsing modes.
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  skipAuth?: boolean;
  idempotencyKey?: string;
}

const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || '').replace(/\/+$/, '');

export function getApiBaseUrl(): string {
  return API_BASE;
}

export function getWsUrl(token: string): string {
  if (API_BASE) {
    const wsBase = API_BASE.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/ws?token=${encodeURIComponent(token)}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, skipAuth = false, idempotencyKey } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  if (!skipAuth) {
    const token = getStoredToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Nu s-a putut contacta serverul. Verifică conexiunea.', 0);
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const errorMessage =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `Eroare server (${response.status})`;

    if (response.status === 401 && !skipAuth && unauthorizedHandler) {
      unauthorizedHandler();
    }

    throw new ApiError(errorMessage, response.status);
  }

  return payload as T;
}

export const api = {
  // ── Bootstrap & Server ───────────────────────────────────────────────────
  bootstrap() {
    return request<BootstrapResponse>('/api/bootstrap', { skipAuth: true });
  },

  server() {
    return request<ServerInfo>('/api/server');
  },

  // ── Auth & Account ───────────────────────────────────────────────────────
  register(username: string, password: string) {
    return request<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: { username, password },
      skipAuth: true,
    });
  },

  login(username: string, password: string) {
    return request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: { username, password },
      skipAuth: true,
    });
  },

  logout() {
    return request<{ ok: boolean; message: string }>('/api/auth/logout', {
      method: 'POST',
      body: {},
    });
  },

  logoutAll() {
    return request<{ ok: boolean; message: string }>('/api/auth/logout-all', {
      method: 'POST',
      body: {},
    });
  },

  me() {
    return request<{ user: User }>('/api/me');
  },

  startMinecraftLink() {
    return request<MinecraftLinkStartResponse>('/api/account/minecraft-link/start', {
      method: 'POST',
      body: {},
    });
  },

  unlinkMinecraft() {
    return request<{ ok: boolean; user: User | null; message: string }>(
      '/api/account/minecraft-link',
      { method: 'DELETE' },
    );
  },

  // ── RPG & Adventure ──────────────────────────────────────────────────────
  rpg() {
    return request<RpgProfile>('/api/rpg');
  },

  getRpgProfile() {
    return request<RpgProfile>('/api/rpg/profile');
  },

  selectClass(classId: RpgClassId) {
    return request<RpgClassResponse>('/api/rpg/class', {
      method: 'POST',
      body: { classId },
    });
  },

  selectRpgClass(classId: RpgClassId) {
    return request<RpgClassResponse>('/api/rpg/class', {
      method: 'POST',
      body: { classId },
    });
  },

  upgradeAbility(abilityId: string) {
    return request<RpgUpgradeAbilityResponse>('/api/rpg/abilities/upgrade', {
      method: 'POST',
      body: { abilityId },
    });
  },

  enterDungeon(dungeonId: string) {
    return request<RpgEnterDungeonResponse>('/api/rpg/dungeons/enter', {
      method: 'POST',
      body: { dungeonId },
    });
  },

  professions() {
    return request<ProfessionsResponse>('/api/professions');
  },

  quests() {
    return request<QuestsResponse>('/api/quests');
  },

  dungeons() {
    return request<DungeonsResponse>('/api/dungeons');
  },

  bestiary() {
    return request<BestiaryResponse>('/api/bestiary');
  },

  achievements() {
    return request<AchievementsResponse>('/api/achievements');
  },

  // ── Economy (Galbeni) ────────────────────────────────────────────────────
  economyOverview() {
    return request<EconomyOverviewResponse>('/api/economy/overview');
  },

  claimDaily() {
    return request<{ ok: boolean; queued?: boolean; message?: string; reward?: number; user?: User }>(
      '/api/daily',
      {
        method: 'POST',
        body: {},
      },
    );
  },

  market() {
    return request<{
      currency: string;
      items: MarketItem[];
      integrationStatus: IntegrationStatus;
      economyEnabled: boolean;
    }>('/api/market');
  },

  buyMarketItem(itemId: string | number, quantity = 1) {
    return request<{ ok: boolean; spent: number; currency: string; user: User }>('/api/market/buy', {
      method: 'POST',
      body: { itemId: String(itemId), quantity },
    });
  },

  vault() {
    return request<{ items: VaultItem[] }>('/api/vault');
  },

  claimVault() {
    return request<{ ok: boolean; claimed: number; user: User }>('/api/vault/claim', {
      method: 'POST',
      body: {},
    });
  },

  deliveries() {
    return request<{ deliveries: DeliveryItem[] }>('/api/deliveries');
  },

  bank() {
    return request<BankResponse>('/api/bank');
  },

  auctions() {
    return request<AuctionsResponse>('/api/auctions');
  },

  trades() {
    return request<{ trades: TradeEntry[] }>('/api/trades');
  },

  bounties() {
    return request<{ currency: string; bounties: Bounty[] }>('/api/bounties');
  },

  createBounty(target: string, amount: number) {
    return request<{ ok: boolean; bounty: Bounty; user: User }>('/api/bounties', {
      method: 'POST',
      body: { target, amount },
    });
  },

  // ── Social, Guilds, Chat & PvP ───────────────────────────────────────────
  guilds() {
    return request<GuildsResponse>('/api/guilds');
  },

  createGuild(name: string, tag: string, description = '') {
    return request<{ ok: boolean; guild: Clan; clan: Clan; user: User }>('/api/guilds', {
      method: 'POST',
      body: { name, tag, description },
    });
  },

  clans() {
    return request<GuildsResponse>('/api/clans');
  },

  createClan(name: string, tag: string, description = '') {
    return request<{ ok: boolean; guild: Clan; clan: Clan; user: User }>('/api/clans', {
      method: 'POST',
      body: { name, tag, description },
    });
  },

  chat(channel: ChatChannel = 'global', withUser?: string) {
    const params = new URLSearchParams({ channel });
    if (withUser) {
      params.set('with', withUser);
    }
    return request<{ channel: ChatChannel; messages: ChatMessage[] }>(
      `/api/chat?${params.toString()}`,
    );
  },

  sendChat(text: string, channel: ChatChannel = 'global', recipientUsername?: string) {
    return request<{ ok: boolean; message: ChatMessage }>('/api/chat', {
      method: 'POST',
      body: {
        text,
        channel,
        ...(recipientUsername ? { recipientUsername } : {}),
      },
    });
  },

  createReport(payload: CreateReportPayload) {
    return request<{ ok: boolean; reportId: number; message: string }>('/api/reports', {
      method: 'POST',
      body: payload,
    });
  },

  pvp() {
    return request<PvpResponse>('/api/pvp');
  },

  // ── World, Graves, Season, Events & Cosmetics ────────────────────────────
  territories() {
    return request<TerritoriesResponse>('/api/world/territories');
  },

  graves() {
    return request<GravesResponse>('/api/world/graves');
  },

  season() {
    return request<SeasonResponse>('/api/world/season');
  },

  worldEvents() {
    return request<WorldEventsResponse>('/api/world/events');
  },

  cosmetics() {
    return request<CosmeticsResponse>('/api/cosmetics');
  },

  // ── Admin & Moderation ───────────────────────────────────────────────────
  adminMonitoring() {
    return request<AdminMonitoringResponse>('/api/admin/monitoring');
  },

  adminStats() {
    return request<AdminStats>('/api/admin/stats');
  },

  adminPlayers(query?: string) {
    const qs = query ? `?q=${encodeURIComponent(query)}` : '';
    return request<{ players: AdminPlayer[] }>(`/api/admin/players${qs}`);
  },

  adminReports() {
    return request<{ reports: ModerationReport[] }>('/api/admin/reports');
  },

  resolveReport(id: number, status: 'resolved' | 'dismissed', resolutionNote = '') {
    return request<{ ok: boolean; reportId: number; status: 'resolved' | 'dismissed' }>(
      `/api/admin/reports/${id}/resolve`,
      {
        method: 'POST',
        body: { status, resolutionNote },
      },
    );
  },

  adminAuditLogs() {
    return request<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs');
  },

  adminBroadcast(message: string) {
    return request<{ ok: boolean; relayedToMc: boolean }>('/api/admin/broadcast', {
      method: 'POST',
      body: { message },
    });
  },

  adminConsole(command: string) {
    return request<{ ok: boolean; output: string }>('/api/admin/console', {
      method: 'POST',
      body: { command },
    });
  },

  adminSetRole(username: string, role: UserRole) {
    return request<{ ok: boolean; user: User | null }>('/api/admin/role', {
      method: 'POST',
      body: { username, role },
    });
  },

  // ── Admin Content Editors ────────────────────────────────────────────────
  adminContent(domain: ContentDomain) {
    return request<AdminContentResponse>(`/api/admin/content/${encodeURIComponent(domain)}`);
  },

  adminCreateDraft(
    domain: ContentDomain,
    payload: { name: string; payload: Record<string, unknown> },
  ) {
    return request<{ ok: boolean; draft: ContentDraft }>(
      `/api/admin/content/${encodeURIComponent(domain)}/drafts`,
      {
        method: 'POST',
        body: payload,
      },
    );
  },

  adminValidateDraft(domain: ContentDomain, draftId: number) {
    return request<{ ok: boolean; draftId: number; status: string; errors: string[] }>(
      `/api/admin/content/${encodeURIComponent(domain)}/drafts/${draftId}/validate`,
      {
        method: 'POST',
        body: {},
      },
    );
  },

  adminPublishDraft(domain: ContentDomain, draftId: number) {
    return request<{
      ok: boolean;
      domain: ContentDomain;
      draftId: number;
      versionNumber: number;
      publishedAt: string;
    }>(`/api/admin/content/${encodeURIComponent(domain)}/drafts/${draftId}/publish`, {
      method: 'POST',
      body: {},
    });
  },

  adminContentVersions(domain: ContentDomain) {
    return request<{ domain: ContentDomain; versions: ContentVersion[] }>(
      `/api/admin/content/${encodeURIComponent(domain)}/versions`,
    );
  },
};

export function isStaffRole(role: UserRole | string): boolean {
  return role === 'mod' || role === 'admin' || role === 'owner';
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('ro-RO').format(Math.round(value));
}

export function formatRelativeTime(input: string | number): string {
  const date = new Date(input);
  const timeMs = date.getTime();
  if (Number.isNaN(timeMs)) {
    return '';
  }

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timeMs) / 1000));
  if (diffSeconds < 45) return 'acum';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}z`;

  return date.toLocaleDateString('ro-RO', { day: '2-digit', month: 'short' });
}

export function formatClockTime(input: string | number): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
}

export interface RarityMeta {
  label: string;
  dotColor: string;
  textColor: string;
}

export function getRarityMeta(rarity: string): RarityMeta {
  const normalized = rarity.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'glacial_relic') {
    return { label: 'Relicvă Glaciară', dotColor: '#67E8F9', textColor: 'text-[#67E8F9]' };
  }
  if (normalized === 'mythic' || normalized === 'mitic') {
    return { label: 'Mitic', dotColor: '#FB7185', textColor: 'text-rose-300' };
  }
  if (normalized === 'legendary' || normalized === 'legendar') {
    return { label: 'Legendar', dotColor: '#FBBF24', textColor: 'text-amber-300' };
  }
  if (normalized === 'epic') {
    return { label: 'Epic', dotColor: '#C084FC', textColor: 'text-violet-300' };
  }
  if (normalized === 'rare' || normalized === 'rar') {
    return { label: 'Rar', dotColor: '#38BDF8', textColor: 'text-[#7DD3FC]' };
  }
  if (normalized === 'uncommon' || normalized === 'neobisnuit') {
    return { label: 'Neobișnuit', dotColor: '#4ADE80', textColor: 'text-emerald-300' };
  }
  return { label: 'Comun', dotColor: '#94A3B8', textColor: 'text-[#CBD5E1]' };
}

export interface RoleMeta {
  label: string;
  className: string;
}

export function getRoleMeta(role: UserRole | string): RoleMeta {
  switch (role) {
    case 'owner':
      return {
        label: 'Owner',
        className: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/30',
      };
    case 'admin':
      return {
        label: 'Admin',
        className: 'bg-sky-500/12 text-sky-300 border-sky-400/25',
      };
    case 'mod':
      return {
        label: 'Moderator',
        className: 'bg-white/[0.08] text-[#E2E8F0] border-white/[0.14]',
      };
    default:
      return {
        label: 'Jucător',
        className: 'bg-white/[0.05] text-[#94A3B8] border-white/[0.08]',
      };
  }
}

export const RPG_CLASS_LABELS: Record<RpgClassId, string> = {
  warden: 'Gardian Glaciar',
  berserker: 'Berserker de Jar',
  mage: 'Mag al Gheții',
  ranger: 'Vânător din Umbre',
  alchemist: 'Alchimist Nordic',
};

export function getRpgClassLabel(classId: string | null | undefined): string {
  if (!classId) return 'Neselectată';
  return RPG_CLASS_LABELS[classId as RpgClassId] ?? classId;
}

export async function copyToClipboard(value: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fallback below.
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
