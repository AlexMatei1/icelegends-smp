export type UserRole = 'player' | 'mod' | 'admin' | 'owner';
export type RpgClassId = 'warden' | 'berserker' | 'mage' | 'ranger' | 'alchemist';
export type RpgAbilityType = 'active' | 'passive';

export interface User {
  id: string | number;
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
  description: string;
  maxRank: number;
  rank: number;
}

export interface RpgClassDef {
  id: RpgClassId;
  name: string;
  role: string;
  description: string;
  baseStats: RpgStats;
  abilities: RpgAbility[];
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

export interface RpgDungeon {
  id: string;
  name: string;
  bossName: string;
  recommendedLevel: number;
  rewardCoins: number;
  rewardXp: number;
  activeRun: boolean;
}

export interface RpgProfile {
  rpgClass: RpgClassId;
  skillPoints: number;
  stats: RpgStats;
  classes: RpgClassDef[];
  collections: RpgCollection[];
  dungeons: RpgDungeon[];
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
  rewardCoins: number;
  rewardXp: number;
  lootItem: string;
  user: User;
}

export interface ActivityEntry {
  id: string | number;
  text: string;
  createdAt: string | number;
}

export interface ServerInfo {
  name: string;
  ip: string;
  version: string;
  online: boolean;
  playersOnline: number;
  maxPlayers: number;
  tps: number;
  recentActivity: ActivityEntry[];
}

export interface MarketItem {
  id: string | number;
  name: string;
  category: string;
  rarity: string;
  price: number;
  seller: string;
  isPlayerListing: boolean;
}

export interface VaultItem {
  id: string | number;
  itemName: string;
  rarity: string;
  quantity: number;
  createdAt: string | number;
}

export interface ChatMessage {
  id: string | number;
  username: string;
  role: UserRole;
  text: string;
  createdAt: string | number;
}

export interface Clan {
  id: string | number;
  name: string;
  tag: string;
  leader: string;
  members: number;
  level: number;
}

export interface Bounty {
  id: string | number;
  target: string;
  placer: string;
  amount: number;
}

export interface AdminPlayer {
  username: string;
  role: UserRole;
  coins: number;
  online: boolean;
}

export interface AdminStats {
  totalUsers: number;
  totalCoins: number;
  tps: number;
  rconConnected: boolean;
  players: AdminPlayer[];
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
  method?: 'GET' | 'POST';
  body?: unknown;
  skipAuth?: boolean;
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
  const { method = 'GET', body, skipAuth = false } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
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

  me() {
    return request<{ user: User }>('/api/me');
  },

  server() {
    return request<ServerInfo>('/api/server');
  },

  claimDaily() {
    return request<{ ok: boolean; reward: number; user: User }>('/api/daily', {
      method: 'POST',
      body: {},
    });
  },

  market() {
    return request<{ items: MarketItem[] }>('/api/market');
  },

  buyMarketItem(itemId: string | number, quantity = 1) {
    return request<{ ok: boolean; spent: number; user: User }>('/api/market/buy', {
      method: 'POST',
      body: { itemId, quantity },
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

  chat() {
    return request<{ messages: ChatMessage[] }>('/api/chat');
  },

  sendChat(text: string) {
    return request<{ ok: boolean; message: ChatMessage }>('/api/chat', {
      method: 'POST',
      body: { text },
    });
  },

  clans() {
    return request<{ clans: Clan[] }>('/api/clans');
  },

  createClan(name: string, tag: string) {
    return request<{ ok: boolean; clan: Clan; user: User }>('/api/clans', {
      method: 'POST',
      body: { name, tag },
    });
  },

  bounties() {
    return request<{ bounties: Bounty[] }>('/api/bounties');
  },

  createBounty(target: string, amount: number) {
    return request<{ ok: boolean; bounty: Bounty; user: User }>('/api/bounties', {
      method: 'POST',
      body: { target, amount },
    });
  },

  adminStats() {
    return request<AdminStats>('/api/admin/stats');
  },

  adminBroadcast(message: string) {
    return request<{ ok: boolean }>('/api/admin/broadcast', {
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

  getRpgProfile() {
    return request<RpgProfile>('/api/rpg/profile');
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
};

export function isStaffRole(role: UserRole): boolean {
  return role === 'mod' || role === 'admin' || role === 'owner';
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(value));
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
  const normalized = rarity.trim().toLowerCase();
  if (normalized === 'mythic' || normalized === 'mitic') {
    return { label: 'Mythic', dotColor: '#F87171', textColor: 'text-red-300/90' };
  }
  if (normalized === 'legendary' || normalized === 'legendar') {
    return { label: 'Legendary', dotColor: '#FBBF24', textColor: 'text-amber-300/90' };
  }
  if (normalized === 'epic') {
    return { label: 'Epic', dotColor: '#A78BFA', textColor: 'text-violet-300/90' };
  }
  if (normalized === 'rare' || normalized === 'rar' || normalized === 'uncommon') {
    return { label: 'Rare', dotColor: '#38BDF8', textColor: 'text-[#7DD3FC]' };
  }
  return { label: rarity || 'Common', dotColor: '#94A3B8', textColor: 'text-[#94A3B8]' };
}

export interface RoleMeta {
  label: string;
  className: string;
}

export function getRoleMeta(role: UserRole): RoleMeta {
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
        label: 'Mod',
        className: 'bg-white/[0.08] text-[#E2E8F0] border-white/[0.14]',
      };
    default:
      return {
        label: 'Player',
        className: 'bg-white/[0.05] text-[#94A3B8] border-white/[0.08]',
      };
  }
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
