import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import {
  Archive,
  Award,
  BookOpen,
  CalendarDays,
  Check,
  Coins,
  Copy,
  Crown,
  Flame,
  Gavel,
  Gift,
  GitBranch,
  Hammer,
  Home,
  Landmark,
  Loader2,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  ScrollText,
  Settings,
  Shield,
  ShoppingBag,
  Skull,
  Swords,
  Trophy,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  copyToClipboard,
  getStoredToken,
  getWsUrl,
  isStaffRole,
  setStoredToken,
  setUnauthorizedHandler,
  type BootstrapResponse,
  type ChatMessage,
  type ServerInfo,
  type User,
  type WsEvent,
} from './api';
import { formatGalbeni, formatNumber } from './utils/format';
import { AdminView } from './components/AdminView';
import {
  AchievementsView,
  BestiaryView,
  DungeonsView,
  ProfessionsView,
  QuestsView,
  RewardsCosmeticsView,
} from './components/AdventureViews';
import { AuthView, BrandMark } from './components/AuthView';
import { HomeView } from './components/HomeView';
import { MarketView } from './components/MarketView';
import { PlayerAvatar } from './components/PlayerAvatar';
import { RpgView } from './components/RpgView';
import { SocialView } from './components/SocialView';
import {
  GravesView,
  SeasonView,
  SettingsView,
  TerritoriesView,
  WorldMapView,
} from './components/WorldViews';

type MarketMode = 'shops' | 'marketplace' | 'auctions' | 'bank' | 'vault' | 'deliveries' | 'trades';
type SocialMode = 'chat' | 'guilds' | 'arena' | 'leaderboards' | 'events';

type NavPage =
  // GENERAL
  | 'home'
  | 'character'
  | 'rewards'
  // AVENTURĂ
  | 'classes'
  | 'skill-tree'
  | 'quests'
  | 'dungeons'
  | 'bestiary'
  | 'professions'
  | 'achievements'
  // ECONOMIE
  | 'marketplace'
  | 'auctions'
  | 'bank'
  | 'vault'
  | 'deliveries'
  // COMUNITATE
  | 'chat'
  | 'guilds'
  | 'arena'
  | 'leaderboards'
  | 'events'
  // LUME
  | 'map'
  | 'territories'
  | 'graves'
  | 'season'
  // ADMINISTRARE
  | 'admin'
  | 'settings';

interface NavItemDef {
  id: NavPage;
  label: string;
  icon: ComponentType<{ className?: string }>;
  staffOnly?: boolean;
}

interface NavGroupDef {
  id: string;
  label: string;
  items: NavItemDef[];
}

const NAV_GROUPS: NavGroupDef[] = [
  {
    id: 'general',
    label: 'GENERAL',
    items: [
      { id: 'home', label: 'Acasă', icon: Home },
      { id: 'character', label: 'Personaj', icon: UserIcon },
      { id: 'rewards', label: 'Recompense', icon: Gift },
    ],
  },
  {
    id: 'adventure',
    label: 'AVENTURĂ',
    items: [
      { id: 'classes', label: 'Clase și abilități', icon: Swords },
      { id: 'skill-tree', label: 'Arbore de abilități', icon: GitBranch },
      { id: 'quests', label: 'Misiuni', icon: ScrollText },
      { id: 'dungeons', label: 'Expediții', icon: Flame },
      { id: 'bestiary', label: 'Bestiar', icon: BookOpen },
      { id: 'professions', label: 'Profesii', icon: Hammer },
      { id: 'achievements', label: 'Realizări', icon: Award },
    ],
  },
  {
    id: 'economy',
    label: 'ECONOMIE',
    items: [
      { id: 'marketplace', label: 'Piață', icon: ShoppingBag },
      { id: 'auctions', label: 'Casa de licitații', icon: Gavel },
      { id: 'bank', label: 'Bancă', icon: Landmark },
      { id: 'vault', label: 'Seif', icon: Archive },
      { id: 'deliveries', label: 'Livrări', icon: Package },
    ],
  },
  {
    id: 'community',
    label: 'COMUNITATE',
    items: [
      { id: 'chat', label: 'Chat', icon: MessageSquare },
      { id: 'guilds', label: 'Clanuri', icon: Users },
      { id: 'arena', label: 'Arenă', icon: Swords },
      { id: 'leaderboards', label: 'Clasamente', icon: Trophy },
      { id: 'events', label: 'Evenimente', icon: CalendarDays },
    ],
  },
  {
    id: 'world',
    label: 'LUME',
    items: [
      { id: 'map', label: 'Hartă', icon: MapIcon },
      { id: 'territories', label: 'Teritorii', icon: MapPin },
      { id: 'graves', label: 'Morminte', icon: Skull },
      { id: 'season', label: 'Sezon', icon: Crown },
    ],
  },
  {
    id: 'admin',
    label: 'ADMINISTRARE',
    items: [
      { id: 'admin', label: 'Administrare', icon: Shield, staffOnly: true },
      { id: 'settings', label: 'Setări', icon: Settings },
    ],
  },
];

