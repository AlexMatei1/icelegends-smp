export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INSUFFICIENT_FUNDS"
  | "COOLDOWN_ACTIVE"
  | "LOCKED"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR"
  | "BRIDGE_UNAVAILABLE";

export type Role = "player" | "helper" | "moderator" | "admin" | "owner";
export type Rarity = "common" | "frost" | "rare" | "mythic" | "glacial";
export type ItemCategory = "ore" | "relic" | "essence" | "gear" | "consumable";
export type AuctionStatus = "active" | "sold" | "expired" | "cancelled";
export type VaultStatus = "ready" | "queued_mc" | "claimed";
export type VaultSource =
  | "exchange"
  | "auction"
  | "extractor"
  | "hunt"
  | "event"
  | "courier"
  | "admin";
export type HuntTier = "t1" | "t2" | "t3" | "t4";
export type HuntCode = "frost_wolf" | "glacier_golem" | "aurora_wyrm" | "arch_lich";
export type WarStatus = "pending" | "active" | "completed" | "declined";
export type TicketStatus = "open" | "in_progress" | "resolved" | "dismissed";
export type TicketCategory = "bug" | "report" | "appeal" | "economy" | "other";
export type ChatChannel = "global" | "trade" | "clan" | "staff";
export type EventType =
  | "blizzard_surge"
  | "double_xp"
  | "frost_boss"
  | "market_frenzy"
  | "blood_moon";
export type PerkCode = "mining_boost" | "xp_surge" | "bank_yield" | "hunt_luck";
export type StockSymbol = "GLAC" | "BORE" | "CRYO" | "NORD";
export type LedgerKind =
  | "exchange_buy"
  | "exchange_sell"
  | "auction_bid"
  | "auction_refund"
  | "auction_payout"
  | "bank_deposit"
  | "bank_withdraw"
  | "bank_interest"
  | "bank_upgrade"
  | "stock_trade"
  | "extractor"
  | "hunt"
  | "courier"
  | "bounty"
  | "war"
  | "admin"
  | "bridge";

export const ROLE_RANK: Record<Role, number> = {
  player: 0,
  helper: 1,
  moderator: 2,
  admin: 3,
  owner: 4,
};

export interface UserSummary {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  mcUuid: string | null;
  avatarUrl: string | null;
  bio: string;
  title: string;
  level: number;
  xp: number;
  xpNext: number;
  glaci: number;
  shards: number;
  reputation: number;
  clanId: string | null;
  clanTag: string | null;
  online: boolean;
  mutedUntil: string | null;
  bannedUntil: string | null;
  streakDays: number;
  lastDailyAt: string | null;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: UserSummary;
}

export interface SessionItem {
  id: string;
  userAgent: string;
  ipPrefix: string;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  kind: LedgerKind;
  deltaGlaci: number;
  deltaShards: number;
  balanceAfter: number;
  refId: string | null;
  note: string;
  createdAt: string;
}

export interface CodexProfile {
  user: Omit<UserSummary, "glaci" | "shards" | "mutedUntil" | "bannedUntil">;
  stats: {
    huntsWon: number;
    auctionsWon: number;
    extractorsLevelSum: number;
    bankTier: number;
    tradeVolume: number;
    rank: number;
  };
  canGiveRep: boolean;
}

export interface ExchangeItem {
  itemId: string;
  name: string;
  category: ItemCategory;
  rarity: Rarity;
  iconKey: string;
  buyPrice: number;
  sellPrice: number;
  volume24h: number;
  liquidity: number;
  change24hPct: number;
  stockHeld: number;
  updatedAt: string;
}

export interface PricePoint {
  ts: string;
  buyPrice: number;
  sellPrice: number;
  volume: number;
}

export interface Auction {
  id: string;
  sellerId: string;
  sellerUsername: string;
  itemId: string;
  itemName: string;
  rarity: Rarity;
  quantity: number;
  startingBid: number;
  currentBid: number;
  minNextBid: number;
  bidCount: number;
  highestBidderId: string | null;
  highestBidderUsername: string | null;
  status: AuctionStatus;
  endsAt: string;
  createdAt: string;
}

