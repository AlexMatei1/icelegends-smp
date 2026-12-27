import { useState } from 'react';
import {
  Activity,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Gift,
  Loader2,
  Package,
  Shield,
} from 'lucide-react';
import {
  api,
  ApiError,
  formatNumber,
  formatRelativeTime,
  getRoleMeta,
  type ServerInfo,
  type User,
} from '../api';
import { PlayerAvatar, PlayerBust } from './PlayerAvatar';

interface HomeViewProps {
  user: User;
  server: ServerInfo | null;
  copiedIp: boolean;
  onCopyIp: () => void;
  onUserUpdate: (user: User) => void;
  onOpenVault: () => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function HomeView({
  user,
  server,
  copiedIp,
  onCopyIp,
  onUserUpdate,
  onOpenVault,
  onNotify,
}: HomeViewProps) {
  const [claimingDaily, setClaimingDaily] = useState(false);

  const serverIp = server?.ip || 'mc.ice4legends.com';
  const serverVersion = server?.version || 'Paper 26.1.2';
  const serverOnline = server ? server.online : true;
  const playersOnline = server?.playersOnline ?? 0;
  const maxPlayers = server?.maxPlayers ?? 100;
  const tps = server ? server.tps.toFixed(1) : '20.0';
  const activities = server?.recentActivity ?? [];

  const roleMeta = getRoleMeta(user.role);
  const xpIntoLevel = user.xp % 1000;
  const xpProgress =
    user.xp > 0 && xpIntoLevel === 0 ? 100 : Math.min(100, Math.round((xpIntoLevel / 1000) * 100));

  async function handleClaimDaily() {
    if (user.dailyClaimed || claimingDaily) return;
    setClaimingDaily(true);
    try {
      const response = await api.claimDaily();
      onUserUpdate(response.user);
      onNotify(`Ai revendicat recompensa zilnică: +${formatNumber(response.reward)} coins.`);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut revendica recompensa zilnică.',
        'error',
      );
    } finally {
      setClaimingDaily(false);
    }
  }