const PAGE_TITLES: Record<NavPage, string> = {
  home: 'Acasă',
  character: 'Personaj',
  rewards: 'Recompense & Cosmetice',
  classes: 'Clase și abilități',
  'skill-tree': 'Arbore de abilități',
  quests: 'Misiuni',
  dungeons: 'Temnițe & Expediții',
  bestiary: 'Bestiar & Boși',
  professions: 'Profesii & Meșteșuguri',
  achievements: 'Realizări',
  marketplace: 'Piață',
  auctions: 'Casa de licitații',
  bank: 'Bancă',
  vault: 'Seif',
  deliveries: 'Livrări',
  chat: 'Chat',
  guilds: 'Clanuri & Bresle',
  arena: 'Arenă PvP',
  leaderboards: 'Clasamente',
  events: 'Evenimente Mondiale',
  map: 'Harta Lumii',
  territories: 'Teritorii & Protecții',
  graves: 'Decese & Morminte',
  season: 'Sezon',
  admin: 'Administrare & Staff',
  settings: 'Setări Cont',
};

const ALL_NAV_PAGES = new Set<string>(Object.keys(PAGE_TITLES));
const ECONOMY_PAGES = new Set<NavPage>(['marketplace', 'auctions', 'bank', 'vault', 'deliveries']);
const SOCIAL_PAGES = new Set<NavPage>(['chat', 'guilds', 'arena', 'leaderboards', 'events']);

const SIDEBAR_STORAGE_KEY = 'icelegends_sidebar_collapsed';

interface ToastState {
  id: number;
  message: string;
  tone: 'info' | 'error' | 'broadcast';
}

