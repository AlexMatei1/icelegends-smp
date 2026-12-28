import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Home,
  Loader2,
  LogOut,
  Radio,
  Shield,
  ShoppingBag,
  Swords,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  copyToClipboard,
  formatNumber,
  getStoredToken,
  isStaffRole,
  setStoredToken,
  setUnauthorizedHandler,
  type ChatMessage,
  type ServerInfo,
  type User,
  type WsEvent,
} from './api';
import { AdminView } from './components/AdminView';
import { AuthView, BrandMark } from './components/AuthView';
import { HomeView } from './components/HomeView';
import { MarketView } from './components/MarketView';
import { PlayerAvatar } from './components/PlayerAvatar';
import { RpgView } from './components/RpgView';
import { SocialView } from './components/SocialView';

type NavTab = 'home' | 'rpg' | 'market' | 'social' | 'admin';

interface ToastState {
  id: number;
  message: string;
  tone: 'info' | 'error' | 'broadcast';
}

const TAB_TITLES: Record<NavTab, string> = {
  home: 'Acasă',
  rpg: 'RPG & Dungeons',
  market: 'Piață',
  social: 'Social',
  admin: 'Staff Console',
};

function mergeChatMessage(list: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  const incomingId = String(incoming.id);
  if (list.some((item) => String(item.id) === incomingId)) {
    return list;
  }
  return [...list.slice(-199), incoming];
}