export interface BankStatus {
  tier: number;
  tierName: string;
  balance: number;
  capacity: number;
  interestRatePct: number;
  pendingInterest: number;
  lastInterestAt: string;
  nextInterestAt: string;
  upgradeCost: number | null;
  purseGlaci: number;
}

export interface Stock {
  symbol: StockSymbol;
  name: string;
  price: number;
  change24hPct: number;
  marketCap: number;
  history: PricePoint[];
}

export interface StockHolding {
  symbol: string;
  name: string;
  shares: number;
  avgCost: number;
  currentPrice: number;
  value: number;
  unrealizedPnl: number;
}

export interface VaultItem {
  id: string;
  itemId: string;
  itemName: string;
  category: ItemCategory;
  rarity: Rarity;
  quantity: number;
  source: VaultSource;
  status: VaultStatus;
  createdAt: string;
  claimedAt: string | null;
}

export interface Extractor {
  id: string;
  slotIndex: number;
  name: string;
  itemId: string;
  itemName: string;
  level: number;
  ratePerHour: number;
  storedQty: number;
  maxStorage: number;
  fuelSecondsRemaining: number;
  maxFuelSeconds: number;
  fuelCostPerRefill: number;
  upgradeCost: number | null;
  lastCalculatedAt: string;
}

export interface FrostHunt {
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
  lootPreview: {
    itemId: string;
    itemName: string;
    rarity: Rarity;
    dropPct: number;
  }[];
  activeRun: {
    runId: string;
    startedAt: string;
    completesAt: string;
    outcome: "pending" | "victory" | "defeat";
  } | null;
}

export interface HuntParty {
  id: string;
  huntCode: string;
  leaderUsername: string;
  members: string[];
  maxSize: number;
  status: "recruiting" | "in_progress";
}

export interface ArchonCandidate {
  id: string;
  cycleId: string;
  name: string;
  title: string;
  perkTitle: string;
  perkDescription: string;
  perkCode: PerkCode;
  votes: number;
  votePct: number;
  votedByMe: boolean;
}

export interface ServerEvent {
  id: string;
  type: EventType;
  title: string;
  description: string;
  multiplier: number;
  status: "scheduled" | "live" | "ended";
  startsAt: string;
  endsAt: string;
  rsvpCount: number;
  rsvpedByMe: boolean;
  launchedBy: string;
}

export interface Clan {
  id: string;
  name: string;
  tag: string;
  description: string;
  leaderId: string;
  leaderUsername: string;
  memberCount: number;
  maxMembers: number;
  level: number;
  treasuryGlaci: number;
  warWins: number;
  warLosses: number;
  rating: number;
  createdAt: string;
}

export interface War {
  id: string;
  attackerClanId: string;
  attackerTag: string;
  attackerName: string;
  defenderClanId: string;
  defenderTag: string;
  defenderName: string;
  wagerGlaci: number;
  status: WarStatus;
  attackerScore: number;
  defenderScore: number;
  winnerClanId: string | null;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
}

export interface Bounty {
  id: string;
  creatorId: string;
  creatorUsername: string;
  targetUsername: string;
  rewardGlaci: number;
  reason: string;
  status: "open" | "claimed" | "expired";
  claimedByUsername: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  senderId: string;
  senderUsername: string;
  senderRole: Role;
  clanTag: string | null;
  content: string;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  severity: "info" | "warning" | "event";
  pinned: boolean;
  authorUsername: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  displayName: string;
  role: Role;
  clanTag: string | null;
  metricValue: number;
  level: number;
}

export interface ModerationTicket {
  id: string;
  reporterId: string;
  reporterUsername: string;
  targetUsername: string | null;
  category: TicketCategory;
  subject: string;
  description: string;
  status: TicketStatus;
  resolutionNote: string | null;
  assignedToUsername: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: string;
  actorUsername: string;
  actorRole: Role;
  action: string;
  target: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AdminOverview {
  onlineWebUsers: number;
  totalUsers: number;
  linkedMcUsers: number;
  activeAuctions: number;
  openTickets: number;
  activeWars: number;
  liveEvents: ServerEvent[];
  economyCirculation: {
    totalPurse: number;
    totalBank: number;
    volume24h: number;
  };
  rconStatus: "connected" | "mock" | "disconnected";
  serverUptimeSec: number;
  updatedAt: string;
}