function mergeChatMessage(list: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  const incomingId = String(incoming.id);
  if (list.some((item) => String(item.id) === incomingId)) {
    return list;
  }
  return [...list.slice(-199), incoming];
}

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function App() {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState<boolean>(() => Boolean(getStoredToken()));

  const [activePage, setActivePage] = useState<NavPage>('home');
  const [marketMode, setMarketMode] = useState<MarketMode>('marketplace');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => readSidebarCollapsed());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [server, setServer] = useState<ServerInfo | null>(null);
  const [copiedIp, setCopiedIp] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);
  const hasActiveUserRef = useRef(false);
  hasActiveUserRef.current = user !== null;

  const userId = user?.id ?? null;

  const notify = useCallback((message: string, tone: ToastState['tone'] = 'info') => {
    toastSeqRef.current += 1;
    setToast({ id: toastSeqRef.current, message, tone });

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(
      () => {
        setToast(null);
        toastTimerRef.current = null;
      },
      tone === 'broadcast' ? 6500 : 3600,
    );
  }, []);

  const clearLocalSession = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setMessages([]);
    setActivePage('home');
    setMobileMenuOpen(false);
    setWsConnected(false);
  }, []);

  const handleLogout = useCallback(() => {
    void api.logout().catch(() => {
      // Clear local session even if server logout fails.
    });
    clearLocalSession();
  }, [clearLocalSession]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      const hadSession = hasActiveUserRef.current;
      clearLocalSession();
      if (hadSession) {
        notify('Sesiunea a expirat. Autentifică-te din nou.', 'error');
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [clearLocalSession, notify]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setBooting(false);
      return;
    }

    let cancelled = false;
    setBooting(true);
    api
      .me()
      .then((res) => {
        if (!cancelled) {
          setUser(res.user);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStoredToken(null);
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBooting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Load bootstrap feature flags & integration status on login
  useEffect(() => {
    if (userId === null) return;
    let cancelled = false;
    api
      .bootstrap()
      .then((data) => {
        if (!cancelled) setBootstrap(data);
      })
      .catch(() => {
        // Non-blocking fallback.
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const refreshServer = useCallback(() => {
    api
      .server()
      .then((info) => {
        setServer(info);
      })
      .catch(() => {
        // Keep last known server status on transient failure.
      });
  }, []);

  useEffect(() => {
    if (userId === null) return;
    refreshServer();
    const interval = window.setInterval(refreshServer, 30000);
    return () => {
      window.clearInterval(interval);
    };
  }, [userId, refreshServer]);

  useEffect(() => {
    if (userId === null) return;
    let cancelled = false;
    setChatLoading(true);
    api
      .chat()
      .then((res) => {
        if (!cancelled) setMessages(res.messages);
      })
      .catch(() => {
        // Chat will still accept live WS updates.
      })
      .finally(() => {
        if (!cancelled) setChatLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (userId === null || !token) return;

    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;
    let attempts = 0;

    const connect = () => {
      if (disposed) return;
      const wsUrl = getWsUrl(token);

      try {
        socket = new WebSocket(wsUrl);
      } catch {
        setWsConnected(false);
        return;
      }

      socket.onopen = () => {
        attempts = 0;
        if (!disposed) setWsConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as WsEvent;
          if (payload.type === 'chat' && payload.message) {
            setMessages((prev) => mergeChatMessage(prev, payload.message));
          } else if (payload.type === 'broadcast' && typeof payload.message === 'string') {
            notify(payload.message, 'broadcast');
          }
        } catch {
          // Ignore malformed WS frames.
        }
      };

      socket.onclose = () => {
        if (disposed) return;
        setWsConnected(false);
        const delay = Math.min(10000, 1200 * Math.pow(1.5, attempts));
        attempts += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      setWsConnected(false);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [userId, token, notify]);

  const handleToggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  const handleSelectPage = useCallback(
    (page: NavPage) => {
      setActivePage(page);
      setMobileMenuOpen(false);
      if (ECONOMY_PAGES.has(page)) {
        setMarketMode(page as MarketMode);
      }
      if (page === 'home' && userId !== null) {
        refreshServer();
      }
    },
    [userId, refreshServer],
  );

  const handleNavigateString = useCallback(
    (target: string) => {
      if (target === 'market') {
        handleSelectPage('marketplace');
        return;
      }
      if (target === 'rpg') {
        handleSelectPage('character');
        return;
      }
      if (target === 'social') {
        handleSelectPage('chat');
        return;
      }
      if (ALL_NAV_PAGES.has(target)) {
        handleSelectPage(target as NavPage);
      }
    },
    [handleSelectPage],
  );

  const handleMarketModeChange = useCallback((mode: MarketMode) => {
    setMarketMode(mode);
    if (ECONOMY_PAGES.has(mode as NavPage)) {
      setActivePage(mode as NavPage);
    }
  }, []);

  const handleSocialModeChange = useCallback(
    (mode: SocialMode) => {
      handleSelectPage(mode);
    },
    [handleSelectPage],
  );

  const handleAuthenticated = useCallback((nextToken: string, nextUser: User) => {
    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setActivePage('home');
  }, []);

  const handleCopyIp = useCallback(() => {
    const ip = server?.ip || 'mc.ice4legends.com';
    void copyToClipboard(ip).then((ok) => {
      if (!ok) {
        notify('Nu s-a putut copia adresa serverului.', 'error');
        return;
      }
      setCopiedIp(true);
      notify(`Adresă server copiată: ${ip}`);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedIp(false);
        copyTimerRef.current = null;
      }, 2200);
    });
  }, [server?.ip, notify]);

  const handleChatMessageAdded = useCallback((message: ChatMessage) => {
    setMessages((prev) => mergeChatMessage(prev, message));
  }, []);

  const handleOpenVaultFromHome = useCallback(() => {
    handleSelectPage('vault');
  }, [handleSelectPage]);

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0C0E12]">
        <BrandMark className="h-11 w-11" />
        <Loader2 className="h-4 w-4 animate-spin text-[#38BDF8]" />
      </div>
    );
  }

  if (!user || !token) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  const staff = isStaffRole(user.role);
  const currentPage: NavPage = activePage === 'admin' && !staff ? 'home' : activePage;
  const serverIp = server?.ip || 'mc.ice4legends.com';

  // Honest server status pill (NEVER fake online!)
  const integrationStatus =
    server?.integration?.status ?? bootstrap?.integration?.status ?? 'unconfigured';
  const serverConnected =
    integrationStatus === 'connected' && server?.online === true && server.playersOnline !== null;
  const statusPillLabel = serverConnected
    ? `${formatNumber(server.playersOnline)} Online`
    : server?.integration?.statusLabel ??
      bootstrap?.integration?.statusLabel ??
      'Server neconfigurat';
  const statusDotClass = serverConnected
    ? 'bg-emerald-400'
    : integrationStatus === 'disconnected'
      ? 'bg-rose-400'
      : integrationStatus === 'stale' || integrationStatus === 'syncing'
        ? 'bg-amber-400'
        : 'bg-[#64748B]';

  const renderSidebarNav = (collapsed: boolean) => (
    <div className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
      {NAV_GROUPS.map((group) => {
        const items = group.items.filter((item) => !item.staffOnly || staff);
        if (items.length === 0) return null;

        return (
          <div key={group.id}>
            {!collapsed ? (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B]">
                {group.label}
              </div>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-white/[0.07]" />
            )}

            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const active = currentPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPage(item.id)}
                    title={collapsed ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={`group relative flex w-full items-center rounded-xl transition-colors ${
                      collapsed ? 'h-10 justify-center px-0' : 'gap-2.5 px-2.5 py-2'
                    } ${
                      active
                        ? 'bg-[#1A1E28] text-[#F8FAFC]'
                        : 'text-[#94A3B8] hover:bg-[#13161D] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[#38BDF8]" />
                    )}
                    <Icon
                      className={`h-[17px] w-[17px] shrink-0 ${
                        active ? 'text-[#38BDF8]' : 'text-[#64748B] group-hover:text-[#CBD5E1]'
                      }`}
                    />
                    {!collapsed && (
                      <span className="truncate text-xs font-medium">{item.label}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0C0E12] text-[#F8FAFC]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        aria-label="Navigare principală"
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-white/[0.07] bg-[#0C0E12] transition-[width] duration-200 md:flex ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div
          className={`flex h-16 shrink-0 items-center border-b border-white/[0.07] ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelectPage('home')}
            className="flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-85"
            title="IceLegends SMP"
          >
            <BrandMark className="h-8 w-8 shrink-0" />
            {!sidebarCollapsed && (
              <div className="min-w-0 text-left">
                <p className="truncate font-display text-sm font-bold tracking-tight text-[#F8FAFC]">
                  IceLegends SMP
                </p>
                <p className="truncate font-mono text-[10px] text-[#64748B]">Portal RPG</p>
              </div>
            )}
          </button>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={handleToggleSidebar}
              aria-label="Restrânge meniul lateral"
              title="Restrânge meniul"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#13161D] text-[#94A3B8] transition-colors hover:border-white/[0.16] hover:text-[#F8FAFC]"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {renderSidebarNav(sidebarCollapsed)}

        {/* Sidebar Footer: Collapse toggle (when collapsed) & WS status */}
        <div
          className={`flex shrink-0 items-center border-t border-white/[0.07] py-3 ${
            sidebarCollapsed ? 'flex-col gap-2.5 px-2' : 'justify-between px-4'
          }`}
        >
          <div
            className="flex items-center gap-2 text-[11px] text-[#94A3B8]"
            title={wsConnected ? 'Conexiune WebSocket activă' : 'Reconectare WebSocket...'}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                wsConnected ? 'bg-emerald-400' : 'bg-[#64748B]'
              }`}
            />
            {!sidebarCollapsed && (
              <span className="truncate">{wsConnected ? 'Live conectat' : 'Reconectare...'}</span>
            )}
          </div>

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={handleToggleSidebar}
              aria-label="Extinde meniul lateral"
              title="Extinde meniul"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#13161D] text-[#94A3B8] transition-colors hover:border-[#38BDF8]/40 hover:text-[#F8FAFC]"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Meniu navigare mobil"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[272px] max-w-[85vw] flex-col border-r border-white/[0.08] bg-[#0C0E12] shadow-2xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.07] px-4">
              <div className="flex items-center gap-2.5">
                <BrandMark className="h-8 w-8 shrink-0" />
                <div>
                  <p className="font-display text-sm font-bold text-[#F8FAFC]">IceLegends SMP</p>
                  <p className="font-mono text-[10px] text-[#64748B]">Portal RPG</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Închide meniul"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {renderSidebarNav(false)}

            <div className="border-t border-white/[0.07] px-4 py-3 text-[11px] text-[#94A3B8]">
              <button
                type="button"
                onClick={handleCopyIp}
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#13161D] px-3 py-2 font-mono text-xs text-[#E2E8F0]"
              >
                <span>{serverIp}</span>
                {copiedIp ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#64748B]" />
                )}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div
        className={`flex min-h-screen flex-col transition-[padding] duration-200 ${
          sidebarCollapsed ? 'md:pl-[72px]' : 'md:pl-[248px]'
        }`}
      >
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#0C0E12]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Deschide meniul"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#13161D] text-[#CBD5E1] hover:border-[#38BDF8]/40 md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <BrandMark className="h-7 w-7 shrink-0 md:hidden" />
            <span className="truncate font-display text-base font-semibold tracking-tight text-[#F8FAFC]">
              {PAGE_TITLES[currentPage]}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Copy Server IP */}
            <button
              type="button"
              onClick={handleCopyIp}
              className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-[#13161D] px-3.5 py-1.5 font-mono text-xs text-[#E2E8F0] transition-colors hover:border-white/[0.16] hover:bg-[#1A1E28] lg:inline-flex"
              title="Copiază adresa serverului"
            >
              <span>{serverIp}</span>
              {copiedIp ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#64748B]" />
              )}
            </button>

            {/* Honest Server Status Pill */}
            <div
              title={statusPillLabel}
              className="hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#13161D] px-3 py-1.5 text-xs text-[#CBD5E1] sm:inline-flex"
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass}`} />
              <span className="max-w-[150px] truncate font-medium">{statusPillLabel}</span>
            </div>

            {/* Wallet Galbeni Pill */}
            <button
              type="button"
              onClick={() => handleSelectPage('bank')}
              title="Deschide Banca & Portofelul"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#13161D] px-3 py-1.5 text-xs transition-colors hover:border-[#38BDF8]/35"
            >
              <Coins className="h-3.5 w-3.5 text-[#FBBF24]" />
              <span className="font-mono font-medium tabular-nums text-[#F8FAFC]">
                {formatGalbeni(user.coins)}
              </span>
            </button>

            {/* User Avatar & Logout */}
            <div className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#13161D] py-1 pl-1 pr-1.5 sm:pr-2">
              <button
                type="button"
                onClick={() => handleSelectPage('settings')}
                className="flex items-center gap-2"
                title="Setări cont"
              >
                <PlayerAvatar
                  username={user.minecraftName ?? user.username}
                  size={26}
                  className="rounded-full"
                />
                <span className="hidden max-w-[110px] truncate text-xs font-medium text-[#F8FAFC] xl:inline">
                  {user.username}
                </span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                title="Deconectare"
                aria-label="Deconectare"
                className="flex h-6 w-6 items-center justify-center rounded-full text-[#94A3B8] transition-colors hover:bg-[#1A1E28] hover:text-[#F8FAFC]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1220px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {/* GENERAL */}
          {currentPage === 'home' && (
            <HomeView
              user={user}
              server={server}
              copiedIp={copiedIp}
              onCopyIp={handleCopyIp}
              onUserUpdate={setUser}
              onOpenVault={handleOpenVaultFromHome}
              onNotify={notify}
              onNavigate={handleNavigateString}
            />
          )}

          {currentPage === 'character' && (
            <RpgView
              user={user}
              mode="character"
              onUserUpdate={setUser}
              onOpenVault={handleOpenVaultFromHome}
              onNotify={notify}
            />
          )}

          {currentPage === 'rewards' && (
            <RewardsCosmeticsView
              user={user}
              onUserUpdate={setUser}
              onNotify={notify}
              onNavigate={handleNavigateString}
            />
          )}

          {/* AVENTURĂ */}
          {currentPage === 'classes' && (
            <RpgView
              user={user}
              mode="classes"
              onUserUpdate={setUser}
              onOpenVault={handleOpenVaultFromHome}
              onNotify={notify}
            />
          )}

          {currentPage === 'skill-tree' && (
            <RpgView
              user={user}
              mode="skill-tree"
              onUserUpdate={setUser}
              onOpenVault={handleOpenVaultFromHome}
              onNotify={notify}
            />
          )}

          {currentPage === 'quests' && <QuestsView />}

          {currentPage === 'dungeons' && <DungeonsView user={user} onNotify={notify} />}

          {currentPage === 'bestiary' && <BestiaryView />}

          {currentPage === 'professions' && (
            <ProfessionsView user={user} onNavigate={handleNavigateString} />
          )}

          {currentPage === 'achievements' && <AchievementsView />}

          {/* ECONOMIE */}
          {ECONOMY_PAGES.has(currentPage) && (
            <MarketView
              user={user}
              mode={marketMode}
              onModeChange={handleMarketModeChange}
              onUserUpdate={setUser}
              onNotify={notify}
            />
          )}

          {/* COMUNITATE */}
          {SOCIAL_PAGES.has(currentPage) && (
            <SocialView
              user={user}
              mode={currentPage as SocialMode}
              onModeChange={handleSocialModeChange}
              messages={messages}
              chatLoading={chatLoading}
              wsConnected={wsConnected}
              onChatMessageAdded={handleChatMessageAdded}
              onUserUpdate={setUser}
              onNotify={notify}
            />
          )}

          {/* LUME */}
          {currentPage === 'map' && (
            <WorldMapView server={server} onNavigate={handleNavigateString} />
          )}

          {currentPage === 'territories' && (
            <TerritoriesView user={user} onNavigate={handleNavigateString} />
          )}

          {currentPage === 'graves' && <GravesView user={user} onNotify={notify} />}

          {currentPage === 'season' && (
            <SeasonView server={server} onNavigate={handleNavigateString} />
          )}

          {/* ADMINISTRARE */}
          {currentPage === 'admin' && staff && <AdminView user={user} onNotify={notify} />}

          {currentPage === 'settings' && (
            <SettingsView
              user={user}
              onUserUpdate={setUser}
              onLogout={clearLocalSession}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-md animate-panel-in md:bottom-6 md:right-6 ${
            toast.tone === 'error'
              ? 'border-red-400/25 bg-[#1C1416]/95 text-red-200'
              : toast.tone === 'broadcast'
                ? 'border-[#38BDF8]/35 bg-[#121923]/95 text-[#E0F2FE]'
                : 'border-white/[0.12] bg-[#13161D]/95 text-[#F8FAFC]'
          }`}
        >
          {toast.tone === 'broadcast' && <Radio className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />}
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 shrink-0 rounded p-0.5 text-[#94A3B8] hover:text-[#F8FAFC]"
            aria-label="Închide notificarea"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