export function App() {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState<boolean>(() => Boolean(getStoredToken()));

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [vaultOpen, setVaultOpen] = useState(false);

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
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, tone === 'broadcast' ? 6500 : 3600);
  }, []);

  const handleLogout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setMessages([]);
    setActiveTab('home');
    setVaultOpen(false);
    setWsConnected(false);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      const hadSession = hasActiveUserRef.current;
      handleLogout();
      if (hadSession) {
        notify('Sesiunea a expirat. Autentifică-te din nou.', 'error');
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [handleLogout, notify]);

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
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;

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

  const handleSelectTab = useCallback(
    (tab: NavTab) => {
      setActiveTab(tab);
      if (tab !== 'market') {
        setVaultOpen(false);
      }
      if (tab === 'home' && userId !== null) {
        refreshServer();
      }
    },
    [userId, refreshServer],
  );

  const handleAuthenticated = useCallback((nextToken: string, nextUser: User) => {
    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setActiveTab('home');
  }, []);

  const handleCopyIp = useCallback(() => {
    const ip = server?.ip || 'mc.ice4legends.com';
    void copyToClipboard(ip).then((ok) => {
      if (!ok) {
        notify('Nu s-a putut copia IP-ul.', 'error');
        return;
      }
      setCopiedIp(true);
      notify(`IP copiat: ${ip}`);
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
    setActiveTab('market');
    setVaultOpen(true);
  }, []);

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
  const currentTab: NavTab = activeTab === 'admin' && !staff ? 'home' : activeTab;

  const navItems: { id: NavTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Acasă', icon: Home },
    { id: 'rpg', label: 'RPG', icon: Swords },
    { id: 'market', label: 'Piață', icon: ShoppingBag },
    { id: 'social', label: 'Social', icon: Users },
    ...(staff ? [{ id: 'admin' as const, label: 'Admin', icon: Shield }] : []),
  ];

  const serverIp = server?.ip || 'mc.ice4legends.com';
  const onlineCount = server?.playersOnline ?? 0;

  return (
    <div className="min-h-screen bg-[#0C0E12] text-[#F8FAFC]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[72px] flex-col items-center justify-between border-r border-white/[0.07] bg-[#0C0E12] py-5 md:flex">
        <div className="flex flex-col items-center gap-6">
          <button
            type="button"
            onClick={() => handleSelectTab('home')}
            className="transition-opacity hover:opacity-85"
            aria-label="IceLegends SMP"
            title="IceLegends SMP"
          >
            <BrandMark className="h-9 w-9" />
          </button>

          <nav className="flex flex-col items-center gap-2" aria-label="Navigare principală">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`group relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                    active
                      ? 'bg-[#1A1E28] text-[#F8FAFC]'
                      : 'text-[#64748B] hover:bg-[#13161D] hover:text-[#CBD5E1]'
                  }`}
                >
                  {active && (
                    <span className="absolute -left-[14px] h-5 w-[3px] rounded-r-full bg-[#38BDF8]" />
                  )}
                  <Icon className={`h-[19px] w-[19px] ${active ? 'text-[#38BDF8]' : ''}`} />
                </button>
              );
            })}
          </nav>
        </div>

        <div
          className="flex h-8 w-8 items-center justify-center rounded-full"
          title={wsConnected ? 'Conexiune live activă' : 'Reconectare live...'}
        >
          <span
            className={`h-2 w-2 rounded-full transition-colors ${
              wsConnected ? 'bg-[#22C55E]' : 'bg-[#64748B]'
            }`}
          />
        </div>
      </aside>

      <div className="flex min-h-screen flex-col pb-20 md:pb-0 md:pl-[72px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/[0.07] bg-[#0C0E12]/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark className="h-8 w-8 shrink-0 md:hidden" />
            <span className="truncate font-display text-base font-semibold tracking-tight text-[#F8FAFC]">
              {TAB_TITLES[currentTab]}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={handleCopyIp}
              className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-[#13161D] px-3.5 py-1.5 font-mono text-xs text-[#E2E8F0] transition-colors hover:border-white/[0.16] hover:bg-[#1A1E28] sm:inline-flex"
              title="Copiază adresa serverului"
            >
              <span>{serverIp}</span>
              {copiedIp ? (
                <Check className="h-3.5 w-3.5 text-[#22C55E]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#64748B]" />
              )}
            </button>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#13161D] px-3 py-1.5 text-xs text-[#CBD5E1]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
              <span className="font-mono tabular-nums">{onlineCount}</span>
              <span className="hidden text-[#94A3B8] sm:inline">Online</span>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#13161D] px-3 py-1.5 text-xs">
              <Coins className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span className="font-mono font-medium tabular-nums text-[#F8FAFC]">
                {formatNumber(user.coins)}
              </span>
            </div>

            <div className="ml-0.5 flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#13161D] py-1 pl-1 pr-1.5 sm:pr-2">
              <PlayerAvatar username={user.username} size={26} className="rounded-full" />
              <span className="hidden max-w-[110px] truncate text-xs font-medium text-[#F8FAFC] lg:inline">
                {user.username}
              </span>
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

        <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {currentTab === 'home' && (
            <HomeView
              user={user}
              server={server}
              copiedIp={copiedIp}
              onCopyIp={handleCopyIp}
              onUserUpdate={setUser}
              onOpenVault={handleOpenVaultFromHome}
              onNotify={notify}
            />
          )}

          {currentTab === 'rpg' && (
            <RpgView
              user={user}
              onUserUpdate={setUser}
              onOpenVault={handleOpenVaultFromHome}
              onNotify={notify}
            />
          )}

          {currentTab === 'market' && (
            <MarketView
              user={user}
              vaultOpen={vaultOpen}
              onVaultOpenChange={setVaultOpen}
              onUserUpdate={setUser}
              onNotify={notify}
            />
          )}

          {currentTab === 'social' && (
            <SocialView
              user={user}
              messages={messages}
              chatLoading={chatLoading}
              wsConnected={wsConnected}
              onChatMessageAdded={handleChatMessageAdded}
              onUserUpdate={setUser}
              onNotify={notify}
            />
          )}

          {currentTab === 'admin' && staff && <AdminView onNotify={notify} />}
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-white/[0.08] bg-[#0C0E12]/95 px-2 py-2 backdrop-blur-md md:hidden"
        aria-label="Navigare mobilă"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:px-4 ${
                active ? 'text-[#38BDF8]' : 'text-[#64748B]'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`fixed bottom-20 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-md animate-panel-in md:bottom-6 md:right-6 ${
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
