import type {
  AdminOverview,
  Announcement,
  ApiErrorBody,
  ArchonCandidate,
  Auction,
  AuditEntry,
  AuthResponse,
  BankStatus,
  Bounty,
  ChatChannel,
  ChatMessage,
  Clan,
  CodexProfile,
  EventType,
  ExchangeItem,
  Extractor,
  FrostHunt,
  HuntParty,
  LeaderboardEntry,
  LedgerEntry,
  ModerationTicket,
  NotificationItem,
  PricePoint,
  Role,
  ServerEvent,
  SessionItem,
  Stock,
  StockHolding,
  StockSymbol,
  TicketCategory,
  TicketStatus,
  UserSummary,
  VaultItem,
  VaultStatus,
  War,
  WsEventMap,
  WsEventType,
} from '../types';

const ACCESS_TOKEN_KEY = 'il_v4_access_token';
const REFRESH_TOKEN_KEY = 'il_v4_refresh_token';

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, string[]>;

  constructor(status: number, code: string, message: string, details?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens(accessToken: string, refreshToken: string): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

let refreshInFlight: Promise<boolean> | null = null;

async function attemptTokenRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        clearTokens();
        return false;
      }
      const data = (await res.json()) as AuthResponse;
      setTokens(data.accessToken, data.refreshToken);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

interface FetchOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  retryOn401?: boolean;
}

export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true, retryOn401 = true } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && auth && retryOn401 && getRefreshToken()) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      return apiFetch<T>(path, { method, body, auth, retryOn401: false });
    }
  }

  if (!res.ok) {
    let parsed: ApiErrorBody | null = null;
    try {
      parsed = (await res.json()) as ApiErrorBody;
    } catch {
      parsed = null;
    }
    const code = parsed?.error?.code ?? 'INTERNAL_ERROR';
    const message = parsed?.error?.message ?? `Eroare HTTP ${res.status}`;
    throw new ApiError(res.status, code, message, parsed?.error?.details);
  }

  return (await res.json()) as T;
}

