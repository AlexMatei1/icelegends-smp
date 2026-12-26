import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Megaphone,
  Rocket,
  Search,
  Send,
  ShieldAlert,
  Terminal,
  UserCheck,
} from 'lucide-react';
import {
  api,
  formatGlaci,
  formatShortDate,
  getErrorMessage,
  hasMinRole,
  liveSocket,
} from '../lib/api';
import type {
  AdminOverview,
  AuditEntry,
  EventType,
  LedgerEntry,
  ModerationTicket,
  Role,
  TicketStatus,
  UserSummary,
} from '../types';

type AdminSubTab = 'overview' | 'events' | 'tickets' | 'inspector' | 'console';

interface ConsoleLine {
  id: string;
  ts: string;
  kind: 'cmd' | 'out' | 'err';
  text: string;
  mock?: boolean;
}

interface AdminPageProps {
  user: UserSummary;
  onToast: (title: string, body: string, tone?: 'info' | 'success' | 'error') => void;
}

const EVENT_PRESETS: {
  type: EventType;
  title: string;
  description: string;
  multiplier: number;
  durationMinutes: number;
}[] = [
  {
    type: 'blizzard_surge',
    title: 'Furtună Boreală 2x',
    description: 'Extractoarele și resursele de gheață produc dublu!',
    multiplier: 2,
    durationMinutes: 60,
  },
  {
    type: 'double_xp',
    title: 'Auroră XP Dublu',
    description: 'Toate activitățile RPG oferă 2x XP.',
    multiplier: 2,
    durationMinutes: 90,
  },
  {
    type: 'frost_boss',
    title: 'Invazia Bossului Glacial',
    description: 'Loot rar crescut la Contractele de Vânătoare.',
    multiplier: 2.5,
    durationMinutes: 45,
  },
  {
    type: 'market_frenzy',
    title: 'Frenezia Pieței de Gheață',
    description: 'Volatilitate ridicată și comisioane reduse pe piață.',
    multiplier: 1.5,
    durationMinutes: 60,
  },
  {
    type: 'blood_moon',
    title: 'Luna Sângerie Polară',
    description: 'Recompense sporite pentru Bounty și Războaie.',
    multiplier: 3,
    durationMinutes: 30,
  },
];

const QUICK_RCON = ['list', 'tps', 'save-all', 'whitelist list', 'icelegends status'];

