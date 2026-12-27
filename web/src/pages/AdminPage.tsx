import { useEffect, useRef, useState, type FormEvent } from 'react';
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
  Trash2,
  UserCheck,
} from 'lucide-react';
import { McCommandBlockIcon, McPlayerHead } from '../components/McIcons';
import { OreButton, OreSwitch, type OreButtonVariant } from '../components/OreUi';
import { McDivider, McWindow, McWindowHeader } from '../components/RpgFrame';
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
  variant: OreButtonVariant;
}[] = [
  {
    type: 'blizzard_surge',
    title: 'Furtună Boreală 2x',
    description: 'Extractoarele și resursele de gheață produc dublu!',
    multiplier: 2,
    durationMinutes: 60,
    variant: 'ice',
  },
  {
    type: 'double_xp',
    title: 'Auroră XP Dublu',
    description: 'Toate activitățile RPG oferă 2x XP.',
    multiplier: 2,
    durationMinutes: 90,
    variant: 'emerald',
  },
  {
    type: 'frost_boss',
    title: 'Invazia Bossului Glacial',
    description: 'Loot rar crescut la Contractele de Vânătoare.',
    multiplier: 2.5,
    durationMinutes: 45,
    variant: 'purple',
  },
  {
    type: 'market_frenzy',
    title: 'Frenezia Pieței de Gheață',
    description: 'Volatilitate ridicată și comisioane reduse pe piață.',
    multiplier: 1.5,
    durationMinutes: 60,
    variant: 'gold',
  },
  {
    type: 'blood_moon',
    title: 'Luna Sângerie Polară',
    description: 'Recompense sporite pentru Bounty și Războaie.',
    multiplier: 3,
    durationMinutes: 30,
    variant: 'crimson',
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
  const [autoScroll, setAutoScroll] = useState(true);
  const [showTimestamps, setShowTimestamps] = useState(true);
  const consoleContainerRef = useRef<HTMLDivElement | null>(null);
  const [consoleLines, setConsoleLines] = useState<ConsoleLine[]>([
    {
      id: 'welcome',
      ts: new Date().toISOString(),
      kind: 'out',
      text: '[Server] Consola RCON IceLegends v4 pregătită. Comenzile sunt auditate.',
    },
  ]);

  useEffect(() => {
    if (autoScroll && consoleContainerRef.current) {
      consoleContainerRef.current.scrollTop = consoleContainerRef.current.scrollHeight;
    }
  }, [consoleLines, autoScroll]);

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
      onToast('Command Block', `${res.event.title} (${res.event.multiplier}x) LIVE!`, 'success');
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
      onToast('Anunț Publicat', 'Mesajul global a fost afișat.', 'success');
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
      onToast('Tichet Actualizat', `Status: ${status}.`, 'success');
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
      onToast('Inspector', getErrorMessage(err), 'error');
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
      onToast('Acțiune Aplicată', `"${actionType}" pe ${res.user.username}.`, 'success');
      if (isMod) {
        const audit = await api.getAdminAudit(40);
        setAuditEntries(audit.entries);
      }
    } catch (err) {
      onToast('Moderare', getErrorMessage(err), 'error');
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
        text: `> /${command}`,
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
    <div className="space-y-4">
      <McWindowHeader
        badge="Staff Only"
        title="Bastionul Admin · Command Block"
        subtitle="Status server, lansator evenimente 1-click, petiții, inspecție și consolă RCON live"
        icon={<McCommandBlockIcon className="h-7 w-7" />}
        accent="red"
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'overview', label: 'Overview', icon: Activity, show: true },
            { id: 'events', label: 'Command Block', icon: Rocket, show: isAdmin },
            { id: 'tickets', label: 'Tichete', icon: ClipboardList, show: true },
            { id: 'inspector', label: 'Inspector', icon: UserCheck, show: true },
            { id: 'console', label: 'Consolă RCON', icon: Terminal, show: isAdmin },
          ] as const
        )
          .filter((t) => t.show)
          .map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={subTab === tab.id ? 'mc-tab-active-purple' : 'mc-tab'}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
      </div>

      {/* 1. OVERVIEW */}
      {subTab === 'overview' && overview && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <McWindow className="p-4">
              <p className="font-pixel text-[9px] text-[#94A3B8]">ONLINE / TOTAL</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-[#55FF55] num">
                {overview.onlineWebUsers}/{overview.totalUsers}
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                MC legate: {overview.linkedMcUsers}
              </p>
            </McWindow>
            <McWindow className="p-4">
              <p className="font-pixel text-[9px] text-[#94A3B8]">CIRCULAȚIE G</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-[#FFFF55] num">
                {formatGlaci(
                  overview.economyCirculation.totalPurse + overview.economyCirculation.totalBank,
                )}
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8] num">
                Vol 24h: {formatGlaci(overview.economyCirculation.volume24h)} G
              </p>
            </McWindow>
            <McWindow className="p-4">
              <p className="font-pixel text-[9px] text-[#94A3B8]">TICHETE / LICITAȚII</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-white num">
                {overview.openTickets} / {overview.activeAuctions}
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                Războaie active: {overview.activeWars}
              </p>
            </McWindow>
            <McWindow className="p-4">
              <p className="font-pixel text-[9px] text-[#94A3B8]">RCON / UPTIME</p>
              <p className="mt-1.5 font-pixel text-lg font-bold uppercase text-[#55FFFF]">
                {overview.rconStatus}
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8] num">
                {Math.floor(overview.serverUptimeSec / 3600)}h{' '}
                {Math.floor((overview.serverUptimeSec % 3600) / 60)}m
              </p>
            </McWindow>
          </div>

          <McWindow className="p-4">
            <h3 className="font-pixel text-xs font-bold uppercase text-[#55FF55]">
              Evenimente Live Acum
            </h3>
            <McDivider className="my-2.5" />
            <div className="grid gap-3 sm:grid-cols-2">
              {overview.liveEvents.map((ev) => (
                <div key={ev.id} className="mc-slot border-l-4 border-l-[#55FF55] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-pixel text-[11px] text-white">{ev.title}</span>
                    <span className="font-pixel text-[10px] text-[#55FF55]">{ev.multiplier}x</span>
                  </div>
                  <p className="mt-1 text-[#94A3B8]">{ev.description}</p>
                </div>
              ))}
              {overview.liveEvents.length === 0 && (
                <p className="text-xs text-[#64748B]">Niciun eveniment live activ.</p>
              )}
            </div>
          </McWindow>
        </div>
      )}

      {/* 2. COMMAND BLOCK EVENT LAUNCHER & ANNOUNCEMENTS */}
      {subTab === 'events' && isAdmin && (
        <div className="space-y-4">
          <McWindow tone="purple" className="p-4">
            <div className="mb-3 flex items-center gap-2">
              <McCommandBlockIcon className="h-5 w-5" />
              <h3 className="font-pixel text-xs font-bold uppercase text-[#E9D5FF]">
                Lansare Rapidă 1-Click
              </h3>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {EVENT_PRESETS.map((p) => (
                <OreButton
                  key={p.type}
                  variant={p.variant}
                  size="md"
                  disabled={launchingEv}
                  onClick={() => launchEventPayload(p)}
                  className="flex-col items-start justify-between text-left normal-case"
                >
                  <span className="font-pixel text-[10px] font-bold uppercase leading-snug">
                    {p.title}
                  </span>
                  <span className="font-mono text-[11px] font-bold opacity-95 num">
                    {p.multiplier}x · {p.durationMinutes}m
                  </span>
                </OreButton>
              ))}
            </div>
          </McWindow>

          <div className="grid gap-4 lg:grid-cols-2">
            <form onSubmit={handleCustomEventSubmit} className="mc-window space-y-3 p-4">
              <h3 className="flex items-center gap-2 font-pixel text-xs font-bold uppercase text-[#55FFFF]">
                <Rocket className="h-4 w-4" />
                Eveniment Personalizat
              </h3>
              <McDivider />
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-pixel text-[9px] text-[#94A3B8]">Tip</label>
                  <select
                    value={evType}
                    onChange={(e) => setEvType(e.target.value as EventType)}
                    className="mc-input py-1.5 text-xs"
                  >
                    {EVENT_PRESETS.map((p) => (
                      <option key={p.type} value={p.type}>
                        {p.type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-pixel text-[9px] text-[#94A3B8]">Titlu</label>
                  <input
                    required
                    minLength={3}
                    maxLength={60}
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    className="mc-input py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-pixel text-[9px] text-[#94A3B8]">Mult (1.1–5)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={1.1}
                    max={5}
                    value={evMult}
                    onChange={(e) => setEvMult(e.target.value)}
                    className="mc-input py-1.5 text-xs num"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-pixel text-[9px] text-[#94A3B8]">Min (5–720)</label>
                  <input
                    type="number"
                    min={5}
                    max={720}
                    value={evDur}
                    onChange={(e) => setEvDur(e.target.value)}
                    className="mc-input py-1.5 text-xs num"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-pixel text-[9px] text-[#94A3B8]">Descriere</label>
                <input
                  maxLength={200}
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  className="mc-input py-1.5 text-xs"
                />
              </div>
              <OreButton type="submit" variant="purple" size="md" fullWidth disabled={launchingEv}>
                Lansează Command Block
              </OreButton>
            </form>

            <form onSubmit={handleCreateAnnouncement} className="mc-window-wood space-y-3 p-4">
              <h3 className="flex items-center gap-2 font-pixel text-xs font-bold uppercase text-[#FFFF55]">
                <Megaphone className="h-4 w-4" />
                Publică Anunț Global
              </h3>
              <McDivider />
              <div>
                <label className="mb-1 block font-pixel text-[9px] text-[#FDE68A]">Titlu</label>
                <input
                  required
                  minLength={3}
                  maxLength={80}
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="mc-input py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-pixel text-[9px] text-[#FDE68A]">Mesaj</label>
                <textarea
                  required
                  minLength={5}
                  maxLength={1000}
                  rows={3}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  className="mc-input text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={annSeverity}
                  onChange={(e) =>
                    setAnnSeverity(e.target.value as 'info' | 'warning' | 'event')
                  }
                  className="mc-input w-40 py-1.5 text-xs"
                >
                  <option value="info">Info</option>
                  <option value="warning">Avertisment</option>
                  <option value="event">Eveniment</option>
                </select>
                <OreSwitch
                  checked={annPinned}
                  onChange={setAnnPinned}
                  label="Pin"
                  description="Afixează sus"
                />
              </div>
              <OreButton type="submit" variant="gold" size="md" fullWidth disabled={postingAnn}>
                {postingAnn ? '...' : 'Publică Anunțul'}
              </OreButton>
            </form>
          </div>
        </div>
      )}

      {/* 3. INBOX MODERARE */}
      {subTab === 'tickets' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(['', 'open', 'in_progress', 'resolved', 'dismissed'] as const).map((st) => (
              <OreButton
                key={st || 'all'}
                variant={ticketFilter === st ? 'purple' : 'stone'}
                size="sm"
                onClick={() => setTicketFilter(st)}
              >
                {st || 'Toate'}
              </OreButton>
            ))}
          </div>

          <div className="space-y-3">
            {tickets.map((t) => (
              <McWindow key={t.id} className="space-y-2.5 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="border border-[#55FFFF] bg-[#102433] px-1.5 py-0.5 font-pixel text-[9px] uppercase text-[#55FFFF]">
                        {t.category}
                      </span>
                      <span className="font-pixel text-xs font-bold text-white">{t.subject}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#94A3B8]">
                      De la <strong className="text-white">{t.reporterUsername}</strong>
                      {t.targetUsername && (
                        <>
                          {' '}· Țintă: <strong className="text-[#FF5555]">{t.targetUsername}</strong>
                        </>
                      )}{' '}· {formatShortDate(t.createdAt)}
                    </p>
                  </div>
                  <span className="border border-[#FFAA00] bg-[#291E08] px-2 py-0.5 font-pixel text-[9px] uppercase text-[#FFFF55]">
                    {t.status}
                  </span>
                </div>
                <p className="mc-panel-inset p-2.5 text-xs text-[#E2E8F0]">{t.description}</p>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={notes[t.id] ?? t.resolutionNote ?? ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    placeholder="Notă rezoluție..."
                    className="mc-input min-w-[180px] flex-1 py-1.5 text-xs"
                  />
                  <OreButton
                    variant="stone"
                    size="sm"
                    disabled={ticketBusyId === t.id}
                    onClick={() => handleUpdateTicket(t.id, 'in_progress')}
                  >
                    În Lucru
                  </OreButton>
                  <OreButton
                    variant="emerald"
                    size="sm"
                    disabled={ticketBusyId === t.id}
                    onClick={() => handleUpdateTicket(t.id, 'resolved')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Rezolvat
                  </OreButton>
                  <OreButton
                    variant="crimson"
                    size="sm"
                    disabled={ticketBusyId === t.id}
                    onClick={() => handleUpdateTicket(t.id, 'dismissed')}
                  >
                    Respinge
                  </OreButton>
                </div>
              </McWindow>
            ))}
            {tickets.length === 0 && (
              <McWindow className="p-10 text-center text-xs text-[#64748B]">
                Niciun tichet în această categorie.
              </McWindow>
            )}
          </div>
        </div>
      )}

      {/* 4. INSPECTOR JUCĂTOR & AUDIT */}
      {subTab === 'inspector' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <form onSubmit={handleInspectPlayer} className="flex gap-2">
              <input
                value={inspectQuery}
                onChange={(e) => setInspectQuery(e.target.value)}
                placeholder="Caută jucător după username..."
                className="mc-input py-1.5 text-xs"
              />
              <OreButton type="submit" variant="gold" size="sm" className="shrink-0">
                <Search className="h-3.5 w-3.5" />
                Inspectează
              </OreButton>
            </form>

            {inspected && (
              <McWindow className="space-y-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <McPlayerHead username={inspected.user.username} size={40} />
                    <div>
                      <h3 className="font-pixel text-sm font-bold text-white">
                        {inspected.user.displayName}{' '}
                        <span className="font-mono text-xs text-[#55FFFF]">
                          (@{inspected.user.username})
                        </span>
                      </h3>
                      <p className="text-[11px] text-[#94A3B8] num">
                        Rol: <strong className="text-[#FF55FF]">{inspected.user.role}</strong> ·{' '}
                        {formatGlaci(inspected.user.glaci)} G · {formatGlaci(inspected.user.shards)} Shards · Lv.{inspected.user.level}
                      </p>
                    </div>
                  </div>
                  {(inspected.user.mutedUntil || inspected.user.bannedUntil) && (
                    <span className="inline-flex items-center gap-1 border-2 border-[#FF5555] bg-[#361318] px-2 py-0.5 font-pixel text-[9px] text-[#FF5555]">
                      <AlertTriangle className="h-3 w-3" />
                      {inspected.user.bannedUntil ? 'BANNED' : 'MUTED'}
                    </span>
                  )}
                </div>

                {isMod && (
                  <form
                    onSubmit={handlePlayerAction}
                    className="mc-panel-inset grid gap-2.5 p-3.5 sm:grid-cols-2"
                  >
                    <div>
                      <label className="mb-1 block font-pixel text-[9px] text-[#FFAA00]">Acțiune</label>
                      <select
                        value={actionType}
                        onChange={(e) => setActionType(e.target.value as typeof actionType)}
                        className="mc-input py-1.5 text-xs"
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
                        <label className="mb-1 block font-pixel text-[9px] text-[#FFAA00]">Durată (min)</label>
                        <input
                          type="number"
                          min={1}
                          value={actionDuration}
                          onChange={(e) => setActionDuration(e.target.value)}
                          className="mc-input py-1.5 text-xs num"
                        />
                      </div>
                    )}

                    {(actionType === 'grant_glaci' || actionType === 'grant_shards') && (
                      <div>
                        <label className="mb-1 block font-pixel text-[9px] text-[#FFAA00]">Cantitate</label>
                        <input
                          type="number"
                          min={1}
                          value={actionAmount}
                          onChange={(e) => setActionAmount(e.target.value)}
                          className="mc-input py-1.5 text-xs num"
                        />
                      </div>
                    )}

                    {actionType === 'set_role' && isOwner && (
                      <div>
                        <label className="mb-1 block font-pixel text-[9px] text-[#FFAA00]">Rol Nou</label>
                        <select
                          value={actionRole}
                          onChange={(e) => setActionRole(e.target.value as Role)}
                          className="mc-input py-1.5 text-xs"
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
                      <label className="mb-1 block font-pixel text-[9px] text-[#FFAA00]">Motiv (3–200)</label>
                      <input
                        required
                        minLength={3}
                        maxLength={200}
                        value={actionReason}
                        onChange={(e) => setActionReason(e.target.value)}
                        className="mc-input py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex justify-end sm:col-span-2">
                      <OreButton type="submit" variant="crimson" size="sm" disabled={executingAction}>
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {executingAction ? '...' : 'Execută'}
                      </OreButton>
                    </div>
                  </form>
                )}

                <div>
                  <h4 className="mb-2 font-pixel text-[10px] text-[#94A3B8]">
                    Registru ({inspected.ledger.length})
                  </h4>
                  <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
                    {inspected.ledger.map((l) => (
                      <div key={l.id} className="mc-slot flex items-center justify-between px-2.5 py-1.5 text-xs">
                        <span className="truncate text-[#CBD5E1]">{l.note || l.kind}</span>
                        <span className={`font-mono font-bold num ${l.deltaGlaci >= 0 ? 'text-[#55FF55]' : 'text-[#FF5555]'}`}>
                          {l.deltaGlaci >= 0 ? '+' : ''}
                          {formatGlaci(l.deltaGlaci)} G
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </McWindow>
            )}
          </div>

          <McWindow className="h-fit space-y-3 p-4">
            <h3 className="font-pixel text-xs font-bold uppercase text-white">Audit Log Staff</h3>
            <McDivider />
            <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
              {auditEntries.map((a) => (
                <div key={a.id} className="mc-slot p-2 text-xs">
                  <div className="flex justify-between">
                    <span className="font-bold text-[#55FFFF]">{a.actorUsername}</span>
                    <span className="text-[10px] text-[#64748B]">{formatShortDate(a.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-[#F1F5F9]">
                    <span className="font-mono text-[#FFFF55]">{a.action}</span> → {a.target}
                  </p>
                </div>
              ))}
              {auditEntries.length === 0 && (
                <p className="py-4 text-center text-xs text-[#64748B]">Fără intrări recente.</p>
              )}
            </div>
          </McWindow>
        </div>
      )}

      {/* 5. AUTHENTIC MINECRAFT SERVER CONSOLE */}
      {subTab === 'console' && isAdmin && (
        <McWindow className="overflow-hidden">
          <div className="space-y-2.5 border-b-2 border-[#090B10] bg-[#161922] px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <span className="flex items-center gap-2 font-pixel text-[11px] font-bold text-[#55FF55]">
                <Terminal className="h-4 w-4" />
                Consolă RCON (/ws/live)
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <OreSwitch
                  checked={autoScroll}
                  onChange={setAutoScroll}
                  label="Auto-scroll"
                />
                <OreSwitch
                  checked={showTimestamps}
                  onChange={setShowTimestamps}
                  label="Timp"
                />
                <OreButton
                  variant="crimson"
                  size="sm"
                  onClick={() => setConsoleLines([])}
                  title="Golește consola"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </OreButton>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_RCON.map((cmd) => (
                <OreButton
                  key={cmd}
                  variant="stone"
                  size="sm"
                  onClick={() => sendRconCommand(cmd)}
                  className="font-mono normal-case"
                >
                  /{cmd}
                </OreButton>
              ))}
            </div>
          </div>

          <div
            ref={consoleContainerRef}
            className="h-80 space-y-1 overflow-y-auto bg-[#050608] p-3.5 font-mono text-xs"
          >
            {consoleLines.length === 0 ? (
              <p className="py-10 text-center text-[#64748B]">
                Consola este goală. Trimite o comandă RCON mai jos.
              </p>
            ) : (
              consoleLines.map((line) => (
                <div
                  key={line.id}
                  className={
                    line.kind === 'cmd'
                      ? 'text-[#FFFF55]'
                      : line.kind === 'err'
                        ? 'text-[#FF5555]'
                        : 'text-[#55FFFF]'
                  }
                >
                  {showTimestamps && (
                    <span className="mr-2 text-[#64748B]">
                      [{new Date(line.ts).toLocaleTimeString('ro-RO')}]
                    </span>
                  )}
                  {line.mock && (
                    <span className="mr-2 border border-[#FFAA00] bg-[#291E08] px-1 font-pixel text-[8px] text-[#FFFF55]">
                      MOCK
                    </span>
                  )}
                  <span className="whitespace-pre-wrap">{line.text}</span>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendRconCommand(rconCmd);
            }}
            className="flex gap-2 border-t-2 border-[#090B10] bg-[#161922] p-2.5"
          >
            <input
              value={rconCmd}
              onChange={(e) => setRconCmd(e.target.value)}
              maxLength={160}
              placeholder="Comandă RCON (ex: list, tps, say Salut)..."
              className="mc-input font-mono text-xs"
            />
            <OreButton
              type="submit"
              variant="emerald"
              size="md"
              disabled={!rconCmd.trim()}
              className="shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              Rulează
            </OreButton>
          </form>
        </McWindow>
      )}
    </div>
  );
}