  return (
    <div className="space-y-6 animate-panel-in">
      <section className="relative min-h-[268px] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0F131A]">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(600px circle at 82% 20%, rgba(56, 189, 248, 0.11), transparent 62%), linear-gradient(135deg, rgba(19, 22, 29, 0.96) 0%, rgba(12, 16, 23, 0.98) 100%)',
          }}
        />

        <svg
          viewBox="0 0 1200 320"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-full w-full"
          aria-hidden="true"
        >
          <path
            d="M0 320V220L155 150L310 210L490 126L680 198L855 112L1045 182L1200 138V320H0Z"
            fill="rgba(56, 189, 248, 0.032)"
          />
          <path
            d="M0 320V248L190 186L365 234L565 158L745 224L955 148L1115 204L1200 176V320H0Z"
            fill="rgba(255, 255, 255, 0.024)"
          />
          <path
            d="M0 320V272L240 232L465 268L700 222L920 258L1200 218V320H0Z"
            fill="rgba(12, 14, 18, 0.55)"
          />
        </svg>

        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.12] to-transparent" />

        <div className="relative z-10 flex min-h-[268px] items-center justify-between gap-8 px-6 py-8 sm:px-10 sm:py-10">
          <div className="max-w-xl">
            <div className="mb-4 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-white/[0.08] bg-[#0C0E12]/60 px-3.5 py-1.5 text-xs text-[#94A3B8] backdrop-blur-sm">
              <span className="inline-flex items-center gap-1.5 text-[#F8FAFC]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    serverOnline ? 'bg-[#22C55E]' : 'bg-[#64748B]'
                  }`}
                />
                {serverOnline ? 'Online' : 'Offline'}
              </span>
              <span className="text-white/[0.15]">·</span>
              <span className="font-mono">{serverVersion}</span>
              <span className="text-white/[0.15]">·</span>
              <span className="font-mono tabular-nums">
                {playersOnline}/{maxPlayers}
              </span>
              <span className="hidden text-white/[0.15] sm:inline">·</span>
              <span className="hidden font-mono tabular-nums sm:inline">{tps} TPS</span>
            </div>

            <h1 className="font-display text-3xl font-bold tracking-[-0.03em] text-[#F8FAFC] sm:text-5xl">
              {server?.name ? server.name.toUpperCase() : 'ICELEGENDS SMP'}
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#94A3B8] sm:text-[15px]">
              Survival modern fără zgomot vizual. Economie între jucători, seif instant în joc și
              clanuri active.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onCopyIp}
                className="inline-flex items-center gap-2.5 rounded-xl bg-[#F8FAFC] px-5 py-3 text-xs font-semibold tracking-wide text-[#0C0E12] transition-colors hover:bg-[#E2E8F0] sm:text-sm"
              >
                {copiedIp ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>IP COPIAT · </span>
                    <span className="font-mono font-semibold">{serverIp}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>COPIAZĂ IP · </span>
                    <span className="font-mono font-semibold">{serverIp}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleClaimDaily}
                disabled={user.dailyClaimed || claimingDaily}
                className={`inline-flex items-center gap-2 rounded-xl border px-5 py-3 text-xs font-semibold tracking-wide transition-colors sm:text-sm ${
                  user.dailyClaimed
                    ? 'border-white/[0.08] bg-white/[0.04] text-[#64748B] cursor-default'
                    : 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#7DD3FC] hover:bg-[#38BDF8]/20'
                }`}
              >
                {claimingDaily ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : user.dailyClaimed ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Gift className="h-4 w-4" />
                )}
                <span>
                  {user.dailyClaimed ? 'DAILY REVENDICAT' : 'REVENDICĂ DAILY (+500)'}
                </span>
              </button>
            </div>
          </div>

          <div className="relative hidden shrink-0 items-end justify-center self-end pr-4 md:flex">
            <div className="pointer-events-none absolute -bottom-2 h-6 w-28 rounded-full bg-[#38BDF8]/10 blur-xl" />
            <PlayerBust username={user.username} />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="surface-panel rounded-2xl p-6 lg:col-span-5">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">Profilul tău</h2>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${roleMeta.className}`}
            >
              {roleMeta.label}
            </span>
          </div>

          <div className="mb-6 flex items-center gap-3.5">
            <PlayerAvatar username={user.username} size={46} className="rounded-xl" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate font-display text-lg font-semibold text-[#F8FAFC]">
                  {user.username}
                </p>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    user.online ? 'bg-[#22C55E]' : 'bg-[#64748B]/70'
                  }`}
                  title={user.online ? 'Online în joc' : 'Offline în joc'}
                />
              </div>
              <p className="text-xs text-[#94A3B8]">
                {user.online ? 'Conectat pe server' : 'Offline în Minecraft'}
              </p>
            </div>
          </div>

          <div className="mb-6">
            <div className="mb-2 flex items-baseline justify-between text-xs">
              <span className="font-medium text-[#F8FAFC]">
                Nivel <span className="font-mono tabular-nums">{user.level}</span>
              </span>
              <span className="font-mono tabular-nums text-[#94A3B8]">
                {formatNumber(user.xp)} XP ({xpProgress}%)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[#0C0E12]">
              <div
                className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
                style={{ width: `${Math.max(4, xpProgress)}%` }}
              />
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="flex items-center gap-2.5 text-[#94A3B8]">
                <Coins className="h-4 w-4 text-[#64748B]" />
                Balanță
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#F8FAFC]">
                {formatNumber(user.coins)} <span className="text-xs font-normal text-[#94A3B8]">coins</span>
              </span>
            </div>

            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="flex items-center gap-2.5 text-[#94A3B8]">
                <Shield className="h-4 w-4 text-[#64748B]" />
                Clan
              </span>
              <span className="font-medium text-[#F8FAFC]">
                {user.clanName ?? <span className="text-[#64748B]">Fără clan</span>}
              </span>
            </div>

            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="flex items-center gap-2.5 text-[#94A3B8]">
                <Clock className="h-4 w-4 text-[#64748B]" />
                Timp jucat
              </span>
              <span className="font-mono tabular-nums text-[#F8FAFC]">
                {user.playtimeHours} <span className="text-xs text-[#94A3B8]">ore</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenVault}
            className={`mt-4 flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
              user.vaultCount > 0
                ? 'border-[#38BDF8]/30 bg-[#38BDF8]/10 hover:bg-[#38BDF8]/15'
                : 'border-white/[0.07] bg-[#0C0E12]/60 hover:bg-[#1A1E28]'
            }`}
          >
            <div className="flex items-center gap-3">
              <Package
                className={`h-4 w-4 ${user.vaultCount > 0 ? 'text-[#38BDF8]' : 'text-[#64748B]'}`}
              />
              <div>
                <p className="text-sm font-medium text-[#F8FAFC]">Seif /claim</p>
                <p className="text-xs text-[#94A3B8]">
                  {user.vaultCount > 0
                    ? `${user.vaultCount} ${user.vaultCount === 1 ? 'item pregătit' : 'iteme pregătite'} pentru livrare`
                    : 'Niciun item în așteptare'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#64748B]" />
          </button>
        </section>

        <section className="surface-panel flex flex-col rounded-2xl p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Activity className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Activitate Live
              </h2>
            </div>
            <span className="text-xs text-[#64748B]">Actualizat automat</span>
          </div>

          {activities.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] py-14 text-center">
              <Activity className="mb-2.5 h-5 w-5 text-[#64748B]" />
              <p className="text-sm text-[#94A3B8]">Încă nu există evenimente recente.</p>
              <p className="mt-1 text-xs text-[#64748B]">
                Achizițiile, clanurile și recompensele apar aici.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {activities.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-start justify-between gap-4 py-3.5 first:pt-1 last:pb-1"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]/70" />
                    <p className="text-sm leading-relaxed text-[#E2E8F0]">{entry.text}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#64748B]">
                    {formatRelativeTime(entry.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
