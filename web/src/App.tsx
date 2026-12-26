import { useCallback, useEffect, useState } from 'react';
import {
  Coins,
  Compass,
  Gem,
  LogOut,
  Shield,
  Store,
  Swords,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { GuildCrest, RpgDivider, RpgFrame } from './components/RpgFrame';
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
      <div className="relative min-h-screen flex items-center justify-center bg-[#0B0F17]">
        <div className="frost-dust" aria-hidden="true" />
        <div className="relative z-10 flex flex-col items-center gap-4 px-6 text-center">
          <GuildCrest size="lg" className="rune-pulse" />
          <div className="w-48">
            <RpgDivider tone="gold" />
          </div>
          <p className="font-display text-sm font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
            Porțile Citadelei se deschid...
          </p>
          <p className="text-xs text-[#9EA8B8]">Se restabilește legătura cu IceLegends v4</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <div className="frost-dust" aria-hidden="true" />
        <AuthPage
          onAuthenticated={(loggedUser) => {
            setUser(loggedUser);
            pushToast('Bine ai venit!', `Bun găsit în Citadelă, ${loggedUser.displayName}!`, 'success');
          }}
        />
      </>
    );
  }

  const isStaff = hasMinRole(user.role, 'helper');
  const navItems: { id: MainTab; label: string; icon: typeof Compass }[] = [
    { id: 'hud', label: 'Erou', icon: Compass },
    { id: 'market', label: 'Târg', icon: Store },
    { id: 'rpg', label: 'RPG', icon: Swords },
    { id: 'community', label: 'Breaslă', icon: Users },
    ...(isStaff ? [{ id: 'admin' as const, label: 'Sfat', icon: Shield }] : []),
  ];

  return (
    <div className="relative min-h-screen pb-24 md:pb-12">
      <div className="frost-dust" aria-hidden="true" />

      {/* Ornate Nordic Citadel Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#7A5E1A]/75 bg-[#0D121D]/95 backdrop-blur-md shadow-[0_10px_28px_-10px_rgba(0,0,0,0.92),inset_0_-1px_0_rgba(212,175,55,0.28)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-7">
            <button
              type="button"
              onClick={() => setActiveTab('hud')}
              className="group flex items-center gap-3 text-left"
            >
              <GuildCrest size="sm" className="transition duration-200 group-hover:scale-105" />
              <div>
                <p className="font-display text-lg font-extrabold leading-none tracking-[0.14em] text-[#EAE6DC]">
                  ICE<span className="text-[#D4AF37]">LEGENDS</span>
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-display text-[9px] font-semibold uppercase tracking-[0.26em] text-[#9EA8B8]">
                  <span className="h-1 w-1 rotate-45 bg-[#7CC6FE]" aria-hidden="true" />
                  Citadela Nordului · IV
                </p>
              </div>
            </button>

            <nav className="hidden md:flex items-center gap-1" aria-label="Navigare principală">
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
                    className={`relative inline-flex items-center gap-2 px-4 py-2.5 font-display text-xs font-bold uppercase tracking-[0.14em] transition duration-150 ${
                      active
                        ? 'text-[#F3D58D]'
                        : 'text-[#9EA8B8] hover:text-[#EAE6DC]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        active ? 'text-[#D4AF37]' : 'text-[#6B7689]'
                      }`}
                    />
                    {item.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2 -bottom-[11px] flex flex-col items-center"
                      >
                        <span className="h-1.5 w-1.5 rotate-45 bg-[#F3D58D] shadow-[0_0_6px_rgba(212,175,55,0.65)]" />
                        <span className="mt-[-3.5px] h-[2px] w-full bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Forged Glaci / Shards Purse Plaque */}
            <div className="hidden sm:flex items-center divide-x divide-[#D4AF37]/20 rounded-[2px] border border-[#7A5E1A]/80 bg-[#0A0E16]/90 shadow-[inset_0_1px_4px_rgba(0,0,0,0.65)]">
              <div className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#F3D58D] num" title="Glaci în pungă">
                <Coins className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>{formatGlaci(user.glaci)}</span>
                <span className="font-display text-[10px] font-bold tracking-wider text-[#D4AF37]/75">
                  G
                </span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#CBE8FF] num" title="Shards de eveniment">
                <Gem className="h-3.5 w-3.5 text-[#7CC6FE]" />
                <span>{formatGlaci(user.shards)}</span>
              </div>
            </div>

            {/* Live Connection Rune Indicator */}
            <span
              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 font-display text-[10px] font-bold uppercase tracking-[0.12em] ${
                wsConnected
                  ? 'border-[#3FA37A]/45 bg-[#122620] text-[#7BD9B2]'
                  : 'border-[#C83E4D]/50 bg-[#291418] text-[#E36875]'
              }`}
              title={wsConnected ? 'Legătură Live activă' : 'Legătură Live întreruptă'}
            >
              <span
                className={`h-1.5 w-1.5 rotate-45 ${
                  wsConnected ? 'bg-[#3FA37A]' : 'bg-[#C83E4D]'
                }`}
                aria-hidden="true"
              />
              {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span className="hidden lg:inline">{wsConnected ? 'Live' : 'Offline'}</span>
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="rpg-btn-iron px-2.5 py-1.5 text-[11px]"
              title="Părăsește Citadela"
            >
              <LogOut className="h-3.5 w-3.5 text-[#C83E4D]" />
              <span className="hidden sm:inline">Ieșire</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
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

      {/* Mobile Bottom Tavern Bar */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[#7A5E1A]/85 bg-[#0D121D]/98 backdrop-blur-md shadow-[0_-10px_28px_rgba(0,0,0,0.8)] md:hidden"
        aria-label="Navigare mobilă"
      >
        <div className="flex items-stretch justify-around px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-1 flex-col items-center gap-1 py-2.5 font-display text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                  active ? 'text-[#F3D58D]' : 'text-[#9EA8B8]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 flex -translate-x-1/2 flex-col items-center"
                  >
                    <span className="h-[2px] w-10 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />
                    <span className="-mt-[3.5px] h-1.5 w-1.5 rotate-45 bg-[#F3D58D]" />
                  </span>
                )}
                <Icon className={`h-4 w-4 ${active ? 'text-[#D4AF37]' : 'text-[#6B7689]'}`} />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Live Decree Toast Stack */}
      <div className="fixed right-4 top-20 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2.5">
        {toasts.map((t) => (
          <RpgFrame
            key={t.id}
            tone={t.tone === 'error' ? 'crimson' : t.tone === 'success' ? 'gold' : 'frost'}
            className="flex items-start justify-between gap-2.5 p-3.5 text-xs"
          >
            <div className="min-w-0">
              <p
                className={`font-display text-xs font-bold uppercase tracking-wider ${
                  t.tone === 'error'
                    ? 'text-[#E36875]'
                    : t.tone === 'success'
                      ? 'text-[#F3D58D]'
                      : 'text-[#CBE8FF]'
                }`}
              >
                {t.title}
              </p>
              <p className="mt-1 text-[#EAE6DC]/90 leading-relaxed">{t.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="shrink-0 text-[#9EA8B8] transition hover:text-[#F3D58D]"
              aria-label="Închide notificarea"
            >
              <X className="h-4 w-4" />
            </button>
          </RpgFrame>
        ))}
      </div>
    </div>
  );
}

export default App;
