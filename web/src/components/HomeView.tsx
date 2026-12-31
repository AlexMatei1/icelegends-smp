import { useEffect, useState } from 'react';
import {
  Activity,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  Flame,
  Gift,
  Landmark,
  Layers,
  Loader2,
  Package,
  ScrollText,
  Server,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  api,
  ApiError,
  getRoleMeta,
  getRpgClassLabel,
  type DeliveryItem,
  type QuestDef,
  type ServerInfo,
  type User,
} from '../api';
import {
  formatDateRo,
  formatGalbeni,
  formatNumber,
  formatRelativeTimeRo,
} from '../utils/format';
import { PlayerAvatar, PlayerBust } from './PlayerAvatar';
import { IntegrationBanner, IntegrationStatusBadge } from './shared/IntegrationBanner';

export interface HomeViewProps {
  user: User;
  server: ServerInfo | null;
  copiedIp: boolean;
  onCopyIp: () => void;
  onUserUpdate: (user: User) => void;
  onOpenVault: () => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
  onNavigate?: (page: string) => void;
}

const XP_PER_LEVEL = 500;

export function HomeView({
  user,
  server,
  copiedIp,
  onCopyIp,
  onUserUpdate,
  onOpenVault,
  onNotify,
  onNavigate,
}: HomeViewProps) {
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [quests, setQuests] = useState<QuestDef[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryItem[]>([]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.quests(), api.deliveries()]).then(([qRes, dRes]) => {
      if (!active) return;
      if (qRes.status === 'fulfilled') {
        setQuests(qRes.value.quests);
      }
      if (dRes.status === 'fulfilled') {
        setDeliveries(dRes.value.deliveries);
      }
    });
    return () => {
      active = false;
    };
  }, [user.id]);

  const serverIp = server?.ip || 'mc.ice4legends.com';
  const integrationStatus = server?.integration?.status ?? 'unconfigured';
  const integrationConnected = integrationStatus === 'connected';
  const economyEnabled = server?.integration?.capabilities?.economy ?? false;

  const playersDisplay =
    server?.playersOnline !== null && server?.playersOnline !== undefined
      ? server.maxPlayers !== null && server.maxPlayers !== undefined
        ? `${formatNumber(server.playersOnline)} / ${formatNumber(server.maxPlayers)}`
        : formatNumber(server.playersOnline)
      : '—';

  const versionDisplay = server?.version ?? '—';
  const tpsDisplay =
    server?.tps !== null && server?.tps !== undefined ? server.tps.toFixed(1) : '—';
  const msptDisplay =
    server?.mspt !== null && server?.mspt !== undefined ? `${server.mspt.toFixed(1)} ms` : '—';

  const activities = server?.recentActivity ?? [];
  const activeEvents = server?.activeEvents ?? [];
  const leaderboard = server?.leaderboard ?? [];
  const season = server?.season ?? null;

  const seasonName =
    season && typeof season.name === 'string' && season.name.trim()
      ? season.name
      : season && typeof season.number === 'number'
        ? `Sezonul ${season.number}`
        : null;
  const seasonProgress =
    season && typeof season.progressPct === 'number' && Number.isFinite(season.progressPct)
      ? Math.max(0, Math.min(100, Math.round(season.progressPct)))
      : null;

  const roleMeta = getRoleMeta(user.role);
  const classNameRo = getRpgClassLabel(user.rpgClass);
  const xpIntoLevel = user.xp % XP_PER_LEVEL;
  const xpProgress =
    user.xp > 0 && xpIntoLevel === 0
      ? 100
      : Math.min(100, Math.round((xpIntoLevel / XP_PER_LEVEL) * 100));

  const dailyWeeklyQuests = quests.filter(
    (q) => q.category === 'daily' || q.category === 'weekly',
  );
  const pendingDeliveries = deliveries.filter(
    (d) => d.status === 'pending' || d.status === 'queued',
  );
  const totalPendingItems =
    pendingDeliveries.reduce((sum, item) => sum + item.quantity, 0) + user.vaultCount;

  async function handleClaimDaily() {
    if (user.dailyClaimed || claimingDaily || !economyEnabled) return;
    setClaimingDaily(true);
    try {
      const response = await api.claimDaily();
      if (response.user) {
        onUserUpdate(response.user);
      }
      onNotify(
        response.message ??
          (response.reward
            ? `Ai revendicat recompensa zilnică: +${formatGalbeni(response.reward)}.`
            : 'Cererea pentru recompensa zilnică a fost trimisă către IceLegendsCore.'),
      );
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
      {/* Integration banner whenever server is not connected */}
      {!integrationConnected && (
        <IntegrationBanner
          status={integrationStatus}
          lastSyncedAt={server?.integration?.lastHeartbeatAt}
          title={
            integrationStatus === 'unconfigured'
              ? 'Server Minecraft neconfigurat — așteptăm conexiunea IceLegendsCore'
              : server?.integration?.statusLabel
          }
          description="Valorile live ale serverului (jucători online, TPS, MSPT, versiune) vor apărea automat imediat ce pluginul IceLegendsCore transmite telemetrie."
        />
      )}

      {/* Hero + Server Status */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161D]">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(640px circle at 84% 18%, rgba(56, 189, 248, 0.13), transparent 62%), linear-gradient(135deg, rgba(19, 22, 29, 0.96) 0%, rgba(12, 14, 18, 0.98) 100%)',
          }}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#38BDF8]/30 to-transparent" />

        <div className="relative z-10 grid grid-cols-1 gap-8 px-6 py-7 sm:px-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2.5">
              <IntegrationStatusBadge
                status={integrationStatus}
                label={server?.integration?.statusLabel}
                lastSyncedAt={server?.integration?.lastHeartbeatAt}
              />
              {seasonName ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1 text-[11px] font-semibold text-[#7DD3FC]">
                  <Sparkles className="h-3 w-3" />
                  {seasonName}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0C0E12]/70 px-3 py-1 text-[11px] text-[#94A3B8]">
                  <CalendarClock className="h-3 w-3 text-[#64748B]" />
                  Sezon nesincronizat
                </span>
              )}
            </div>

            <div>
              <h1 className="font-display text-3xl font-bold tracking-[-0.03em] text-[#F8FAFC] sm:text-4xl">
                {server?.name ?? 'IceLegends SMP'}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#94A3B8]">
                Portalul oficial al serverului RPG Survival. Consultă progresul personajului,
                clasele nordice, economia în <strong className="text-[#E2E8F0]">Galbeni</strong>,
                misiunile active și livrările din joc.
              </p>
            </div>

            {/* Season Progress Bar */}
            <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#F8FAFC]">
                  {seasonName ?? 'Sezonul curent'}
                  {season && typeof season.theme === 'string' ? (
                    <span className="ml-2 text-[#94A3B8]">· {season.theme}</span>
                  ) : null}
                </span>
                <span className="font-mono text-[#94A3B8]">
                  {seasonProgress !== null
                    ? `${seasonProgress}% completat`
                    : 'Așteaptă datele sezonului de la server'}
                </span>
              </div>
              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#1A1E28]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#67E8F9] transition-all duration-300"
                  style={{ width: `${seasonProgress ?? 0}%` }}
                />
              </div>
              {season && (season.startsAt || season.endsAt) && (
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>Început: {formatDateRo(season.startsAt)}</span>
                  <span>Final: {formatDateRo(season.endsAt)}</span>
                </div>
              )}
            </div>

            {/* Live Server Telemetry Strip (Zero fabricated values) */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <Users className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Jucători online
                </div>
                <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#F8FAFC]">
                  {playersDisplay}
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <Server className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Versiune
                </div>
                <p className="mt-1 truncate font-mono text-base font-bold text-[#F8FAFC]">
                  {versionDisplay}
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <Activity className="h-3.5 w-3.5 text-emerald-400" />
                  TPS
                </div>
                <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#F8FAFC]">
                  {tpsDisplay}
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <Clock className="h-3.5 w-3.5 text-amber-300" />
                  MSPT
                </div>
                <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#F8FAFC]">
                  {msptDisplay}
                </p>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onCopyIp}
                className="inline-flex items-center gap-2.5 rounded-xl bg-[#F8FAFC] px-5 py-3 text-xs font-semibold tracking-wide text-[#0C0E12] transition-colors hover:bg-[#E2E8F0] sm:text-sm"
              >
                {copiedIp ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>ADRESĂ COPIATĂ · </span>
                    <span className="font-mono font-bold">{serverIp}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>COPIAZĂ ADRESA · </span>
                    <span className="font-mono font-bold">{serverIp}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleClaimDaily()}
                disabled={user.dailyClaimed || claimingDaily || !economyEnabled}
                title={
                  !economyEnabled
                    ? 'Necesită integrarea activă IceLegendsCore pentru economia live.'
                    : undefined
                }
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold tracking-wide transition-colors sm:text-sm ${
                  user.dailyClaimed || !economyEnabled
                    ? 'cursor-not-allowed border-white/[0.08] bg-white/[0.04] text-[#64748B]'
                    : 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#7DD3FC] hover:bg-[#38BDF8]/20'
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
                  {user.dailyClaimed
                    ? 'Recompensă zilnică revendicată'
                    : economyEnabled
                      ? 'Revendică recompensa zilnică'
                      : 'Recompensă zilnică (offline)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setGuideOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-4 py-3 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#38BDF8]/35 hover:text-[#F8FAFC]"
              >
                <span>Cum te conectezi (Java)</span>
                {guideOpen ? (
                  <ChevronUp className="h-4 w-4 text-[#94A3B8]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#94A3B8]" />
                )}
              </button>
            </div>

            {/* Collapsible Minecraft Java connection instructions */}
            {guideOpen && (
              <div className="rounded-xl border border-[#38BDF8]/25 bg-[#0C0E12]/90 p-4 text-xs leading-relaxed text-[#CBD5E1]">
                <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  Instrucțiuni de conectare — Minecraft Java Edition
                </h3>
                <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-[#94A3B8]">
                  <li>
                    Deschide <strong className="text-[#E2E8F0]">Minecraft Java Edition</strong> și
                    accedă secțiunea <strong className="text-[#E2E8F0]">Multiplayer</strong>.
                  </li>
                  <li>
                    Apasă <strong className="text-[#E2E8F0]">Add Server</strong> și introdu adresa{' '}
                    <code className="rounded bg-[#13161D] px-1.5 py-0.5 font-mono text-[#7DD3FC]">
                      {serverIp}
                    </code>
                    .
                  </li>
                  <li>
                    Setează opțiunea <strong className="text-[#E2E8F0]">Server Resource Packs</strong>{' '}
                    pe <strong className="text-[#E2E8F0]">Enabled</strong> — pachetul medieval
                    personalizat <strong className="text-[#E2E8F0]">32×32</strong> este obligatoriu
                    pentru armele, armurile și interfețele RPG.
                  </li>
                  <li>
                    După conectare, folosește comanda{' '}
                    <code className="rounded bg-[#13161D] px-1.5 py-0.5 font-mono text-[#7DD3FC]">
                      /link &lt;COD&gt;
                    </code>{' '}
                    pentru a-ți sincroniza contul cu portalul web.
                  </li>
                </ol>
              </div>
            )}
          </div>

          {/* Right side: Player Character Preview */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.06] bg-[#0C0E12]/60 p-5 text-center lg:col-span-4">
            <div className="relative mb-3 flex items-end justify-center">
              <div className="pointer-events-none absolute -bottom-1 h-6 w-28 rounded-full bg-[#38BDF8]/15 blur-xl" />
              <PlayerBust username={user.minecraftName ?? user.username} className="h-[176px]" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold text-[#F8FAFC]">
                {user.minecraftName ?? user.username}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.className}`}
              >
                {roleMeta.label}
              </span>
            </div>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#7DD3FC]">
              <Swords className="h-3.5 w-3.5" />
              {classNameRo} · Nivel {user.level}
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('character')}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#94A3B8] transition-colors hover:text-[#38BDF8]"
              >
                Deschide fișa personajului
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Player Overview & Pending Deliveries */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-6 lg:col-span-5">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Rezumatul personajului
            </h2>
            <span className="rounded-full border border-white/[0.08] bg-[#0C0E12] px-2.5 py-0.5 font-mono text-[11px] text-[#94A3B8]">
              {user.minecraftLinked ? 'Cont Minecraft asociat' : 'Neasociat'}
            </span>
          </div>

          <div className="mb-5 flex items-center gap-3.5">
            <PlayerAvatar
              username={user.minecraftName ?? user.username}
              size={44}
              className="rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#F8FAFC]">
                  Nivel <span className="font-mono">{user.level}</span> · {classNameRo}
                </span>
                <span className="font-mono text-[#94A3B8]">
                  {formatNumber(xpIntoLevel)} / {formatNumber(XP_PER_LEVEL)} XP
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#0C0E12]">
                <div
                  className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
                  style={{ width: `${Math.max(4, xpProgress)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <Coins className="h-3.5 w-3.5 text-[#FBBF24]" />
                Portofel
              </div>
              <p className="mt-1 font-mono text-sm font-bold text-[#F8FAFC]">
                {formatGalbeni(user.coins)}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <Landmark className="h-3.5 w-3.5 text-[#38BDF8]" />
                Bancă
              </div>
              <p className="mt-1 font-mono text-sm font-bold text-[#F8FAFC]">
                {formatGalbeni(user.bankCoins)}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <Shield className="h-3.5 w-3.5 text-[#C084FC]" />
                Breaslă
              </div>
              <p className="mt-1 truncate text-sm font-semibold text-[#F8FAFC]">
                {user.clanName ?? <span className="font-normal text-[#64748B]">Fără breaslă</span>}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <Clock className="h-3.5 w-3.5 text-emerald-400" />
                Timp jucat
              </div>
              <p className="mt-1 font-mono text-sm font-bold text-[#F8FAFC]">
                {formatNumber(user.playtimeHours)}{' '}
                <span className="text-xs font-normal text-[#94A3B8]">ore</span>
              </p>
            </div>
          </div>

          {/* Pending Deliveries Card */}
          <button
            type="button"
            onClick={() => (onNavigate ? onNavigate('deliveries') : onOpenVault())}
            className={`mt-4 flex w-full items-center justify-between rounded-xl border px-4 py-3.5 text-left transition-colors ${
              totalPendingItems > 0
                ? 'border-[#38BDF8]/35 bg-[#38BDF8]/10 hover:bg-[#38BDF8]/15'
                : 'border-white/[0.07] bg-[#0C0E12]/60 hover:bg-[#1A1E28]'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#13161D]">
                <Package
                  className={`h-4 w-4 ${totalPendingItems > 0 ? 'text-[#38BDF8]' : 'text-[#64748B]'}`}
                />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#F8FAFC]">
                  Livrări în așteptare & Seif
                </p>
                <p className="text-xs text-[#94A3B8]">
                  {totalPendingItems > 0
                    ? `${formatNumber(totalPendingItems)} obiecte pregătite pentru livrare în joc`
                    : 'Nu ai obiecte în așteptare pentru livrare'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8]" />
          </button>
        </section>

        {/* Daily & Weekly Quests + Active World Events */}
        <section className="flex flex-col gap-6 lg:col-span-7">
          <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ScrollText className="h-4 w-4 text-[#38BDF8]" />
                <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                  Misiuni zilnice și săptămânale
                </h2>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('quests')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#7DD3FC] hover:text-[#38BDF8]"
                >
                  Vezi toate
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {dailyWeeklyQuests.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-[#94A3B8]">
                Nu există misiuni zilnice sau săptămânale încărcate momentan.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {dailyWeeklyQuests.map((quest) => (
                  <div
                    key={quest.id}
                    className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#7DD3FC]">
                        {quest.categoryLabel}
                      </span>
                      <span className="font-mono text-[11px] text-[#94A3B8]">
                        Niv. {quest.recommendedLevel}+
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-sm font-semibold text-[#F8FAFC]">
                      {quest.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                      {quest.objective}
                    </p>
                    <p className="mt-2.5 border-t border-white/[0.06] pt-2 text-[11px] font-medium text-[#CBD5E1]">
                      Recompensă: <span className="text-[#FBBF24]">{quest.rewardSummary}</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                  Evenimente mondiale active
                </h2>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('events')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#7DD3FC] hover:text-[#38BDF8]"
                >
                  Calendar
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {activeEvents.length === 0 ? (
              <div className="flex items-center gap-3 rounded-xl border border-dashed border-white/[0.08] bg-[#0C0E12]/40 px-4 py-5 text-xs text-[#94A3B8]">
                <Layers className="h-4 w-4 shrink-0 text-[#64748B]" />
                <span>
                  Niciun eveniment mondial nu este activ în acest moment. Evenimentele live apar
                  automat când sunt declanșate pe serverul Minecraft.
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-display text-sm font-semibold text-[#F8FAFC]">{ev.name}</p>
                      <p className="mt-0.5 text-xs text-[#CBD5E1]">{ev.description}</p>
                    </div>
                    {ev.endsAt && (
                      <span className="shrink-0 font-mono text-[11px] text-amber-200">
                        Se încheie {formatRelativeTimeRo(ev.endsAt)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Seasonal Leaderboard + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-6 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#FBBF24]" />
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Clasament de sezon
              </h2>
            </div>
            <span className="text-xs text-[#64748B]">Top nivel & XP</span>
          </div>

          {leaderboard.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/[0.08] py-10 text-center text-xs text-[#94A3B8]">
              Clasamentul se va popula pe măsură ce jucătorii progresează în sezon.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {leaderboard.slice(0, 8).map((entry) => (
                <div
                  key={`${entry.rank}-${entry.username}`}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                        entry.rank === 1
                          ? 'bg-amber-400/20 text-amber-300'
                          : entry.rank === 2
                            ? 'bg-slate-300/20 text-slate-200'
                            : entry.rank === 3
                              ? 'bg-orange-400/20 text-orange-300'
                              : 'bg-white/[0.05] text-[#94A3B8]'
                      }`}
                    >
                      {entry.rank}
                    </span>
                    <PlayerAvatar
                      username={entry.minecraftName ?? entry.username}
                      size={28}
                      className="rounded-lg"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F8FAFC]">
                        {entry.minecraftName ?? entry.username}
                      </p>
                      <p className="truncate text-[11px] text-[#94A3B8]">
                        {getRpgClassLabel(entry.rpgClass)}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-xs font-semibold text-[#F8FAFC]">
                      Nivel {entry.level}
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B]">
                      {formatNumber(entry.xp)} XP
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#13161D] p-6 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Activitate recentă
              </h2>
            </div>
            <span className="text-xs text-[#64748B]">Actualizat periodic</span>
          </div>

          {activities.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] py-12 text-center">
              <Activity className="mb-2 h-5 w-5 text-[#64748B]" />
              <p className="text-sm text-[#94A3B8]">Încă nu există evenimente recente.</p>
              <p className="mt-1 text-xs text-[#64748B]">
                Evenimentele de progres, bresle și economie apar aici.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {activities.slice(0, 8).map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]/80" />
                    <p className="text-xs leading-relaxed text-[#E2E8F0] sm:text-sm">
                      {entry.text}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#64748B]">
                    {formatRelativeTimeRo(entry.createdAt)}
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