export const api = {
  // Auth & Accounts
  register: (payload: { username: string; email: string; password: string }) =>
    apiFetch<AuthResponse>('/api/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload: { identifier: string; password: string }) =>
    apiFetch<AuthResponse>('/api/auth/login', { method: 'POST', body: payload, auth: false }),
  logout: (refreshToken?: string) =>
    apiFetch<{ ok: true }>('/api/auth/logout', {
      method: 'POST',
      body: refreshToken ? { refreshToken } : {},
    }),
  getMe: () => apiFetch<{ user: UserSummary }>('/api/me'),
  patchProfile: (payload: {
    displayName?: string;
    bio?: string;
    title?: string;
    avatarUrl?: string | null;
  }) => apiFetch<{ user: UserSummary }>('/api/me/profile', { method: 'PATCH', body: payload }),
  getSessions: () => apiFetch<{ sessions: SessionItem[] }>('/api/me/sessions'),
  getNotifications: (unreadOnly = false, limit = 50) =>
    apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>(
      `/api/me/notifications?unreadOnly=${String(unreadOnly)}&limit=${limit}`,
    ),
  getLedger: (limit = 50, before?: string) =>
    apiFetch<{ entries: LedgerEntry[]; nextCursor: string | null }>(
      `/api/me/ledger?limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ''}`,
    ),
  getCodex: (username: string) =>
    apiFetch<CodexProfile>(`/api/codex/${encodeURIComponent(username)}`),
  giveRep: (username: string, note?: string) =>
    apiFetch<{ targetUsername: string; reputation: number; cooldownEndsAt: string }>(
      `/api/codex/${encodeURIComponent(username)}/rep`,
      { method: 'POST', body: note ? { note } : {} },
    ),
  createLinkCode: () =>
    apiFetch<{ code: string; expiresAt: string }>('/api/bridge/link-code', {
      method: 'POST',
      body: {},
    }),

  // Economy & Vault
  getExchange: (category = '', q = '') => {
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (q) params.set('q', q);
    const qs = params.toString();
    return apiFetch<{ items: ExchangeItem[]; serverTs: string }>(
      `/api/exchange${qs ? `?${qs}` : ''}`,
    );
  },
  getExchangeHistory: (itemId: string, range: '1h' | '24h' | '7d' = '24h') =>
    apiFetch<{ itemId: string; range: string; points: PricePoint[] }>(
      `/api/exchange/${encodeURIComponent(itemId)}/history?range=${range}`,
    ),
  instantBuy: (payload: { itemId: string; quantity: number; maxUnitPrice?: number }) =>
    apiFetch<{
      item: ExchangeItem;
      spentGlaci: number;
      purseGlaci: number;
      vaultItem: VaultItem;
    }>('/api/exchange/instant-buy', { method: 'POST', body: payload }),
  instantSell: (payload: { itemId: string; quantity: number; minUnitPrice?: number }) =>
    apiFetch<{
      item: ExchangeItem;
      earnedGlaci: number;
      purseGlaci: number;
      remainingVaultQty: number;
    }>('/api/exchange/instant-sell', { method: 'POST', body: payload }),
  getAuctions: (status = 'active', q = '', sort: 'ending' | 'price' | 'newest' = 'ending') => {
    const params = new URLSearchParams({ status, sort });
    if (q) params.set('q', q);
    return apiFetch<{ auctions: Auction[] }>(`/api/auctions?${params.toString()}`);
  },
  createAuction: (payload: {
    itemId: string;
    quantity: number;
    startingBid: number;
    durationHours: 1 | 6 | 12 | 24 | 48;
  }) => apiFetch<{ auction: Auction }>('/api/auctions', { method: 'POST', body: payload }),
  bidAuction: (id: string, amount: number) =>
    apiFetch<{ auction: Auction; purseGlaci: number }>(
      `/api/auctions/${encodeURIComponent(id)}/bid`,
      { method: 'POST', body: { amount } },
    ),
  getBank: () => apiFetch<BankStatus>('/api/bank'),
  bankDeposit: (amount: number) =>
    apiFetch<BankStatus>('/api/bank/deposit', { method: 'POST', body: { amount } }),
  bankWithdraw: (amount: number) =>
    apiFetch<BankStatus>('/api/bank/withdraw', { method: 'POST', body: { amount } }),
  bankClaimInterest: () =>
    apiFetch<{ claimedGlaci: number; bank: BankStatus }>('/api/bank/claim-interest', {
      method: 'POST',
      body: {},
    }),
  bankUpgrade: () =>
    apiFetch<{ upgradedToTier: number; costGlaci: number; bank: BankStatus }>('/api/bank/upgrade', {
      method: 'POST',
      body: {},
    }),
  getStocks: () => apiFetch<{ stocks: Stock[]; updatedAt: string }>('/api/stocks'),
  getStockPortfolio: () =>
    apiFetch<{
      holdings: StockHolding[];
      totalValue: number;
      totalPnl: number;
      purseGlaci: number;
    }>('/api/stocks/portfolio'),
  tradeStock: (payload: { symbol: StockSymbol; side: 'buy' | 'sell'; shares: number }) =>
    apiFetch<{
      holding: StockHolding | null;
      executedPrice: number;
      deltaGlaci: number;
      purseGlaci: number;
    }>('/api/stocks/trade', { method: 'POST', body: payload }),
  getVault: (status?: VaultStatus) =>
    apiFetch<{ items: VaultItem[]; readyCount: number }>(
      `/api/vault${status ? `?status=${status}` : ''}`,
    ),
  claimAllVault: () =>
    apiFetch<{ queuedCount: number; items: VaultItem[] }>('/api/vault/claim-all', {
      method: 'POST',
      body: {},
    }),

  // RPG Progression
  getExtractors: () => apiFetch<{ extractors: Extractor[] }>('/api/extractors'),
  collectExtractor: (id: string) =>
    apiFetch<{ collectedQty: number; extractor: Extractor; vaultItem: VaultItem }>(
      `/api/extractors/${encodeURIComponent(id)}/collect`,
      { method: 'POST', body: {} },
    ),
  refuelExtractor: (id: string) =>
    apiFetch<{ costGlaci: number; purseGlaci: number; extractor: Extractor }>(
      `/api/extractors/${encodeURIComponent(id)}/refuel`,
      { method: 'POST', body: {} },
    ),
  upgradeExtractor: (id: string) =>
    apiFetch<{ costGlaci: number; purseGlaci: number; extractor: Extractor }>(
      `/api/extractors/${encodeURIComponent(id)}/upgrade`,
      { method: 'POST', body: {} },
    ),
  getHunts: () => apiFetch<{ hunts: FrostHunt[] }>('/api/hunts'),
  startHunt: (payload: { huntCode: FrostHunt['code']; partyId?: string }) =>
    apiFetch<{ hunt: FrostHunt; purseGlaci: number }>('/api/hunts/start', {
      method: 'POST',
      body: payload,
    }),
  getHuntParties: (huntCode?: string) =>
    apiFetch<{ parties: HuntParty[] }>(
      `/api/hunts/parties${huntCode ? `?huntCode=${encodeURIComponent(huntCode)}` : ''}`,
    ),
  getArchon: () =>
    apiFetch<{
      cycleId: string;
      endsAt: string;
      totalVotes: number;
      currentArchon: string;
      candidates: ArchonCandidate[];
    }>('/api/archon'),
  voteArchon: (candidateId: string) =>
    apiFetch<{ cycleId: string; candidates: ArchonCandidate[] }>('/api/archon/vote', {
      method: 'POST',
      body: { candidateId },
    }),
  getEvents: (status?: 'live' | 'scheduled' | 'ended') =>
    apiFetch<{ events: ServerEvent[] }>(`/api/events${status ? `?status=${status}` : ''}`),
  toggleEventRsvp: (id: string) =>
    apiFetch<{ event: ServerEvent }>(`/api/events/${encodeURIComponent(id)}/rsvp`, {
      method: 'POST',
      body: {},
    }),
  claimDailyCourier: () =>
    apiFetch<{
      rewardGlaci: number;
      rewardShards: number;
      streakDays: number;
      nextClaimAt: string;
      purseGlaci: number;
    }>('/api/courier/daily', { method: 'POST', body: {} }),

  // Community
  getClans: (q = '') =>
    apiFetch<{ clans: Clan[] }>(`/api/clans${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createClan: (payload: { name: string; tag: string; description?: string }) =>
    apiFetch<{ clan: Clan; purseGlaci: number }>('/api/clans', { method: 'POST', body: payload }),
  joinClan: (id: string) =>
    apiFetch<{ clan: Clan }>(`/api/clans/${encodeURIComponent(id)}/join`, {
      method: 'POST',
      body: {},
    }),
  leaveClan: () => apiFetch<{ ok: true }>('/api/clans/leave', { method: 'POST', body: {} }),
  getWars: (status = '') =>
    apiFetch<{ wars: War[] }>(`/api/wars${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  declareWar: (payload: { defenderClanId: string; wagerGlaci: number }) =>
    apiFetch<{ war: War }>('/api/wars/declare', { method: 'POST', body: payload }),
  acceptWar: (id: string) =>
    apiFetch<{ war: War }>(`/api/wars/${encodeURIComponent(id)}/accept`, {
      method: 'POST',
      body: {},
    }),
  getBounties: (status = 'open') =>
    apiFetch<{ bounties: Bounty[] }>(`/api/bounties?status=${encodeURIComponent(status)}`),
  createBounty: (payload: { targetUsername: string; rewardGlaci: number; reason: string }) =>
    apiFetch<{ bounty: Bounty; purseGlaci: number }>('/api/bounties', {
      method: 'POST',
      body: payload,
    }),
  getChat: (channel: ChatChannel, limit = 60) =>
    apiFetch<{ messages: ChatMessage[] }>(`/api/chat?channel=${channel}&limit=${limit}`),
  sendChat: (payload: { channel: ChatChannel; content: string }) =>
    apiFetch<{ message: ChatMessage }>('/api/chat', { method: 'POST', body: payload }),
  getAnnouncements: (limit = 20) =>
    apiFetch<{ announcements: Announcement[] }>(`/api/announcements?limit=${limit}`),
  getLeaderboard: (metric: 'glaci' | 'level' | 'reputation' | 'hunts', limit = 50) =>
    apiFetch<{ metric: string; entries: LeaderboardEntry[] }>(
      `/api/leaderboard?metric=${metric}&limit=${limit}`,
    ),
  createTicket: (payload: {
    category: TicketCategory;
    subject: string;
    description: string;
    targetUsername?: string;
  }) => apiFetch<{ ticket: ModerationTicket }>('/api/tickets', { method: 'POST', body: payload }),

  // Admin
  getAdminOverview: () => apiFetch<AdminOverview>('/api/admin/overview'),
  launchAdminEvent: (payload: {
    type: EventType;
    title: string;
    description: string;
    multiplier: number;
    durationMinutes: number;
  }) =>
    apiFetch<{ event: ServerEvent }>('/api/admin/events/launch', {
      method: 'POST',
      body: payload,
    }),
  getAdminTickets: (status = '') =>
    apiFetch<{ tickets: ModerationTicket[] }>(
      `/api/admin/tickets${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),
  updateAdminTicket: (id: string, payload: { status: TicketStatus; resolutionNote?: string }) =>
    apiFetch<{ ticket: ModerationTicket }>(`/api/admin/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    }),
  inspectAdminPlayer: (username: string) =>
    apiFetch<{ user: UserSummary; ledger: LedgerEntry[]; tickets: ModerationTicket[] }>(
      `/api/admin/players/${encodeURIComponent(username)}`,
    ),
  adminPlayerAction: (
    username: string,
    payload: {
      action:
        | 'warn'
        | 'mute'
        | 'unmute'
        | 'ban'
        | 'unban'
        | 'grant_glaci'
        | 'grant_shards'
        | 'set_role';
      reason: string;
      durationMinutes?: number;
      amount?: number;
      role?: Role;
    },
  ) =>
    apiFetch<{ ok: true; user: UserSummary }>(
      `/api/admin/players/${encodeURIComponent(username)}/action`,
      { method: 'POST', body: payload },
    ),
  createAdminAnnouncement: (payload: {
    title: string;
    body: string;
    severity: 'info' | 'warning' | 'event';
    pinned?: boolean;
  }) =>
    apiFetch<{ announcement: Announcement }>('/api/admin/announcements', {
      method: 'POST',
      body: payload,
    }),
  getAdminAudit: (limit = 100) =>
    apiFetch<{ entries: AuditEntry[] }>(`/api/admin/audit?limit=${limit}`),
};

// WebSocket Live Client (/ws/live)
type EventListener<K extends WsEventType> = (data: WsEventMap[K], ts: string) => void;
type StatusListener = (connected: boolean) => void;

export class LiveSocketClient {
  private ws: WebSocket | null = null;
  private reconnectDelay = 1000;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private closedManually = false;
  private listeners = new Map<WsEventType, Set<EventListener<WsEventType>>>();
  private statusListeners = new Set<StatusListener>();
  private isConnected = false;

  connect(): void {
    this.closedManually = false;
    this.openSocket();
  }

  disconnect(): void {
    this.closedManually = true;
    this.clearTimers();
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
    this.setStatus(false);
  }

  on<K extends WsEventType>(type: K, listener: EventListener<K>): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    const wrapped = listener as EventListener<WsEventType>;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.isConnected);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  sendConsoleCmd(commandId: string, command: string): boolean {
    return this.sendFrame('console_cmd', { commandId, command });
  }

  private sendFrame(type: string, data: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ type, ts: new Date().toISOString(), data }));
    return true;
  }

  private buildWsUrl(): string {
    const token = getAccessToken();
    const query = token ? `?token=${encodeURIComponent(token)}` : '';
    if (import.meta.env.VITE_WS_URL) {
      return `${import.meta.env.VITE_WS_URL.replace(/\/$/, '')}/ws/live${query}`;
    }
    if (API_BASE) {
      const wsBase = API_BASE.replace(/^http/, 'ws');
      return `${wsBase}/ws/live${query}`;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/live${query}`;
  }

  private openSocket(): void {
    this.clearTimers();
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
    }

    const ws = new WebSocket(this.buildWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectDelay = 1000;
      this.setStatus(true);
      this.pingTimer = window.setInterval(() => {
        this.sendFrame('ping', { clientTs: new Date().toISOString() });
      }, 25000);
    };

    ws.onmessage = (event: MessageEvent) => {
      if (typeof event.data !== 'string') return;
      try {
        const frame = JSON.parse(event.data) as {
          type?: WsEventType;
          ts?: string;
          data?: unknown;
        };
        if (!frame.type) return;
        const handlers = this.listeners.get(frame.type);
        if (handlers) {
          handlers.forEach((fn) => {
            fn(frame.data as WsEventMap[WsEventType], frame.ts ?? new Date().toISOString());
          });
        }
      } catch {
        // Ignore malformed WS frame
      }
    };

    ws.onerror = () => {
      ws.close();
    };

    ws.onclose = (ev: CloseEvent) => {
      this.clearTimers();
      this.setStatus(false);
      if (this.closedManually) return;

      if (ev.code === 4401 && getRefreshToken()) {
        void attemptTokenRefresh().then(() => {
          this.scheduleReconnect();
        });
      } else {
        this.scheduleReconnect();
      }
    };
  }

  private scheduleReconnect(): void {
    if (this.closedManually) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30000);
    this.reconnectTimer = window.setTimeout(() => {
      this.openSocket();
    }, delay);
  }

  private clearTimers(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private setStatus(connected: boolean): void {
    this.isConnected = connected;
    this.statusListeners.forEach((fn) => fn(connected));
  }
}

export const liveSocket = new LiveSocketClient();

// Role & Format Helpers
const ROLE_LEVEL: Record<Role, number> = {
  player: 0,
  helper: 1,
  moderator: 2,
  admin: 3,
  owner: 4,
};

export function hasMinRole(role: Role | undefined | null, minRole: Role): boolean {
  if (!role) return false;
  return ROLE_LEVEL[role] >= ROLE_LEVEL[minRole];
}

export function formatGlaci(value: number): string {
  return new Intl.NumberFormat('ro-RO').format(Math.round(value));
}

export function formatTimeLeft(isoDate: string, nowMs = Date.now()): string {
  const diff = new Date(isoDate).getTime() - nowMs;
  if (diff <= 0) return 'Expirat';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}z ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatShortDate(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleString('ro-RO', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoDate;
  }
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return `${err.message} (${err.code})`;
  if (err instanceof Error) return err.message;
  return 'A apărut o eroare neașteptată.';
}
