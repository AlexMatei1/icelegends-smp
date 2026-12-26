import { useEffect, useState } from 'react';
import {
  Snowflake, LayoutDashboard, Store, Flame, Users, ShieldAlert, LogOut, Gift, Coins, Sparkles,
} from 'lucide-react';
import { apiFetch, getToken, setToken, UserSummary } from './lib/api';
import { AuthPage } from './pages/AuthPage';
import { MarketPage } from './pages/MarketPage';
import { RpgPage } from './pages/RpgPage';
import { CommunityPage } from './pages/CommunityPage';
import { AdminPage } from './pages/AdminPage';

type Tab = 'hud' | 'market' | 'rpg' | 'community' | 'admin';

export default function App() {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>('hud');
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4000);
  }

  async function refreshUser() {
    try {
      const r = await apiFetch<{ user: UserSummary }>('/api/me');
      setUser(r.user);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    if (getToken()) refreshUser();
    else setChecking(false);
  }, []);

  async function claimDaily() {
    try {
      const r = await apiFetch<{ streak: number; rewardCoins: number }>('/api/courier/daily', { method: 'POST' });
      showToast(`Curierul Nordului: +${r.rewardCoins} coins (Streak Ziua ${r.streak})!`);
      refreshUser();
    } catch (e) {
      showToast((e as Error).message);
    }
  }

  async function logout() {
    try { await apiFetch('/api/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    setToken(null);
    setUser(null);
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-[#64DFDF]">
        Se încarcă Codex IceLegends...
      </div>
    );
  }

  if (!user) return <AuthPage onAuth={(u) => setUser(u)} />;

  const isStaff = ['helper', 'moderator', 'admin', 'owner'].includes(user.role);

  return (
    <div className="min-h-screen pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-cyan-400/15 bg-[#020810]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Snowflake className="h-6 w-6 text-[#64DFDF]" />
            <span className="font-display text-lg font-extrabold tracking-wide text-white">
              ICELEGENDS <span className="text-[#64DFDF]">v3</span>
            </span>
          </div>
          <nav className="hidden gap-1 md:flex">
            {[
              ['hud', 'Second-Screen HUD', LayoutDashboard],
              ['market', 'Piață & Bancă', Store],
              ['rpg', 'RPG & Arhonte', Flame],
              ['community', 'Comunitate', Users],
              ...(isStaff ? [['admin', 'Admin Center', ShieldAlert]] : []),
            ].map(([id, label, Icon]) => {
              const Comp = Icon as typeof LayoutDashboard;
              return (
                <button
                  key={id as string}
                  onClick={() => setTab(id as Tab)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    tab === id ? 'bg-[#64DFDF] text-[#020810]' : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Comp className="h-3.5 w-3.5" />
                  {label as string}
                </button>
              );
            })}
          </nav>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-xs font-bold text-white">{user.username}</div>
              <div className="text-[11px] font-semibold text-[#FFD580]">{user.coins.toLocaleString('ro-RO')} coins</div>
            </div>
            <button onClick={logout} className="ice-btn-ghost p-2" title="Deconectare">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-6">
        {tab === 'hud' && (
          <div className="space-y-6">
            {/* Hero Codex Card */}
            <div className="ice-card flex flex-col justify-between gap-4 p-6 md:flex-row md:items-center">
              <div className="flex items-center gap-4">
                <img
                  src={`https://crafatar.com/avatars/${user.uuid}?size=64&overlay`}
                  alt={user.username}
                  className="h-16 w-16 rounded-2xl border border-cyan-400/40 bg-slate-900"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="font-display text-2xl font-extrabold text-white">{user.username}</h1>
                    <span className="rounded-md bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-[#64DFDF]">{user.role}</span>
                  </div>
                  <p className="text-xs text-slate-400">{user.title} · Permis Sezon Lv.{user.seasonLevel} · Streak {user.dailyStreak} zile</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={claimDaily} className="ice-btn-primary">
                  <Gift className="h-4 w-4" /> Curierul Nordului
                </button>
                <button onClick={() => setTab('market')} className="ice-btn-ghost">
                  Seif /claim ({user.pendingVault})
                </button>
              </div>
            </div>

            {/* Key Stats */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="ice-card p-4">
                <div className="flex items-center gap-1.5 text-xs text-slate-400"><Sparkles className="h-3.5 w-3.5 text-[#64DFDF]" /> Puterea Legendei</div>
                <div className="mt-1 font-display text-2xl font-extrabold text-[#64DFDF]">{user.legendPower}</div>
              </div>
              <div className="ice-card p-4">
                <div className="flex items-center gap-1.5 text-xs text-slate-400"><Coins className="h-3.5 w-3.5 text-[#FFD580]" /> Avere Totală (Networth)</div>
                <div className="mt-1 font-display text-2xl font-extrabold text-[#FFD580]">{user.networth.toLocaleString('ro-RO')}</div>
              </div>
              <div className="ice-card p-4">
                <div className="text-xs text-slate-400">Portofel / Bancă</div>
                <div className="mt-1 font-display text-lg font-bold text-white">
                  {user.coins.toLocaleString('ro-RO')} <span className="text-xs text-slate-400">/ {user.bankBalance.toLocaleString('ro-RO')}</span>
                </div>
              </div>
              <div className="ice-card p-4">
                <div className="text-xs text-slate-400">Medie Elemente</div>
                <div className="mt-1 font-display text-2xl font-extrabold text-[#64FFDA]">Lv. {user.skillAverage}</div>
              </div>
            </div>

            {/* 5 Elements Mastery */}
            <div className="ice-card p-5">
              <h2 className="mb-4 font-display text-base font-bold text-white">Măiestria celor 5 Elemente</h2>
              <div className="grid gap-3 sm:grid-cols-5">
                {user.skills.map((s) => (
                  <div key={s.element} className="rounded-xl border border-cyan-400/15 bg-black/30 p-3 text-center">
                    <div className="text-xs font-bold uppercase text-[#64DFDF]">{s.element}</div>
                    <div className="mt-1 font-display text-2xl font-extrabold text-white">Lv.{s.level}</div>
                    <div className="text-[11px] text-slate-400">{s.xp} XP</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'market' && <MarketPage onRefreshUser={refreshUser} onToast={showToast} />}
        {tab === 'rpg' && <RpgPage onRefreshUser={refreshUser} onToast={showToast} />}
        {tab === 'community' && <CommunityPage onRefreshUser={refreshUser} onToast={showToast} />}
        {tab === 'admin' && isStaff && <AdminPage onToast={showToast} />}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex justify-around border-t border-cyan-400/15 bg-[#020810]/95 py-2 backdrop-blur md:hidden">
        {[
          ['hud', 'HUD', LayoutDashboard],
          ['market', 'Piață', Store],
          ['rpg', 'RPG', Flame],
          ['community', 'Social', Users],
          ...(isStaff ? [['admin', 'Admin', ShieldAlert]] : []),
        ].map(([id, label, Icon]) => {
          const Comp = Icon as typeof LayoutDashboard;
          return (
            <button
              key={id as string}
              onClick={() => setTab(id as Tab)}
              className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${tab === id ? 'text-[#64DFDF]' : 'text-slate-400'}`}
            >
              <Comp className="h-4 w-4" />
              {label as string}
            </button>
          );
        })}
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-16 right-4 z-50 rounded-xl border border-cyan-400/40 bg-[#071426] px-4 py-2.5 text-xs font-semibold text-white shadow-xl md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
