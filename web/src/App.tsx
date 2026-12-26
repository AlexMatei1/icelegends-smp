import { useCallback, useEffect, useState } from 'react';
import {
  Compass,
  LogOut,
  Shield,
  Snowflake,
  Store,
  Swords,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  api,
  clearTokens,
  formatGlaci,
  getAccessToken,
  getRefreshToken,
  hasMinRole,
  liveSocket,
} from './lib/api';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { CommunityPage } from './pages/CommunityPage';
import { HudPage } from './pages/HudPage';
import { MarketPage, type MarketSubTab } from './pages/MarketPage';
import { RpgPage } from './pages/RpgPage';
import type { UserSummary } from './types';

type MainTab = 'hud' | 'market' | 'rpg' | 'community' | 'admin';

interface ToastItem {
  id: string;
  title: string;
  body: string;
  tone: 'info' | 'success' | 'error';
}

export function App() {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [activeTab, setActiveTab] = useState<MainTab>('hud');
  const [marketInitialSubTab, setMarketInitialSubTab] = useState<MarketSubTab>('exchange');
  const [wsConnected, setWsConnected] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (title: string, body: string, tone: 'info' | 'success' | 'error' = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, title, body, tone }, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5500);
    },
    [],
  );

  // Bootstrap session
  useEffect(() => {
    let active = true;
    async function init() {
      if (!getAccessToken() && !getRefreshToken()) {
        setBootstrapping(false);
        return;
      }
      try {
        const res = await api.getMe();
        if (active) setUser(res.user);
      } catch {
        clearTokens();
        if (active) setUser(null);
      } finally {
        if (active) setBootstrapping(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  // Live WebSocket lifecycle & global toast notifications
  useEffect(() => {
    if (!user) {
      liveSocket.disconnect();
      return;
    }

    liveSocket.connect();
    const offStatus = liveSocket.onStatus(setWsConnected);
    const offNotif = liveSocket.on('notification', (n) => {
      pushToast(n.title, n.body, 'info');
    });
    const offEvent = liveSocket.on('event_launched', ({ event }) => {
      pushToast(
        `Eveniment Live (${event.multiplier}x)`,
        `${event.title} — ${event.description}`,
        'success',
      );
    });
    const offSold = liveSocket.on('auction_sold', (data) => {
      if (data.status === 'sold' && data.winnerUsername) {
        pushToast(
          'Licitație Finalizată',
          `${data.itemName} câștigat de ${data.winnerUsername} pentru ${formatGlaci(data.finalPrice)} G.`,
          'info',
        );
      }
    });

    return () => {
      offStatus();
      offNotif();
      offEvent();
      offSold();
    };
  }, [user, pushToast]);

  async function handleLogout() {
    const rt = getRefreshToken() ?? undefined;
    try {
      await api.logout(rt);
    } catch {
      // ignore network error on logout
    }
    clearTokens();
    liveSocket.disconnect();
    setUser(null);
    setActiveTab('hud');
  }

  const handlePurseUpdated = useCallback((purseGlaci: number) => {
    setUser((prev) => (prev ? { ...prev, glaci: purseGlaci } : prev));
  }, []);

  if (bootstrapping) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Snowflake className="h-10 w-10 animate-spin text-[#64DFDF]" />
          <p className="text-sm text-[#94A3B8]">Se conectează la IceLegends v4...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        onAuthenticated={(loggedUser) => {
          setUser(loggedUser);
          pushToast('Bine ai venit!', `Salut, ${loggedUser.displayName}!`, 'success');
        }}
      />
    );
  }

  const isStaff = hasMinRole(user.role, 'helper');
  const navItems: { id: MainTab; label: string; icon: typeof Compass }[] = [
    { id: 'hud', label: 'HUD', icon: Compass },
    { id: 'market', label: 'Piață', icon: Store },
    { id: 'rpg', label: 'RPG', icon: Swords },
    { id: 'community', label: 'Comunitate', icon: Users },
    ...(isStaff ? [{ id: 'admin' as const, label: 'Admin', icon: Shield }] : []),
  ];

  return (
    <div className="min-h-screen pb-20 md:pb-10">
      {/* Desktop Topbar */}
      <header className="sticky top-0 z-30 border-b border-[#64DFDF]/15 bg-[#020810]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('hud')}
              className="flex items-center gap-2.5 text-left"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#64DFDF]/40 bg-[#071426] shadow-aurora">
                <Snowflake className="h-5 w-5 text-[#64DFDF]" />
              </div>
              <div>
                <p className="font-display text-base font-extrabold leading-none text-white">
                  IceLegends <span className="text-[#64DFDF]">v4</span>
                </p>
                <p className="mt-0.5 text-[10px] uppercase tracking-widest text-[#94A3B8]">
                  SMP RPG Panel
                </p>
              </div>
            </button>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'market') setMarketInitialSubTab('exchange');
                      setActiveTab(item.id);
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                      active
                        ? 'bg-[#64DFDF]/15 text-[#64DFDF] border border-[#64DFDF]/40'
                        : 'text-[#94A3B8] hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 rounded-xl border border-[#FFD580]/25 bg-[#071426]/90 px-3 py-1.5 text-xs font-semibold text-[#FFD580] num">
              {formatGlaci(user.glaci)} G
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                wsConnected
                  ? 'border-[#64FFDA]/35 bg-[#64FFDA]/10 text-[#64FFDA]'
                  : 'border-[#FF5E7E]/35 bg-[#FF5E7E]/10 text-[#FF5E7E]'
              }`}
              title={wsConnected ? 'WebSocket Live Conectat' : 'WebSocket Deconectat'}
            >
              {wsConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{wsConnected ? 'Live' : 'Offline'}</span>
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="btn-ghost px-2.5 py-1.5 text-xs"
              title="Deconectare"
            >
              <LogOut className="h-4 w-4 text-[#FF5E7E]" />
              <span className="hidden sm:inline">Ieșire</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'hud' && (
          <HudPage
            user={user}
            onUserUpdated={setUser}
            onNavigateVault={() => {
              setMarketInitialSubTab('vault');
              setActiveTab('market');
            }}
            onToast={pushToast}
          />
        )}
        {activeTab === 'market' && (
          <MarketPage
            user={user}
            initialSubTab={marketInitialSubTab}
            onPurseUpdated={handlePurseUpdated}
            onToast={pushToast}
          />
        )}
        {activeTab === 'rpg' && (
          <RpgPage onPurseUpdated={handlePurseUpdated} onToast={pushToast} />
        )}
        {activeTab === 'community' && (
          <CommunityPage user={user} onUserUpdated={setUser} onToast={pushToast} />
        )}
        {activeTab === 'admin' && isStaff && <AdminPage user={user} onToast={pushToast} />}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-[#64DFDF]/20 bg-[#020810]/95 backdrop-blur-xl md:hidden">
        <div className="flex items-center justify-around px-2 py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                  active ? 'text-[#64DFDF]' : 'text-[#94A3B8]'
                }`}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Live Toast Stack */}
      <div className="fixed right-4 top-16 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`glass-card flex items-start justify-between gap-2 p-3.5 text-xs ${
              t.tone === 'error'
                ? 'border-[#FF5E7E]/50'
                : t.tone === 'success'
                  ? 'border-[#64FFDA]/50'
                  : 'border-[#64DFDF]/40'
            }`}
          >
            <div>
              <p className="font-semibold text-white">{t.title}</p>
              <p className="mt-0.5 text-[#94A3B8]">{t.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-[#94A3B8] hover:text-white"
              aria-label="Închide notificarea"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
