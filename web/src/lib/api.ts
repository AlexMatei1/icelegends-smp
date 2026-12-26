const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '';

export interface UserSummary {
  id: number;
  uuid: string;
  username: string;
  role: 'player' | 'helper' | 'moderator' | 'admin' | 'owner';
  title: string;
  bio: string;
  discordHandle: string;
  reputation: number;
  coins: number;
  bankBalance: number;
  bankTier: number;
  legendPower: number;
  legendXp: number;
  seasonXp: number;
  seasonLevel: number;
  dailyStreak: number;
  playtimeMinutes: number;
  kills: number;
  deaths: number;
  online: boolean;
  currentWorld: string;
  skillAverage: number;
  skills: { element: string; xp: number; level: number }[];
  networth: number;
  pendingVault: number;
  unreadNotifs: number;
}

const TOKEN_KEY = 'icl_v3_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Eroare HTTP ${res.status}`);
  }
  return data;
}

export function connectLiveWs(onMessage: (msg: { type: string; data?: unknown; text?: string }) => void): WebSocket {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const token = getToken();
  const q = token ? `?token=${encodeURIComponent(token)}` : '';
  const ws = new WebSocket(`${proto}//${window.location.host}/ws/live${q}`);
  ws.onmessage = (ev) => {
    try {
      onMessage(JSON.parse(ev.data as string));
    } catch {
      /* ignore */
    }
  };
  return ws;
}
