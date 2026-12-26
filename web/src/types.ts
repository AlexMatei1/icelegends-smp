export type Role = 'player' | 'helper' | 'moderator' | 'admin' | 'owner';
export type Rarity = 'common' | 'frost' | 'rare' | 'mythic' | 'glacial';
export type ItemCategory = 'ore' | 'relic' | 'essence' | 'gear' | 'consumable';
export type AuctionStatus = 'active' | 'sold' | 'expired' | 'cancelled';
export type VaultStatus = 'ready' | 'queued_mc' | 'claimed';
export type HuntTier = 't1' | 't2' | 't3' | 't4';
export type WarStatus = 'pending' | 'active' | 'completed' | 'declined';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'dismissed';
export type TicketCategory = 'bug' | 'report' | 'appeal' | 'economy' | 'other';
export type ChatChannel = 'global' | 'trade' | 'clan' | 'staff';
export type EventType =
  | 'blizzard_surge'
  | 'double_xp'
  | 'frost_boss'
  | 'market_frenzy'
  | 'blood_moon';
export type StockSymbol = 'GLAC' | 'BORE' | 'CRYO' | 'NORD';
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INSUFFICIENT_FUNDS'
  | 'COOLDOWN_ACTIVE'
  | 'LOCKED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'BRIDGE_UNAVAILABLE';

export interface ApiErrorBody {
  error: {
    code: ErrorCode | string;
    message: string;
    details?: Record<string, string[]>;
  };
}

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

export type LedgerKind =
  | 'exchange_buy'
  | 'exchange_sell'
  | 'auction_bid'
  | 'auction_refund'
  | 'auction_payout'
  | 'bank_deposit'
  | 'bank_withdraw'
  | 'bank_interest'
  | 'bank_upgrade'
  | 'stock_trade'
  | 'extractor'
  | 'hunt'
  | 'courier'
  | 'bounty'
  | 'war'
  | 'admin'
  | 'bridge';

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
  user: Omit<UserSummary, 'glaci' | 'shards' | 'mutedUntil' | 'bannedUntil'>;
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

export interface VaultItem {
  id: string;
  itemId: string;
  itemName: string;
  category: ItemCategory;
  rarity: Rarity;
  quantity: number;
  source: 'exchange' | 'auction' | 'extractor' | 'hunt' | 'event' | 'courier' | 'admin';
  status: VaultStatus;
  createdAt: string;
  claimedAt: string | null;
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
  code: 'frost_wolf' | 'glacier_golem' | 'aurora_wyrm' | 'arch_lich';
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
    outcome: 'pending' | 'victory' | 'defeat';
  } | null;
}

export interface HuntParty {
  id: string;
  huntCode: string;
  leaderUsername: string;
  members: string[];
  maxSize: number;
  status: 'recruiting' | 'in_progress';
}

export interface ArchonCandidate {
  id: string;
  cycleId: string;
  name: string;
  title: string;
  perkTitle: string;
  perkDescription: string;
  perkCode: 'mining_boost' | 'xp_surge' | 'bank_yield' | 'hunt_luck';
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
  status: 'scheduled' | 'live' | 'ended';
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
  status: 'open' | 'claimed' | 'expired';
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
  severity: 'info' | 'warning' | 'event';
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
  rconStatus: 'connected' | 'mock' | 'disconnected';
  serverUptimeSec: number;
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

export interface WsConnectedData {
  socketId: string;
  authenticated: boolean;
  userId: string | null;
  role: Role | null;
  serverVersion: string;
}

export interface WsExchangeTickData {
  items: {
    itemId: string;
    buyPrice: number;
    sellPrice: number;
    change24hPct: number;
    volume24h: number;
  }[];
}

export interface WsAuctionBidData {
  auctionId: string;
  currentBid: number;
  minNextBid: number;
  bidCount: number;
  highestBidderUsername: string;
  endsAt: string;
}

export interface WsAuctionSoldData {
  auctionId: string;
  itemId: string;
  itemName: string;
  finalPrice: number;
  winnerUsername: string | null;
  status: 'sold' | 'expired';
}

export interface WsEventLaunchedData {
  event: ServerEvent;
}

export interface WsConsoleOutData {
  commandId: string;
  command: string;
  output: string;
  mock: boolean;
}

export interface WsConsoleErrorData {
  commandId: string | null;
  code: string;
  message: string;
}

export interface WsPongData {
  clientTs: string | null;
}

export interface WsEventMap {
  connected: WsConnectedData;
  exchange_tick: WsExchangeTickData;
  auction_bid: WsAuctionBidData;
  auction_sold: WsAuctionSoldData;
  chat_message: ChatMessage;
  event_launched: WsEventLaunchedData;
  notification: NotificationItem;
  console_out: WsConsoleOutData;
  console_error: WsConsoleErrorData;
  pong: WsPongData;
}

export type WsEventType = keyof WsEventMap;
