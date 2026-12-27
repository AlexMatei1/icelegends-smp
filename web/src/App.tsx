import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { LogOut, Wifi, WifiOff, X } from 'lucide-react';
import { CitadelMap, type CitadelDestination } from './components/CitadelMap';
import {
  McBookIcon,
  McCoinIcon,
  McCommandBlockIcon,
  McCompassIcon,
  McCrystalIcon,
  McEmeraldIcon,
  McLanternIcon,
  McPlayerHead,
  McSwordIcon,
} from './components/McIcons';
import { IceSlot, McHudStatusBars, OreButton } from './components/OreUi';
import { McCrest } from './components/RpgFrame';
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
import { RpgPage, type RpgSubTab } from './pages/RpgPage';
import type { UserSummary } from './types';

type MainTab = 'citadel' | 'hud' | 'market' | 'rpg' | 'community' | 'admin';

interface ToastItem {
  id: string;
  title: string;
  body: string;
  tone: 'info' | 'success' | 'error';
}

export function App() {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [activeTab, setActiveTab] = useState<MainTab>('citadel');
  const [marketInitialSubTab, setMarketInitialSubTab] = useState<MarketSubTab>('exchange');
  const [rpgInitialSubTab, setRpgInitialSubTab] = useState<RpgSubTab>('extractors');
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

  const isStaff = hasMinRole(user?.role, 'helper');

  // Hotbar keyboard shortcuts (1..6 & Esc) when not typing in a field
  useEffect(() => {
    if (!user) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === '1') {
        setActiveTab('citadel');
      } else if (e.key === '2') {
        setActiveTab('hud');
      } else if (e.key === '3') {
        setMarketInitialSubTab('exchange');
        setActiveTab('market');
      } else if (e.key === '4') {
        setRpgInitialSubTab('extractors');
        setActiveTab('rpg');
      } else if (e.key === '5') {
        setActiveTab('community');
      } else if (e.key === '6' && isStaff) {
        setActiveTab('admin');
      } else if (e.key === 'Escape' && activeTab !== 'citadel') {
        setActiveTab('citadel');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, isStaff, activeTab]);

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
    setActiveTab('citadel');
  }

  const handlePurseUpdated = useCallback((purseGlaci: number) => {
    setUser((prev) => (prev ? { ...prev, glaci: purseGlaci } : prev));
  }, []);

  const handleCitadelNavigate = useCallback((dest: CitadelDestination) => {
    if (dest.tab === 'market') {
      setMarketInitialSubTab(dest.subTab);
    }
    if (dest.tab === 'rpg' && dest.subTab) {
      setRpgInitialSubTab(dest.subTab);
    }
    setActiveTab(dest.tab);
  }, []);

  if (bootstrapping) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-[#0C0F16] px-4">
        <div className="mc-snow-layer" aria-hidden="true" />
        <div className="mc-window relative z-10 flex flex-col items-center gap-4 px-10 py-8 text-center">
          <McCrest className="h-14 w-14 mc-float" />
          <div>
            <p className="font-pixel text-sm font-bold text-[#55FFFF] mc-text-shadow">
              Se încarcă Citadela...
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">Se construiesc chunk-urile IceLegends v4</p>
          </div>
          <div className="mc-xp-track w-52">
            <div className="mc-xp-fill w-2/3 mc-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <div className="mc-snow-layer" aria-hidden="true" />
        <AuthPage
          onAuthenticated={(loggedUser) => {
            setUser(loggedUser);
            setActiveTab('citadel');
            pushToast('Bine ai venit!', `Bun găsit în Citadelă, ${loggedUser.displayName}!`, 'success');
          }}
        />
      </>
    );
  }

  const hotbarItems: {
    id: MainTab;
    keyNum: string;
    label: string;
    icon: ReactNode;
  }[] = [
    { id: 'citadel', keyNum: '1', label: 'Citadela', icon: <McCompassIcon className="h-6 w-6 sm:h-7 sm:w-7" /> },
    { id: 'hud', keyNum: '2', label: 'Codex', icon: <McBookIcon className="h-6 w-6 sm:h-7 sm:w-7" /> },
    { id: 'market', keyNum: '3', label: 'Piață', icon: <McEmeraldIcon className="h-6 w-6 sm:h-7 sm:w-7" /> },
    { id: 'rpg', keyNum: '4', label: 'RPG', icon: <McSwordIcon className="h-6 w-6 sm:h-7 sm:w-7" /> },
    { id: 'community', keyNum: '5', label: 'Social', icon: <McLanternIcon className="h-6 w-6 sm:h-7 sm:w-7" /> },
    ...(isStaff
      ? [
          {
            id: 'admin' as const,
            keyNum: '6',
            label: 'Admin',
            icon: <McCommandBlockIcon className="h-6 w-6 sm:h-7 sm:w-7" />,
          },
        ]
      : []),
  ];

  return (
    <div className="relative min-h-screen pb-40 sm:pb-44">
      <div className="mc-snow-layer" aria-hidden="true" />

      {/* Compact Top GUI Header when NOT on Citadel Map */}
      {activeTab !== 'citadel' && (
        <header className="sticky top-0 z-30 border-b-[3px] border-[#090B10] bg-[#161922] shadow-[inset_0_-2px_0_#2F3647,0_4px_0_rgba(0,0,0,0.6)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-3 py-2 sm:px-6">
            <div className="flex items-center gap-2.5">
              <OreButton
                variant="ice"
                size="sm"
                onClick={() => setActiveTab('citadel')}
                className="text-[10px] sm:text-xs"
              >
                <X className="h-3.5 w-3.5" />
                Înapoi la Citadelă
              </OreButton>
              <button
                type="button"
                onClick={() => setActiveTab('citadel')}
                className="hidden sm:flex items-center gap-2 pl-1"
              >
                <McCrest className="h-7 w-7" />
                <span className="font-pixel text-sm font-bold text-white mc-text-shadow-sm">
                  ICE<span className="text-[#55FFFF]">LEGENDS</span>
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="mc-panel-inset hidden sm:flex items-center gap-3 px-2.5 py-1">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#FFFF55] num">
                  <McCoinIcon className="h-4 w-4" />
                  {formatGlaci(user.glaci)} <span className="font-pixel text-[9px] text-[#FFAA00]">G</span>
                </span>
                <span className="h-3.5 w-[2px] bg-[#2D3548]" aria-hidden="true" />
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#55FFFF] num">
                  <McCrystalIcon className="h-4 w-4" />
                  {formatGlaci(user.shards)}
                </span>
              </div>

              <span
                className={`inline-flex items-center gap-1 border-2 border-[#090B10] px-2 py-1 font-pixel text-[9px] font-bold uppercase ${
                  wsConnected ? 'bg-[#0F2A1A] text-[#55FF55]' : 'bg-[#2C1216] text-[#FF5555]'
                }`}
              >
                {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                <span className="hidden md:inline">{wsConnected ? 'LIVE' : 'OFF'}</span>
              </span>

              <button
                type="button"
                onClick={() => setActiveTab('hud')}
                className="hidden md:flex items-center"
                title={user.displayName}
              >
                <McPlayerHead username={user.username} avatarUrl={user.avatarUrl} size={30} />
              </button>

              <OreButton
                variant="stone"
                size="sm"
                onClick={handleLogout}
                title="Ieșire"
                aria-label="Ieșire"
              >
                <LogOut className="h-3.5 w-3.5 text-[#FF5555]" />
              </OreButton>
            </div>
          </div>
        </header>
      )}

      {/* Main Content Area */}
      <main
        className={`relative z-10 mx-auto max-w-7xl px-3 sm:px-6 ${
          activeTab === 'citadel' ? 'pt-3 sm:pt-4' : 'pt-5 sm:pt-6'
        }`}
      >
        {activeTab === 'citadel' && (
          <CitadelMap
            user={user}
            isStaff={isStaff}
            wsConnected={wsConnected}
            onNavigate={handleCitadelNavigate}
            onUserUpdated={setUser}
            onLogout={handleLogout}
            onToast={pushToast}
          />
        )}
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
          <RpgPage
            initialSubTab={rpgInitialSubTab}
            onPurseUpdated={handlePurseUpdated}
            onToast={pushToast}
          />
        )}
        {activeTab === 'community' && (
          <CommunityPage user={user} onUserUpdated={setUser} onToast={pushToast} />
        )}
        {activeTab === 'admin' && isStaff && <AdminPage user={user} onToast={pushToast} />}
      </main>

      {/* Fixed Authentic Minecraft Survival Status Bars + XP Bar + IceSlot Hotbar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center px-2 pb-2.5 sm:pb-3">
        <McHudStatusBars
          level={user.level}
          xp={user.xp}
          xpNext={user.xpNext}
          streakDays={user.streakDays}
          muted={Boolean(user.mutedUntil)}
          banned={Boolean(user.bannedUntil)}
          className="pointer-events-auto mb-1.5"
        />

        {/* IceSlot Hotbar */}
        <nav className="mc-hotbar pointer-events-auto gap-1" aria-label="Hotbar principal">
          {hotbarItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <IceSlot
                key={item.id}
                size="custom"
                hotkey={item.keyNum}
                item={item.icon}
                label={item.label}
                labelActive={active}
                selected={active}
                glint={active}
                rarity={active ? 'frost' : undefined}
                onClick={() => {
                  if (item.id === 'market') setMarketInitialSubTab('exchange');
                  if (item.id === 'rpg') setRpgInitialSubTab('extractors');
                  setActiveTab(item.id);
                }}
                className="h-14 w-[52px] sm:h-[62px] sm:w-[74px]"
                ariaLabel={`${item.label} [${item.keyNum}]`}
                ariaCurrent={active ? 'page' : undefined}
                title={`${item.label} [${item.keyNum}]`}
              />
            );
          })}
        </nav>
      </div>

      {/* Authentic Minecraft Advancement Toast Stack */}
      <div className="fixed right-3 top-16 z-50 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2">
        {toasts.map((t) => {
          const borderAccent =
            t.tone === 'error'
              ? 'border-[#FF5555]'
              : t.tone === 'success'
                ? 'border-[#55FF55]'
                : 'border-[#55FFFF]';
          const titleColor =
            t.tone === 'error'
              ? 'text-[#FF5555]'
              : t.tone === 'success'
                ? 'text-[#FFFF55]'
                : 'text-[#55FFFF]';

          return (
            <div
              key={t.id}
              className={`mc-window flex items-start gap-2.5 border-2 p-3 ${borderAccent}`}
            >
              <div className="mc-slot flex h-9 w-9 shrink-0 items-center justify-center">
                {t.tone === 'error' ? (
                  <McCommandBlockIcon className="h-6 w-6" />
                ) : t.tone === 'success' ? (
                  <McEmeraldIcon className="h-6 w-6" />
                ) : (
                  <McCrystalIcon className="h-6 w-6" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className={`font-pixel text-[10px] font-bold uppercase mc-text-shadow-sm ${titleColor}`}>
                  {t.title}
                </p>
                <p className="mt-0.5 text-xs leading-snug text-[#F1F5F9]">{t.body}</p>
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="shrink-0 text-[#94A3B8] hover:text-white"
                aria-label="Închide notificarea"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default App;