export function AdminPage({ user, onToast }: AdminPageProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>('overview');
  const isMod = hasMinRole(user.role, 'moderator');
  const isAdmin = hasMinRole(user.role, 'admin');
  const isOwner = hasMinRole(user.role, 'owner');

  // Overview
  const [overview, setOverview] = useState<AdminOverview | null>(null);

  // Events & Announcements
  const [evType, setEvType] = useState<EventType>('blizzard_surge');
  const [evTitle, setEvTitle] = useState('Furtună Boreală');
  const [evDesc, setEvDesc] = useState('Bonus temporar activ pe întreg serverul!');
  const [evMult, setEvMult] = useState('2');
  const [evDur, setEvDur] = useState('60');
  const [launchingEv, setLaunchingEv] = useState(false);

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annSeverity, setAnnSeverity] = useState<'info' | 'warning' | 'event'>('info');
  const [annPinned, setAnnPinned] = useState(false);
  const [postingAnn, setPostingAnn] = useState(false);

  // Tickets
  const [ticketFilter, setTicketFilter] = useState<string>('');
  const [tickets, setTickets] = useState<ModerationTicket[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [ticketBusyId, setTicketBusyId] = useState<string | null>(null);

  // Player Inspector & Audit
  const [inspectQuery, setInspectQuery] = useState('');
  const [inspected, setInspected] = useState<{
    user: UserSummary;
    ledger: LedgerEntry[];
    tickets: ModerationTicket[];
  } | null>(null);
  const [actionType, setActionType] = useState<
    'warn' | 'mute' | 'unmute' | 'ban' | 'unban' | 'grant_glaci' | 'grant_shards' | 'set_role'
  >('warn');
  const [actionReason, setActionReason] = useState('');
  const [actionDuration, setActionDuration] = useState('60');
  const [actionAmount, setActionAmount] = useState('1000');
  const [actionRole, setActionRole] = useState<Role>('player');
  const [executingAction, setExecutingAction] = useState(false);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);

  // RCON Console
  const [rconCmd, setRconCmd] = useState('');
  const [consoleLines, setConsoleLines] = useState<ConsoleLine[]>([
    {
      id: 'welcome',
      ts: new Date().toISOString(),
      kind: 'out',
      text: 'Consolă RCON IceLegends v4 pregătită. Toate comenzile sunt auditate.',
    },
  ]);

  useEffect(() => {
    let active = true;
    if (subTab === 'overview') {
      void api
        .getAdminOverview()
        .then((res) => {
          if (active) setOverview(res);
        })
        .catch((err) => onToast('Admin Overview', getErrorMessage(err), 'error'));
    } else if (subTab === 'tickets') {
      void api
        .getAdminTickets(ticketFilter)
        .then((res) => {
          if (active) setTickets(res.tickets);
        })
        .catch((err) => onToast('Inbox Moderare', getErrorMessage(err), 'error'));
    } else if (subTab === 'inspector' && isMod) {
      void api
        .getAdminAudit(40)
        .then((res) => {
          if (active) setAuditEntries(res.entries);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [subTab, ticketFilter, isMod, onToast]);

  useEffect(() => {
    const offOut = liveSocket.on('console_out', (data, ts) => {
      setConsoleLines((prev) => [
        ...prev.slice(-150),
        {
          id: `${data.commandId}-out-${Date.now()}`,
          ts,
          kind: 'out',
          text: data.output || '(fără răspuns)',
          mock: data.mock,
        },
      ]);
    });
    const offErr = liveSocket.on('console_error', (data, ts) => {
      setConsoleLines((prev) => [
        ...prev.slice(-150),
        {
          id: `${data.commandId ?? 'err'}-${Date.now()}`,
          ts,
          kind: 'err',
          text: `[${data.code}] ${data.message}`,
        },
      ]);
    });
    return () => {
      offOut();
      offErr();
    };
  }, []);

  async function launchEventPayload(payload: {
    type: EventType;
    title: string;
    description: string;
    multiplier: number;
    durationMinutes: number;
  }) {
    setLaunchingEv(true);
    try {
      const res = await api.launchAdminEvent(payload);
      onToast('Eveniment Lansat', `${res.event.title} (${res.event.multiplier}x) este LIVE!`, 'success');
    } catch (err) {
      onToast('Event Launcher', getErrorMessage(err), 'error');
    } finally {
      setLaunchingEv(false);
    }
  }

  async function handleCustomEventSubmit(e: FormEvent) {
    e.preventDefault();
    await launchEventPayload({
      type: evType,
      title: evTitle.trim(),
      description: evDesc.trim(),
      multiplier: Math.max(1.1, Math.min(5, Number(evMult) || 2)),
      durationMinutes: Math.max(5, Math.min(720, Math.floor(Number(evDur) || 60))),
    });
  }

  async function handleCreateAnnouncement(e: FormEvent) {
    e.preventDefault();
    setPostingAnn(true);
    try {
      await api.createAdminAnnouncement({
        title: annTitle.trim(),
        body: annBody.trim(),
        severity: annSeverity,
        pinned: annPinned,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnPinned(false);
      onToast('Anunț Publicat', 'Anunțul a fost afișat comunității.', 'success');
    } catch (err) {
      onToast('Anunț', getErrorMessage(err), 'error');
    } finally {
      setPostingAnn(false);
    }
  }

  async function handleUpdateTicket(ticketId: string, status: TicketStatus) {
    setTicketBusyId(ticketId);
    try {
      const res = await api.updateAdminTicket(ticketId, {
        status,
        resolutionNote: notes[ticketId]?.trim() || undefined,
      });
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      onToast('Tichet Actualizat', `Status schimbat în ${status}.`, 'success');
    } catch (err) {
      onToast('Tichet', getErrorMessage(err), 'error');
    } finally {
      setTicketBusyId(null);
    }
  }

  async function handleInspectPlayer(e: FormEvent) {
    e.preventDefault();
    const target = inspectQuery.trim();
    if (!target) return;
    try {
      const res = await api.inspectAdminPlayer(target);
      setInspected(res);
    } catch (err) {
      setInspected(null);
      onToast('Inspector Jucător', getErrorMessage(err), 'error');
    }
  }

  async function handlePlayerAction(e: FormEvent) {
    e.preventDefault();
    if (!inspected) return;
    setExecutingAction(true);
    try {
      const res = await api.adminPlayerAction(inspected.user.username, {
        action: actionType,
        reason: actionReason.trim(),
        durationMinutes:
          actionType === 'mute' || actionType === 'ban'
            ? Math.max(1, Math.floor(Number(actionDuration) || 60))
            : undefined,
        amount:
          actionType === 'grant_glaci' || actionType === 'grant_shards'
            ? Math.max(1, Math.floor(Number(actionAmount) || 1))
            : undefined,
        role: actionType === 'set_role' ? actionRole : undefined,
      });
      setInspected((prev) => (prev ? { ...prev, user: res.user } : prev));
      setActionReason('');
      onToast(
        'Acțiune Aplicată',
        `Acțiunea "${actionType}" a fost executată pe ${res.user.username}.`,
        'success',
      );
      if (isMod) {
        const audit = await api.getAdminAudit(40);
        setAuditEntries(audit.entries);
      }
    } catch (err) {
      onToast('Acțiune Moderare', getErrorMessage(err), 'error');
    } finally {
      setExecutingAction(false);
    }
  }

  function sendRconCommand(raw: string) {
    const command = raw.trim();
    if (!command) return;
    const commandId = `cmd_${Date.now()}`;
    const sent = liveSocket.sendConsoleCmd(commandId, command);
    setConsoleLines((prev) => [
      ...prev.slice(-150),
      {
        id: commandId,
        ts: new Date().toISOString(),
        kind: 'cmd',
        text: `> ${command}`,
      },
      ...(!sent
        ? [
            {
              id: `${commandId}-off`,
              ts: new Date().toISOString(),
              kind: 'err' as const,
              text: 'WebSocket deconectat. Reconectează-te pentru RCON.',
            },
          ]
        : []),
    ]);
    setRconCmd('');
  }

  return (
    <div className="space-y-6">
      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: 'Overview KPI', icon: Activity, show: true },
            { id: 'events', label: 'Event Launcher', icon: Rocket, show: isAdmin },
            { id: 'tickets', label: 'Inbox Moderare', icon: ClipboardList, show: true },
            { id: 'inspector', label: 'Inspector Jucător', icon: UserCheck, show: true },
            { id: 'console', label: 'Consolă RCON', icon: Terminal, show: isAdmin },
          ] as const
        )
          .filter((t) => t.show)
          .map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  active
                    ? 'border border-[#D946EF]/60 bg-[#D946EF]/15 text-[#F0ABFC] shadow-mythic'
                    : 'border border-white/10 bg-[#071426]/60 text-[#94A3B8] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
      </div>

      {/* 1. OVERVIEW */}
      {subTab === 'overview' && overview && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-card p-4">
              <p className="text-xs text-[#94A3B8]">Jucători Online Web / Total</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-[#64FFDA] num">
                {overview.onlineWebUsers} / {overview.totalUsers}
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                Conturi MC legate: {overview.linkedMcUsers}
              </p>
            </div>

            <div className="glass-card p-4">
              <p className="text-xs text-[#94A3B8]">Circulație Economie</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-[#FFD580] num">
                {formatGlaci(overview.economyCirculation.totalPurse + overview.economyCirculation.totalBank)} G
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8] num">
                Volum 24h: {formatGlaci(overview.economyCirculation.volume24h)} G
              </p>
            </div>

            <div className="glass-card p-4">
              <p className="text-xs text-[#94A3B8]">Tichete Deschise / Licitații</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-white num">
                {overview.openTickets} / {overview.activeAuctions}
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                Războaie active: {overview.activeWars}
              </p>
            </div>

            <div className="glass-card p-4">
              <p className="text-xs text-[#94A3B8]">Status RCON &amp; Uptime</p>
              <p className="mt-1.5 font-display text-2xl font-bold uppercase text-[#64DFDF]">
                {overview.rconStatus}
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8] num">
                Uptime: {Math.floor(overview.serverUptimeSec / 3600)}h{' '}
                {Math.floor((overview.serverUptimeSec % 3600) / 60)}m
              </p>
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="font-display text-base font-bold text-white">Evenimente Live Acum</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {overview.liveEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-[#64FFDA]/30 bg-[#64FFDA]/5 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{ev.title}</span>
                    <span className="font-mono font-bold text-[#64FFDA]">{ev.multiplier}x</span>
                  </div>
                  <p className="mt-1 text-[#94A3B8]">{ev.description}</p>
                </div>
              ))}
              {overview.liveEvents.length === 0 && (
                <p className="text-xs text-[#94A3B8]">Niciun eveniment live activ.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. EVENT LAUNCHER & ANUNȚURI */}
      {subTab === 'events' && isAdmin && (
        <div className="space-y-6">
          <div className="glass-card p-5">
            <h3 className="font-display text-base font-bold text-white mb-3">
              Lansare Rapidă 1-Click
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {EVENT_PRESETS.map((p) => (
                <button
                  key={p.type}
                  type="button"
                  disabled={launchingEv}
                  onClick={() => launchEventPayload(p)}
                  className="rounded-xl border border-[#64DFDF]/25 bg-[#020810]/65 p-3.5 text-left transition hover:border-[#64DFDF] hover:bg-[#0B1D36]"
                >
                  <p className="font-display text-sm font-bold text-white">{p.title}</p>
                  <p className="mt-1 text-[11px] text-[#64FFDA] num">
                    {p.multiplier}x · {p.durationMinutes} min
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <form onSubmit={handleCustomEventSubmit} className="glass-card p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Rocket className="h-4 w-4 text-[#64DFDF]" />
                Eveniment Personalizat
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">Tip</label>
                  <select
                    value={evType}
                    onChange={(e) => setEvType(e.target.value as EventType)}
                    className="input-aurora"
                  >
                    {EVENT_PRESETS.map((p) => (
                      <option key={p.type} value={p.type}>
                        {p.type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">Titlu</label>
                  <input
                    required
                    minLength={3}
                    maxLength={60}
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    className="input-aurora"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">Multiplicator (1.1–5)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={1.1}
                    max={5}
                    value={evMult}
                    onChange={(e) => setEvMult(e.target.value)}
                    className="input-aurora num"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">Durată (5–720 min)</label>
                  <input
                    type="number"
                    min={5}
                    max={720}
                    value={evDur}
                    onChange={(e) => setEvDur(e.target.value)}
                    className="input-aurora num"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Descriere</label>
                <input
                  maxLength={200}
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  className="input-aurora"
                />
              </div>
              <button type="submit" disabled={launchingEv} className="btn-aurora w-full">
                Lansează Evenimentul
              </button>
            </form>

            <form onSubmit={handleCreateAnnouncement} className="glass-card p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#FFD580]" />
                Publică Anunț Global
              </h3>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Titlu (3–80)</label>
                <input
                  required
                  minLength={3}
                  maxLength={80}
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="input-aurora"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Mesaj (5–1000)</label>
                <textarea
                  required
                  minLength={5}
                  maxLength={1000}
                  rows={3}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  className="input-aurora"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <select
                  value={annSeverity}
                  onChange={(e) =>
                    setAnnSeverity(e.target.value as 'info' | 'warning' | 'event')
                  }
                  className="input-aurora w-40"
                >
                  <option value="info">Info</option>
                  <option value="warning">Avertisment</option>
                  <option value="event">Eveniment</option>
                </select>
                <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
                  <input
                    type="checkbox"
                    checked={annPinned}
                    onChange={(e) => setAnnPinned(e.target.checked)}
                    className="rounded border-white/20"
                  />
                  Fixează sus (Pin)
                </label>
              </div>
              <button type="submit" disabled={postingAnn} className="btn-gold w-full">
                {postingAnn ? 'Se publică...' : 'Publică Anunț'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 3. INBOX MODERARE */}
      {subTab === 'tickets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(['', 'open', 'in_progress', 'resolved', 'dismissed'] as const).map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setTicketFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  ticketFilter === st
                    ? 'bg-[#64DFDF]/20 text-[#64DFDF] border border-[#64DFDF]/40'
                    : 'bg-[#071426]/60 text-[#94A3B8] border border-white/10'
                }`}
              >
                {st || 'Toate'}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {tickets.map((t) => (
              <div key={t.id} className="glass-card p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#64DFDF]">
                        {t.category}
                      </span>
                      <span className="font-display text-base font-bold text-white">
                        {t.subject}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      De la <strong className="text-white">{t.reporterUsername}</strong>
                      {t.targetUsername && (
                        <>
                          {' '}
                          · Țintă: <strong className="text-[#FF5E7E]">{t.targetUsername}</strong>
                        </>
                      )}{' '}
                      · {formatShortDate(t.createdAt)}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#FFD580]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#FFD580]">
                    {t.status}
                  </span>
                </div>

                <p className="rounded-xl bg-[#020810]/60 p-3 text-xs text-[#F1F5F9]">
                  {t.description}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={notes[t.id] ?? t.resolutionNote ?? ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    placeholder="Notă rezoluție..."
                    className="input-aurora flex-1 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={ticketBusyId === t.id}
                    onClick={() => handleUpdateTicket(t.id, 'in_progress')}
                    className="btn-ghost text-xs py-1.5"
                  >
                    În Lucru
                  </button>
                  <button
                    type="button"
                    disabled={ticketBusyId === t.id}
                    onClick={() => handleUpdateTicket(t.id, 'resolved')}
                    className="btn-aurora text-xs py-1.5"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Rezolvat
                  </button>
                  <button
                    type="button"
                    disabled={ticketBusyId === t.id}
                    onClick={() => handleUpdateTicket(t.id, 'dismissed')}
                    className="btn-danger text-xs py-1.5"
                  >
                    Respinge
                  </button>
                </div>
              </div>
            ))}
            {tickets.length === 0 && (
              <div className="glass-panel p-8 text-center text-sm text-[#94A3B8]">
                Nu există tichete în această categorie.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. INSPECTOR JUCĂTOR & AUDIT */}
      {subTab === 'inspector' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <form onSubmit={handleInspectPlayer} className="flex gap-2">
              <input
                value={inspectQuery}
                onChange={(e) => setInspectQuery(e.target.value)}
                placeholder="Introdu username pentru inspecție..."
                className="input-aurora"
              />
              <button type="submit" className="btn-aurora">
                <Search className="h-4 w-4" />
                Inspectează
              </button>
            </form>

            {inspected && (
              <div className="glass-card p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      {inspected.user.displayName}{' '}
                      <span className="text-xs font-normal text-[#94A3B8]">
                        (@{inspected.user.username})
                      </span>
                    </h3>
                    <p className="text-xs text-[#94A3B8] num">
                      Rol: <strong className="text-[#64DFDF]">{inspected.user.role}</strong> ·
                      Glaci: {formatGlaci(inspected.user.glaci)} · Shards:{' '}
                      {formatGlaci(inspected.user.shards)} · Niv. {inspected.user.level}
                    </p>
                  </div>
                  {(inspected.user.mutedUntil || inspected.user.bannedUntil) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FF5E7E]/20 px-2.5 py-1 text-xs font-semibold text-[#FF5E7E]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {inspected.user.bannedUntil ? 'BANNED' : 'MUTED'}
                    </span>
                  )}
                </div>

                {isMod && (
                  <form
                    onSubmit={handlePlayerAction}
                    className="grid gap-3 rounded-xl border border-[#FF5E7E]/25 bg-[#020810]/60 p-4 sm:grid-cols-2"
                  >
                    <div>
                      <label className="mb-1 block text-xs text-[#94A3B8]">Acțiune</label>
                      <select
                        value={actionType}
                        onChange={(e) => setActionType(e.target.value as typeof actionType)}
                        className="input-aurora"
                      >
                        <option value="warn">Warn</option>
                        <option value="mute">Mute</option>
                        <option value="unmute">Unmute</option>
                        <option value="ban">Ban</option>
                        <option value="unban">Unban</option>
                        {isAdmin && <option value="grant_glaci">Acordă Glaci</option>}
                        {isAdmin && <option value="grant_shards">Acordă Shards</option>}
                        {isOwner && <option value="set_role">Setează Rol</option>}
                      </select>
                    </div>

                    {(actionType === 'mute' || actionType === 'ban') && (
                      <div>
                        <label className="mb-1 block text-xs text-[#94A3B8]">Durată (min)</label>
                        <input
                          type="number"
                          min={1}
                          value={actionDuration}
                          onChange={(e) => setActionDuration(e.target.value)}
                          className="input-aurora num"
                        />
                      </div>
                    )}

                    {(actionType === 'grant_glaci' || actionType === 'grant_shards') && (
                      <div>
                        <label className="mb-1 block text-xs text-[#94A3B8]">Cantitate</label>
                        <input
                          type="number"
                          min={1}
                          value={actionAmount}
                          onChange={(e) => setActionAmount(e.target.value)}
                          className="input-aurora num"
                        />
                      </div>
                    )}

                    {actionType === 'set_role' && isOwner && (
                      <div>
                        <label className="mb-1 block text-xs text-[#94A3B8]">Rol Nou</label>
                        <select
                          value={actionRole}
                          onChange={(e) => setActionRole(e.target.value as Role)}
                          className="input-aurora"
                        >
                          <option value="player">player</option>
                          <option value="helper">helper</option>
                          <option value="moderator">moderator</option>
                          <option value="admin">admin</option>
                          <option value="owner">owner</option>
                        </select>
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-[#94A3B8]">
                        Motiv obligatoriu (3–200 caractere)
                      </label>
                      <input
                        required
                        minLength={3}
                        maxLength={200}
                        value={actionReason}
                        onChange={(e) => setActionReason(e.target.value)}
                        className="input-aurora"
                      />
                    </div>

                    <div className="sm:col-span-2 flex justify-end">
                      <button type="submit" disabled={executingAction} className="btn-danger">
                        <ShieldAlert className="h-4 w-4" />
                        {executingAction ? 'Se execută...' : 'Execută Acțiunea'}
                      </button>
                    </div>
                  </form>
                )}

                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Ultimele Tranzacții ({inspected.ledger.length})
                  </h4>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto">
                    {inspected.ledger.map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center justify-between rounded-lg bg-[#020810]/55 px-3 py-1.5 text-xs"
                      >
                        <span className="truncate text-[#94A3B8]">{l.note || l.kind}</span>
                        <span className="font-mono text-white">
                          {l.deltaGlaci >= 0 ? '+' : ''}
                          {formatGlaci(l.deltaGlaci)} G
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="glass-card p-5 h-fit space-y-3">
            <h3 className="font-display text-base font-bold text-white">Audit Log Staff</h3>
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {auditEntries.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-white/10 bg-[#020810]/55 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#64DFDF]">{a.actorUsername}</span>
                    <span className="text-[10px] text-[#94A3B8]">
                      {formatShortDate(a.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-white">
                    <span className="font-mono text-[#FFD580]">{a.action}</span> → {a.target}
                  </p>
                </div>
              ))}
              {auditEntries.length === 0 && (
                <p className="text-xs text-[#94A3B8]">Fără intrări recente sau acces restricționat.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. CONSOLĂ RCON LIVE */}
      {subTab === 'console' && isAdmin && (
        <div className="glass-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#020810]/80 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#64FFDA]">
              <Terminal className="h-4 w-4" />
              Consolă RCON Live (/ws/live · Auditată)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_RCON.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => sendRconCommand(cmd)}
                  className="rounded-md border border-[#64DFDF]/25 bg-[#071426] px-2 py-1 font-mono text-[11px] text-[#64DFDF] hover:border-[#64DFDF]"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>

          <div className="h-80 overflow-y-auto bg-[#020810] p-4 font-mono text-xs space-y-1.5">
            {consoleLines.map((line) => (
              <div
                key={line.id}
                className={
                  line.kind === 'cmd'
                    ? 'text-[#64DFDF]'
                    : line.kind === 'err'
                      ? 'text-[#FF5E7E]'
                      : 'text-[#64FFDA]'
                }
              >
                <span className="mr-2 text-[#94A3B8]/60">
                  [{new Date(line.ts).toLocaleTimeString('ro-RO')}]
                </span>
                {line.mock && (
                  <span className="mr-2 rounded bg-[#FFD580]/20 px-1 text-[10px] text-[#FFD580]">
                    MOCK
                  </span>
                )}
                <span className="whitespace-pre-wrap">{line.text}</span>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendRconCommand(rconCmd);
            }}
            className="flex gap-2 border-t border-white/10 bg-[#020810]/90 p-3"
          >
            <input
              value={rconCmd}
              onChange={(e) => setRconCmd(e.target.value)}
              maxLength={160}
              placeholder="Introdu comandă RCON permisă (ex: list, tps, say Salut)..."
              className="input-aurora font-mono text-xs"
            />
            <button type="submit" disabled={!rconCmd.trim()} className="btn-aurora">
              <Send className="h-4 w-4" />
              Rulează
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
