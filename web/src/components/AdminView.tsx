import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cpu,
  Database,
  FileCode2,
  FileDiff,
  Flag,
  HardDrive,
  History,
  Layers,
  Loader2,
  Lock,
  MemoryStick,
  Package,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  ShieldAlert,
  Sparkles,
  Terminal,
  Thermometer,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  ApiError,
  getRoleMeta,
  type AdminContentResponse,
  type AdminMonitoringResponse,
  type AdminPlayer,
  type AuditLogEntry,
  type ContentDomain,
  type ContentDraft,
  type ContentVersion,
  type ModerationReport,
  type User,
  type UserRole,
} from '../api';
import {
  formatDateTimeRo,
  formatDurationRo,
  formatGalbeni,
  formatNumber,
  formatRelativeTimeRo,
} from '../utils/format';
import { PlayerAvatar } from './PlayerAvatar';
import { IntegrationBanner, IntegrationStatusBadge } from './shared/IntegrationBanner';

export interface AdminViewProps {
  user: User;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

type AdminTab = 'monitoring' | 'players' | 'content' | 'audit';

interface ConsoleEntry {
  id: number;
  command: string;
  output: string;
  ok: boolean;
  time: string;
}

interface ContentDomainOption {
  id: string;
  label: string;
  apiDomain: ContentDomain;
  template: Record<string, unknown>;
}

const CONTENT_DOMAIN_OPTIONS: ContentDomainOption[] = [
  {
    id: 'items',
    label: 'Obiecte',
    apiDomain: 'items',
    template: {
      id: 'glacial_blade_t1',
      name: 'Lamă Glaciară',
      rarity: 'epic',
      category: 'Armă',
      requiredLevel: 15,
      damage: 42,
      description: 'Armă forjată din cristal de permafrost.',
    },
  },
  {
    id: 'classes',
    label: 'Clase',
    apiDomain: 'classes',
    template: {
      id: 'warden',
      name: 'Gardian Glaciar',
      role: 'Tanc & Protecție',
      baseHp: 140,
      baseDefense: 35,
    },
  },
  {
    id: 'abilities',
    label: 'Abilități',
    apiDomain: 'classes',
    template: {
      section: 'abilities',
      classId: 'warden',
      abilityId: 'frost_aegis',
      name: 'Egida Gheții',
      type: 'active',
      manaCost: 25,
      cooldownSec: 12,
      maxRank: 5,
    },
  },
  {
    id: 'skill_trees',
    label: 'Arbori de abilități',
    apiDomain: 'classes',
    template: {
      section: 'skill_trees',
      classId: 'warden',
      nodeId: 'bastion_core',
      branch: 'bastion',
      tier: 1,
      parentIds: [],
      unlockLevel: 5,
    },
  },
  {
    id: 'professions',
    label: 'Profesii',
    apiDomain: 'professions',
    template: {
      id: 'fierar',
      name: 'Fierar Runic',
      maxLevel: 50,
      recipes: [{ id: 'ingot_frost', requiredLevel: 5, output: 'Lingou Glaciar' }],
    },
  },
  {
    id: 'quests',
    label: 'Misiuni',
    apiDomain: 'quests',
    template: {
      id: 'quest_frost_patrol',
      title: 'Patrula Permafrostului',
      category: 'daily',
      recommendedLevel: 10,
      objective: 'Elimină 15 creaturi glaciare',
      rewardGalbeni: 350,
    },
  },
  {
    id: 'dungeons',
    label: 'Temnițe',
    apiDomain: 'dungeons',
    template: {
      id: 'frost_citadel',
      name: 'Citadela Înghețată',
      difficulty: 'eroic',
      partySize: '1–4 jucători',
      recommendedLevel: 25,
      rewardGalbeni: 1200,
    },
  },
  {
    id: 'bosses',
    label: 'Boși',
    apiDomain: 'bosses',
    template: {
      id: 'kryos_lord',
      name: 'Kryos, Stăpânul Ghețarilor',
      recommendedLevel: 35,
      rarity: 'mythic',
      hp: 45000,
    },
  },
  {
    id: 'drop_tables',
    label: 'Tabele de pradă',
    apiDomain: 'bosses',
    template: {
      section: 'drop_tables',
      bossId: 'kryos_lord',
      entries: [
        { itemId: 'glacial_core', chancePct: 12.5, rarity: 'legendary' },
        { itemId: 'frost_shard', chancePct: 65, rarity: 'rare' },
      ],
    },
  },
  {
    id: 'npc_shops',
    label: 'Magazine NPC',
    apiDomain: 'shops',
    template: {
      section: 'npc_shops',
      shopId: 'spawn_alchemist',
      npcName: 'Alchimistul Nordului',
      currency: 'Galbeni',
      items: [{ itemId: 'healing_elixir', priceGalbeni: 120 }],
    },
  },
  {
    id: 'events',
    label: 'Evenimente',
    apiDomain: 'events',
    template: {
      id: 'blizzard_surge',
      name: 'Furtuna Boreală',
      type: 'world_event',
      durationMinutes: 45,
      xpMultiplier: 1.5,
    },
  },
  {
    id: 'daily_rewards',
    label: 'Recompense zilnice',
    apiDomain: 'events',
    template: {
      section: 'daily_rewards',
      day: 1,
      rewardGalbeni: 150,
      bonusXp: 100,
    },
  },
  {
    id: 'seasons',
    label: 'Sezoane',
    apiDomain: 'seasons',
    template: {
      id: 'season_1',
      name: 'Sezonul I — Trezirea Ghețarilor',
      number: 1,
      theme: 'Cronicile Nordului',
      startsAt: '2026-01-01T00:00:00+02:00',
      endsAt: '2026-04-01T23:59:59+03:00',
    },
  },
  {
    id: 'cosmetics',
    label: 'Cosmetice',
    apiDomain: 'cosmetics',
    template: {
      id: 'title_frostborn',
      name: 'Titlu: Născut din Gheață',
      slot: 'titlu',
      rarity: 'epic',
      decorativeOnly: true,
      p2w: false,
    },
  },
];

const CAPABILITY_LABELS: Record<string, string> = {
  economy: 'Economie',
  rpg: 'RPG & Clase',
  professions: 'Profesii',
  quests: 'Misiuni',
  dungeons: 'Temnițe',
  guilds: 'Bresle',
  chatBridge: 'Bridge Chat',
  graves: 'Morminte',
  pvp: 'Arenă PvP',
  deliveries: 'Livrări',
  contentPublish: 'Publicare Conținut',
  rcon: 'RCON',
  telemetry: 'Telemetrie',
  syncing: 'Sincronizare',
};

interface DiffLine {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

function computeSimpleJsonDiff(
  prevObj: Record<string, unknown> | null,
  nextObj: Record<string, unknown> | null,
): DiffLine[] {
  const prevLines = prevObj ? JSON.stringify(prevObj, null, 2).split('\n') : [];
  const nextLines = nextObj ? JSON.stringify(nextObj, null, 2).split('\n') : [];

  const prevSet = new Set(prevLines);
  const nextSet = new Set(nextLines);
  const out: DiffLine[] = [];

  for (const line of prevLines) {
    if (!nextSet.has(line)) {
      out.push({ kind: 'removed', text: line });
    }
  }
  for (const line of nextLines) {
    if (!prevSet.has(line)) {
      out.push({ kind: 'added', text: line });
    } else {
      out.push({ kind: 'same', text: line });
    }
  }
  return out;
}

export function AdminView({ user, onNotify }: AdminViewProps) {
  const isOwner = user.role === 'owner';
  const isAdminPlus = user.role === 'admin' || user.role === 'owner';

  const [activeTab, setActiveTab] = useState<AdminTab>('monitoring');

  // ── Monitoring State ───────────────────────────────────────────────────────
  const [monitoring, setMonitoring] = useState<AdminMonitoringResponse | null>(null);
  const [monitoringLoading, setMonitoringLoading] = useState(true);
  const [monitoringRefreshing, setMonitoringRefreshing] = useState(false);

  const [broadcastInput, setBroadcastInput] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const [commandInput, setCommandInput] = useState('');
  const [runningCommand, setRunningCommand] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const logSeqRef = useRef(0);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  // ── Players & Moderation State ─────────────────────────────────────────────
  const [playerQuery, setPlayerQuery] = useState('');
  const [players, setPlayers] = useState<AdminPlayer[]>([]);
  const [playersLoading, setPlayersLoading] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<AdminPlayer | null>(null);
  const [roleDraft, setRoleDraft] = useState<UserRole>('player');
  const [savingRole, setSavingRole] = useState(false);

  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportFilter, setReportFilter] = useState<'open' | 'resolved' | 'dismissed' | 'all'>('open');
  const [resolutionNotes, setResolutionNotes] = useState<Record<number, string>>({});
  const [resolvingReportId, setResolvingReportId] = useState<number | null>(null);

  // ── Content Editor State ───────────────────────────────────────────────────
  const [selectedOptionId, setSelectedOptionId] = useState<string>('items');
  const selectedOption = useMemo(
    () => CONTENT_DOMAIN_OPTIONS.find((o) => o.id === selectedOptionId) ?? CONTENT_DOMAIN_OPTIONS[0],
    [selectedOptionId],
  );
  const [contentData, setContentData] = useState<AdminContentResponse | null>(null);
  const [versions, setVersions] = useState<ContentVersion[]>([]);
  const [contentLoading, setContentLoading] = useState(false);

  const [draftName, setDraftName] = useState('');
  const [quickId, setQuickId] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDesc, setQuickDesc] = useState('');
  const [jsonText, setJsonText] = useState(() =>
    JSON.stringify(CONTENT_DOMAIN_OPTIONS[0].template, null, 2),
  );
  const [savingDraft, setSavingDraft] = useState(false);
  const [selectedDraftId, setSelectedDraftId] = useState<number | null>(null);
  const [validatingDraftId, setValidatingDraftId] = useState<number | null>(null);
  const [publishingDraftId, setPublishingDraftId] = useState<number | null>(null);
  const [rollbackPreviewVersion, setRollbackPreviewVersion] = useState<ContentVersion | null>(null);

  // ── Audit Log State ────────────────────────────────────────────────────────
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditRoleFilter, setAuditRoleFilter] = useState<string>('all');

  // ── Loaders ────────────────────────────────────────────────────────────────
  const loadMonitoring = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setMonitoringRefreshing(true);
      else setMonitoringLoading(true);
      try {
        const res = await api.adminMonitoring();
        setMonitoring(res);
      } catch (err) {
        onNotify(
          err instanceof ApiError ? err.message : 'Nu s-au putut încărca datele de monitorizare.',
          'error',
        );
      } finally {
        setMonitoringLoading(false);
        setMonitoringRefreshing(false);
      }
    },
    [onNotify],
  );

  const loadPlayers = useCallback(
    async (query = '') => {
      setPlayersLoading(true);
      try {
        const res = await api.adminPlayers(query.trim() || undefined);
        setPlayers(res.players);
      } catch (err) {
        onNotify(
          err instanceof ApiError ? err.message : 'Nu s-a putut încărca lista de jucători.',
          'error',
        );
      } finally {
        setPlayersLoading(false);
      }
    },
    [onNotify],
  );

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const res = await api.adminReports();
      setReports(res.reports);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-au putut încărca raportările.',
        'error',
      );
    } finally {
      setReportsLoading(false);
    }
  }, [onNotify]);

  const loadContentDomain = useCallback(
    async (domain: ContentDomain) => {
      setContentLoading(true);
      try {
        const [cRes, vRes] = await Promise.all([
          api.adminContent(domain),
          api.adminContentVersions(domain),
        ]);
        setContentData(cRes);
        setVersions(vRes.versions);
        setSelectedDraftId(cRes.drafts[0]?.id ?? null);
        setRollbackPreviewVersion(null);
      } catch (err) {
        onNotify(
          err instanceof ApiError ? err.message : 'Nu s-a putut încărca editorul de conținut.',
          'error',
        );
      } finally {
        setContentLoading(false);
      }
    },
    [onNotify],
  );

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await api.adminAuditLogs();
      setAuditLogs(res.logs);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut încărca jurnalul de audit.',
        'error',
      );
    } finally {
      setAuditLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (activeTab === 'monitoring') {
      void loadMonitoring(false);
    } else if (activeTab === 'players') {
      void loadPlayers(playerQuery);
      void loadReports();
    } else if (activeTab === 'content' && isAdminPlus) {
      void loadContentDomain(selectedOption.apiDomain);
    } else if (activeTab === 'audit' && isAdminPlus) {
      void loadAuditLogs();
    }
  }, [
    activeTab,
    isAdminPlus,
    selectedOption.apiDomain,
    loadMonitoring,
    loadPlayers,
    loadReports,
    loadContentDomain,
    loadAuditLogs,
  ]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [consoleLogs.length]);

  // ── Handlers ───────────────────────────────────────────────────────────────
  async function handleBroadcast(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = broadcastInput.trim();
    if (!message || sendingBroadcast || !isAdminPlus) return;
    setSendingBroadcast(true);
    try {
      const res = await api.adminBroadcast(message);
      setBroadcastInput('');
      onNotify(
        res.relayedToMc
          ? 'Anunțul a fost trimis către portal și serverul Minecraft.'
          : 'Anunțul a fost trimis către utilizatorii conectați pe portal.',
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut trimite anunțul global.',
        'error',
      );
    } finally {
      setSendingBroadcast(false);
    }
  }

  async function handleConsoleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const command = commandInput.trim();
    if (!command || runningCommand || !monitoring?.rawConsoleAllowed) return;
    setRunningCommand(true);
    const time = new Date().toLocaleTimeString('ro-RO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    try {
      const res = await api.adminConsole(command);
      logSeqRef.current += 1;
      setConsoleLogs((prev) => [
        ...prev.slice(-49),
        { id: logSeqRef.current, command, output: res.output || '(fără răspuns)', ok: res.ok, time },
      ]);
      setCommandInput('');
    } catch (err) {
      logSeqRef.current += 1;
      setConsoleLogs((prev) => [
        ...prev.slice(-49),
        {
          id: logSeqRef.current,
          command,
          output: err instanceof ApiError ? err.message : 'Comanda a eșuat.',
          ok: false,
          time,
        },
      ]);
    } finally {
      setRunningCommand(false);
    }
  }

  function handleSelectPlayer(player: AdminPlayer) {
    setSelectedPlayer(player);
    setRoleDraft(player.role);
  }

  async function handleSaveRole() {
    if (!isOwner || !selectedPlayer || savingRole) return;
    setSavingRole(true);
    try {
      await api.adminSetRole(selectedPlayer.username, roleDraft);
      onNotify(`Rolul jucătorului ${selectedPlayer.username} a fost actualizat la ${roleDraft}.`);
      setSelectedPlayer((prev) => (prev ? { ...prev, role: roleDraft } : null));
      setPlayers((prev) =>
        prev.map((p) => (p.username === selectedPlayer.username ? { ...p, role: roleDraft } : p)),
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut actualiza rolul jucătorului.',
        'error',
      );
    } finally {
      setSavingRole(false);
    }
  }

  async function handleResolveReport(reportId: number, status: 'resolved' | 'dismissed') {
    if (resolvingReportId !== null) return;
    setResolvingReportId(reportId);
    try {
      await api.resolveReport(reportId, status, (resolutionNotes[reportId] ?? '').trim());
      onNotify(
        status === 'resolved'
          ? `Raportarea #${reportId} a fost marcată ca rezolvată.`
          : `Raportarea #${reportId} a fost respinsă.`,
      );
      await loadReports();
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut procesa raportarea.',
        'error',
      );
    } finally {
      setResolvingReportId(null);
    }
  }

  function handleSelectDomainOption(optionId: string) {
    const opt = CONTENT_DOMAIN_OPTIONS.find((o) => o.id === optionId);
    if (!opt) return;
    setSelectedOptionId(optionId);
    setJsonText(JSON.stringify(opt.template, null, 2));
    setDraftName(`${opt.label} — ciornă nouă`);
    setQuickId(typeof opt.template.id === 'string' ? opt.template.id : '');
    setQuickTitle(
      typeof opt.template.name === 'string'
        ? opt.template.name
        : typeof opt.template.title === 'string'
          ? opt.template.title
          : '',
    );
    setQuickDesc(typeof opt.template.description === 'string' ? opt.template.description : '');
  }

  function handleApplyQuickFieldsToJson() {
    try {
      const current = JSON.parse(jsonText) as Record<string, unknown>;
      const updated: Record<string, unknown> = { ...current };
      if (quickId.trim()) updated.id = quickId.trim();
      if (quickTitle.trim()) {
        if ('title' in updated) updated.title = quickTitle.trim();
        else updated.name = quickTitle.trim();
      }
      if (quickDesc.trim()) updated.description = quickDesc.trim();
      setJsonText(JSON.stringify(updated, null, 2));
      onNotify('Câmpurile rapide au fost aplicate în payload-ul JSON.');
    } catch {
      onNotify('JSON-ul curent conține erori de sintaxă și nu poate fi actualizat automat.', 'error');
    }
  }

  const parsedEditorJson = useMemo<{ ok: true; value: Record<string, unknown> } | { ok: false; error: string }>(() => {
    try {
      const parsed = JSON.parse(jsonText) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'Payload-ul trebuie să fie un obiect JSON valid ({ ... }).' };
      }
      return { ok: true, value: parsed as Record<string, unknown> };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Sintaxă JSON invalidă.',
      };
    }
  }, [jsonText]);

  async function handleCreateDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsedEditorJson.ok || savingDraft) return;
    const name = draftName.trim() || `${selectedOption.label} — ${new Date().toLocaleDateString('ro-RO')}`;
    setSavingDraft(true);
    try {
      const res = await api.adminCreateDraft(selectedOption.apiDomain, {
        name,
        payload: parsedEditorJson.value,
      });
      onNotify(`Ciorna „${res.draft.name}” a fost salvată.`);
      await loadContentDomain(selectedOption.apiDomain);
      setSelectedDraftId(res.draft.id);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut salva ciorna de conținut.',
        'error',
      );
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleValidateDraft(draft: ContentDraft) {
    if (validatingDraftId !== null) return;
    setValidatingDraftId(draft.id);
    try {
      const res = await api.adminValidateDraft(selectedOption.apiDomain, draft.id);
      if (res.errors.length === 0) {
        onNotify(`Ciorna #${draft.id} a trecut validarea fără erori.`);
      } else {
        onNotify(`Validare cu ${res.errors.length} erori: ${res.errors[0]}`, 'error');
      }
      await loadContentDomain(selectedOption.apiDomain);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Validarea ciornei a eșuat.', 'error');
    } finally {
      setValidatingDraftId(null);
    }
  }

  async function handlePublishDraft(draft: ContentDraft) {
    if (!contentData?.publishEnabled || publishingDraftId !== null) return;
    setPublishingDraftId(draft.id);
    try {
      const res = await api.adminPublishDraft(selectedOption.apiDomain, draft.id);
      onNotify(`Versiunea v${res.versionNumber} a fost publicată în joc.`);
      await loadContentDomain(selectedOption.apiDomain);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Publicarea a eșuat.', 'error');
    } finally {
      setPublishingDraftId(null);
    }
  }

  function handlePrepareRollback(version: ContentVersion) {
    setRollbackPreviewVersion(version);
    setDraftName(`Rollback la v${version.versionNumber} (${selectedOption.label})`);
    setJsonText(JSON.stringify(version.payload, null, 2));
    onNotify(
      `Payload-ul versiunii v${version.versionNumber} a fost încărcat în editor pentru pregătirea rollback-ului.`,
    );
  }

  // ── Derived Data ───────────────────────────────────────────────────────────
  const visibleTabs: { id: AdminTab; label: string; icon: typeof Activity }[] = [
    { id: 'monitoring', label: 'Monitorizare Server', icon: Activity },
    { id: 'players', label: 'Jucători & Moderare', icon: Users },
    ...(isAdminPlus
      ? [
          { id: 'content' as const, label: 'Editor Conținut', icon: FileCode2 },
          { id: 'audit' as const, label: 'Audit Log', icon: ClipboardList },
        ]
      : []),
  ];

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return reports;
    return reports.filter((r) => r.status === reportFilter);
  }, [reports, reportFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditRoleFilter !== 'all' && entry.actorRole !== auditRoleFilter) return false;
      if (!q) return true;
      return (
        entry.actorName.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.targetType.toLowerCase().includes(q) ||
        (entry.targetId ?? '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditRoleFilter]);

  const selectedDraft = useMemo(
    () => contentData?.drafts.find((d) => d.id === selectedDraftId) ?? null,
    [contentData, selectedDraftId],
  );

  const latestVersionObj = versions[0] ?? null;
  const diffLines = useMemo(() => {
    const targetPayload = selectedDraft?.payload ?? (parsedEditorJson.ok ? parsedEditorJson.value : null);
    return computeSimpleJsonDiff(latestVersionObj?.payload ?? null, targetPayload);
  }, [latestVersionObj, selectedDraft, parsedEditorJson]);

  const roleMeta = getRoleMeta(user.role);

  return (
    <div className="space-y-6 animate-panel-in">
      {/* Header + RBAC Role Badge */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
              Panou Administrare & Staff
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleMeta.className}`}
            >
              <Shield className="h-3 w-3" />
              {roleMeta.label}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Monitorizare server, moderare jucători, editor de conținut versionat și audit complet.
          </p>
        </div>
      </div>

      {/* RBAC-Aware Tab Strip */}
      <div
        role="tablist"
        aria-label="Secțiuni administrare"
        className="inline-flex w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#13161D] p-1 sm:w-auto"
      >
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors sm:px-4 ${
                active
                  ? 'bg-[#F8FAFC] text-[#0C0E12]'
                  : 'text-[#94A3B8] hover:bg-[#1A1E28] hover:text-[#F8FAFC]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#0C0E12]' : 'text-[#64748B]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 1: MONITORING
      ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'monitoring' && (
        <div className="space-y-6">
          {monitoringLoading && !monitoring ? (
            <div className="flex items-center justify-center py-20 text-sm text-[#94A3B8]">
              <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#38BDF8]" />
              Se încarcă telemetria serverului...
            </div>
          ) : monitoring ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <IntegrationStatusBadge
                  status={monitoring.integration.status}
                  label={monitoring.integration.statusLabel}
                  lastSyncedAt={monitoring.integration.lastHeartbeatAt}
                />
                <button
                  type="button"
                  onClick={() => void loadMonitoring(true)}
                  disabled={monitoringRefreshing}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#13161D] px-3.5 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#38BDF8]/40 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${monitoringRefreshing ? 'animate-spin' : ''}`} />
                  Actualizează telemetria
                </button>
              </div>

              {monitoring.integration.status !== 'connected' && (
                <IntegrationBanner
                  status={monitoring.integration.status}
                  title={monitoring.integration.statusLabel}
                  lastSyncedAt={monitoring.integration.lastHeartbeatAt}
                  description="Telemetria hardware și de joc (CPU, RAM, temperatură, disc, TPS, MSPT, chunk-uri, entități) afișează „—” până când IceLegendsCore transmite valori reale."
                />
              )}

              {/* Honest Telemetry Grid (ZERO mock values!) */}
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {[
                  {
                    label: 'Utilizare CPU',
                    value:
                      monitoring.integration.cpuUsage !== null
                        ? `${monitoring.integration.cpuUsage.toFixed(1)}%`
                        : '—',
                    icon: Cpu,
                    color: 'text-[#38BDF8]',
                  },
                  {
                    label: 'Memorie RAM',
                    value:
                      monitoring.integration.ramUsedMb !== null &&
                      monitoring.integration.ramMaxMb !== null
                        ? `${formatNumber(monitoring.integration.ramUsedMb)} / ${formatNumber(monitoring.integration.ramMaxMb)} MB`
                        : '—',
                    icon: MemoryStick,
                    color: 'text-[#C084FC]',
                  },
                  {
                    label: 'Temperatură server',
                    value:
                      monitoring.integration.temperatureC !== null
                        ? `${monitoring.integration.temperatureC.toFixed(1)} °C`
                        : '—',
                    icon: Thermometer,
                    color: 'text-amber-300',
                  },
                  {
                    label: 'Utilizare disc',
                    value:
                      monitoring.integration.diskUsagePct !== null
                        ? `${monitoring.integration.diskUsagePct.toFixed(1)}%`
                        : '—',
                    icon: HardDrive,
                    color: 'text-emerald-300',
                  },
                  {
                    label: 'TPS real',
                    value:
                      monitoring.integration.tps !== null
                        ? monitoring.integration.tps.toFixed(2)
                        : '—',
                    icon: Activity,
                    color: 'text-emerald-400',
                  },
                  {
                    label: 'MSPT real',
                    value:
                      monitoring.integration.mspt !== null
                        ? `${monitoring.integration.mspt.toFixed(1)} ms`
                        : '—',
                    icon: Clock,
                    color: 'text-amber-300',
                  },
                  {
                    label: 'Jucători online',
                    value:
                      monitoring.integration.playersOnline !== null
                        ? monitoring.integration.maxPlayers !== null
                          ? `${formatNumber(monitoring.integration.playersOnline)} / ${formatNumber(monitoring.integration.maxPlayers)}`
                          : formatNumber(monitoring.integration.playersOnline)
                        : '—',
                    icon: Users,
                    color: 'text-[#7DD3FC]',
                  },
                  {
                    label: 'Chunk-uri încărcate',
                    value:
                      monitoring.integration.loadedChunks !== null
                        ? formatNumber(monitoring.integration.loadedChunks)
                        : '—',
                    icon: Layers,
                    color: 'text-sky-300',
                  },
                  {
                    label: 'Număr entități',
                    value:
                      monitoring.integration.entityCount !== null
                        ? formatNumber(monitoring.integration.entityCount)
                        : '—',
                    icon: Sparkles,
                    color: 'text-violet-300',
                  },
                  {
                    label: 'Uptime server',
                    value:
                      monitoring.integration.uptimeSec !== null
                        ? formatDurationRo(monitoring.integration.uptimeSec)
                        : '—',
                    icon: Server,
                    color: 'text-[#38BDF8]',
                  },
                  {
                    label: 'Stare backup',
                    value: monitoring.integration.backupStatus ?? '—',
                    icon: Database,
                    color: 'text-emerald-300',
                  },
                  {
                    label: 'Versiune server',
                    value: monitoring.integration.version ?? '—',
                    icon: Shield,
                    color: 'text-[#CBD5E1]',
                  },
                ].map((metric) => {
                  const Icon = metric.icon;
                  return (
                    <div
                      key={metric.label}
                      className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-4"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                        <Icon className={`h-3.5 w-3.5 ${metric.color}`} />
                        <span>{metric.label}</span>
                      </div>
                      <p className="mt-2 truncate font-mono text-lg font-bold tabular-nums text-[#F8FAFC]">
                        {metric.value}
                      </p>
                    </div>
                  );
                })}
              </section>

              {/* Platform DB Metrics */}
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-xl border border-white/[0.07] bg-[#13161D] px-4 py-3">
                  <span className="text-[11px] text-[#94A3B8]">Conturi portal</span>
                  <p className="mt-1 font-mono text-base font-bold text-[#F8FAFC]">
                    {formatNumber(monitoring.metrics.totalUsers)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#13161D] px-4 py-3">
                  <span className="text-[11px] text-[#94A3B8]">Conturi MC asociate</span>
                  <p className="mt-1 font-mono text-base font-bold text-emerald-300">
                    {formatNumber(monitoring.metrics.linkedUsers)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#13161D] px-4 py-3">
                  <span className="text-[11px] text-[#94A3B8]">Galbeni în portofele</span>
                  <p className="mt-1 font-mono text-base font-bold text-[#FBBF24]">
                    {formatNumber(monitoring.metrics.totalWalletCoins)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#13161D] px-4 py-3">
                  <span className="text-[11px] text-[#94A3B8]">Galbeni în bancă</span>
                  <p className="mt-1 font-mono text-base font-bold text-[#7DD3FC]">
                    {formatNumber(monitoring.metrics.totalBankCoins)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#13161D] px-4 py-3">
                  <span className="text-[11px] text-[#94A3B8]">Raportări deschise</span>
                  <p className="mt-1 font-mono text-base font-bold text-rose-300">
                    {formatNumber(monitoring.metrics.openReports)}
                  </p>
                </div>
              </section>

              {/* Integration Capabilities Health */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Stare capabilități IceLegendsCore
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(monitoring.integration.capabilities).map(([key, enabled]) => (
                    <span
                      key={key}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                        enabled
                          ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
                          : 'border-white/[0.08] bg-[#0C0E12] text-[#64748B]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          enabled ? 'bg-emerald-400' : 'bg-[#64748B]'
                        }`}
                      />
                      {CAPABILITY_LABELS[key] ?? key}
                    </span>
                  ))}
                </div>
              </section>

              {/* Broadcast Form (Admin+) */}
              {isAdminPlus && (
                <form
                  onSubmit={handleBroadcast}
                  className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#13161D] p-4 sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="flex flex-1 items-center gap-3">
                    <Radio className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                    <input
                      type="text"
                      value={broadcastInput}
                      onChange={(e) => setBroadcastInput(e.target.value)}
                      placeholder="Trimite un anunț global către toți jucătorii (portal + Minecraft)..."
                      maxLength={240}
                      className="w-full bg-transparent text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendingBroadcast || !broadcastInput.trim()}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#38BDF8] px-5 py-2.5 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
                  >
                    {sendingBroadcast && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Trimite anunț
                  </button>
                </form>
              )}

              {/* Console Section — Disabled by Default Notice */}
              {!monitoring.rawConsoleAllowed ? (
                <section className="flex items-start gap-3.5 rounded-2xl border border-amber-400/25 bg-[#13161D] p-5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/10 text-amber-300">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
                      Consola serverului (RCON) este dezactivată implicit
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                      Din motive de securitate, execuția directă de comenzi brute din browser este
                      dezactivată în configurația standard. Folosește acțiunile structurate cu audit
                      (anunțuri, moderare, editor conținut) sau activează explicit consola RCON din
                      variabilele de mediu ale backend-ului.
                    </p>
                  </div>
                </section>
              ) : (
                isOwner && (
                  <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#090B0F]">
                    <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#13161D] px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Terminal className="h-4 w-4 text-[#38BDF8]" />
                        <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                          Consolă Server (Owner)
                        </h2>
                      </div>
                      <span className="font-mono text-[11px] text-[#94A3B8]">
                        {monitoring.rconConnected ? 'RCON Conectat' : 'RCON Deconectat'}
                      </span>
                    </div>

                    <div className="h-56 overflow-y-auto px-5 py-4 font-mono text-xs leading-relaxed">
                      {consoleLogs.length === 0 ? (
                        <p className="text-[#64748B]">
                          Consola este activă. Toate comenzile sunt înregistrate în Audit Log.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {consoleLogs.map((entry) => (
                            <div key={entry.id}>
                              <div className="flex items-center gap-2 text-[#7DD3FC]">
                                <span className="text-[#64748B]">[{entry.time}]</span>
                                <span>&gt;</span>
                                <span>{entry.command}</span>
                              </div>
                              <pre
                                className={`mt-1 whitespace-pre-wrap break-words pl-4 ${
                                  entry.ok ? 'text-[#CBD5E1]' : 'text-rose-300'
                                }`}
                              >
                                {entry.output}
                              </pre>
                            </div>
                          ))}
                          <div ref={logEndRef} />
                        </div>
                      )}
                    </div>

                    <form
                      onSubmit={handleConsoleSubmit}
                      className="flex items-center gap-3 border-t border-white/[0.07] bg-[#0C0E12] px-5 py-3"
                    >
                      <span className="font-mono text-sm text-[#38BDF8]">&gt;</span>
                      <input
                        type="text"
                        value={commandInput}
                        onChange={(e) => setCommandInput(e.target.value)}
                        placeholder="Introdu comanda..."
                        className="flex-1 bg-transparent font-mono text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none"
                      />
                      <button
                        type="submit"
                        disabled={runningCommand || !commandInput.trim()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1E28] px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-white/[0.2] disabled:opacity-50"
                      >
                        {runningCommand && <Loader2 className="h-3 w-3 animate-spin" />}
                        Execută
                      </button>
                    </form>
                  </section>
                )
              )}
            </>
          ) : null}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 2: PLAYERS & MODERATION
      ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'players' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Players Search & Table */}
            <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161D] lg:col-span-7">
              <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center">
                <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                  Jucători ({players.length})
                </h2>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadPlayers(playerQuery);
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1 sm:w-56 sm:flex-none">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={playerQuery}
                      onChange={(e) => setPlayerQuery(e.target.value)}
                      placeholder="Caută după nume sau UUID..."
                      className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] py-1.5 pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={playersLoading}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#38BDF8]/40"
                  >
                    {playersLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      'Caută'
                    )}
                  </button>
                </form>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <th className="px-5 py-3">Jucător</th>
                      <th className="px-4 py-3">Rol</th>
                      <th className="px-4 py-3 text-right">Portofel</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {playersLoading && players.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-10 text-center text-[#94A3B8]">
                          Se caută jucătorii...
                        </td>
                      </tr>
                    ) : players.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-10 text-center text-[#64748B]">
                          Niciun jucător găsit.
                        </td>
                      </tr>
                    ) : (
                      players.map((p) => {
                        const rMeta = getRoleMeta(p.role);
                        const selected = selectedPlayer?.username === p.username;
                        return (
                          <tr
                            key={p.username}
                            onClick={() => handleSelectPlayer(p)}
                            className={`cursor-pointer transition-colors ${
                              selected ? 'bg-[#38BDF8]/10' : 'hover:bg-[#1A1E28]/50'
                            }`}
                          >
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-2.5">
                                <PlayerAvatar
                                  username={p.minecraftName ?? p.username}
                                  size={28}
                                  className="rounded-lg"
                                />
                                <div>
                                  <p className="font-semibold text-[#F8FAFC]">{p.username}</p>
                                  <p className="text-[10px] text-[#94A3B8]">
                                    {p.minecraftLinked
                                      ? `MC: ${p.minecraftName ?? 'Asociat'}`
                                      : 'MC neasociat'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${rMeta.className}`}
                              >
                                {rMeta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-[#FBBF24]">
                              {formatNumber(p.coins)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    p.online ? 'bg-emerald-400' : 'bg-[#64748B]'
                                  }`}
                                />
                                {p.online ? 'Online' : 'Offline'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Player Inspector */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-[#38BDF8]" />
                  <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                    Inspector Jucător
                  </h2>
                </div>
                {selectedPlayer && (
                  <button
                    type="button"
                    onClick={() => setSelectedPlayer(null)}
                    className="rounded-lg p-1 text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]"
                    aria-label="Închide inspectorul"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {!selectedPlayer ? (
                <div className="rounded-xl border border-dashed border-white/[0.08] py-14 text-center text-xs text-[#94A3B8]">
                  Selectează un jucător din tabel pentru a-i inspecta profilul, economia, starea
                  asocierii Minecraft și rolul.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <PlayerAvatar
                      username={selectedPlayer.minecraftName ?? selectedPlayer.username}
                      size={44}
                      className="rounded-xl"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-display text-base font-bold text-[#F8FAFC]">
                        {selectedPlayer.username}
                      </p>
                      <p className="truncate font-mono text-[11px] text-[#94A3B8]">
                        UUID: {selectedPlayer.minecraftUuid ?? 'Neasociat'}
                      </p>
                    </div>
                  </div>

                  {/* Economy & RPG Summary */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3">
                      <span className="text-[10px] text-[#94A3B8]">Portofel</span>
                      <p className="mt-0.5 font-mono font-bold text-[#FBBF24]">
                        {formatGalbeni(selectedPlayer.coins)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3">
                      <span className="text-[10px] text-[#94A3B8]">Bancă</span>
                      <p className="mt-0.5 font-mono font-bold text-[#7DD3FC]">
                        {formatGalbeni(selectedPlayer.bankCoins ?? 0)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3">
                      <span className="text-[10px] text-[#94A3B8]">Rezervat (licitații)</span>
                      <p className="mt-0.5 font-mono font-bold text-[#E2E8F0]">
                        {formatGalbeni(selectedPlayer.reservedCoins ?? 0)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3">
                      <span className="text-[10px] text-[#94A3B8]">Nivel RPG</span>
                      <p className="mt-0.5 font-mono font-bold text-[#F8FAFC]">
                        {selectedPlayer.level ?? '—'}
                      </p>
                    </div>
                  </div>

                  {/* Inventory Preview Notice */}
                  <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/60 p-3.5 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-[#E2E8F0]">
                      <Package className="h-3.5 w-3.5 text-[#38BDF8]" />
                      Previzualizare inventar & echipament
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
                      Inventarul live din joc devine vizibil automat pentru staff odată cu activarea
                      sincronizării de inventar IceLegendsCore.
                    </p>
                  </div>

                  {/* Owner-Only Role Management */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#0C0E12]/80 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F8FAFC]">
                        Administrare rol
                      </span>
                      {!isOwner && (
                        <span className="text-[10px] text-amber-300">Doar Owner</span>
                      )}
                    </div>
                    {isOwner ? (
                      <div className="mt-2.5 flex items-center gap-2">
                        <select
                          value={roleDraft}
                          onChange={(e) => setRoleDraft(e.target.value as UserRole)}
                          className="flex-1 rounded-xl border border-white/[0.1] bg-[#13161D] px-3 py-2 text-xs text-[#F8FAFC] outline-none focus:border-[#38BDF8]/50"
                        >
                          <option value="player">Jucător (player)</option>
                          <option value="mod">Moderator (mod)</option>
                          <option value="admin">Admin (admin)</option>
                          <option value="owner">Owner (owner)</option>
                        </select>
                        <button
                          type="button"
                          disabled={savingRole || roleDraft === selectedPlayer.role}
                          onClick={() => void handleSaveRole()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
                        >
                          {savingRole && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Salvează
                        </button>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-[11px] text-[#94A3B8]">
                        Modificarea rolurilor staff este permisă exclusiv conturilor cu rol de Owner.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Moderation Reports Queue */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Flag className="h-4 w-4 text-rose-400" />
                <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                  Coadă Raportări Moderare ({filteredReports.length})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'open' as const, label: 'Deschise' },
                  { id: 'resolved' as const, label: 'Rezolvate' },
                  { id: 'dismissed' as const, label: 'Respinse' },
                  { id: 'all' as const, label: 'Toate' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReportFilter(f.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      reportFilter === f.id
                        ? 'border-[#F8FAFC] bg-[#F8FAFC] text-[#0C0E12]'
                        : 'border-white/[0.08] bg-[#0C0E12] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {reportsLoading && reports.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#94A3B8]">Se încarcă raportările...</p>
            ) : filteredReports.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.08] py-10 text-center text-xs text-[#94A3B8]">
                Nu există raportări în această categorie.
              </p>
            ) : (
              <div className="space-y-3">
                {filteredReports.map((rep) => {
                  const isOpen = rep.status === 'open';
                  return (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-white/[0.08] bg-[#0C0E12]/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-[#64748B]">#{rep.id}</span>
                          <span className="rounded-md border border-rose-400/25 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-rose-200">
                            {rep.category}
                          </span>
                          <span className="text-[#CBD5E1]">
                            <strong className="text-[#F8FAFC]">{rep.reporterName}</strong> a
                            raportat pe{' '}
                            <strong className="text-rose-200">{rep.targetName}</strong>
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#94A3B8]">
                          {formatDateTimeRo(rep.createdAt)}
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-[#E2E8F0]">{rep.reason}</p>

                      {isOpen ? (
                        <div className="mt-3 flex flex-col gap-2 border-t border-white/[0.06] pt-3 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            value={resolutionNotes[rep.id] ?? ''}
                            onChange={(e) =>
                              setResolutionNotes((prev) => ({
                                ...prev,
                                [rep.id]: e.target.value,
                              }))
                            }
                            placeholder="Notă de rezoluție (opțional)..."
                            className="flex-1 rounded-xl border border-white/[0.08] bg-[#13161D] px-3 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={resolvingReportId === rep.id}
                              onClick={() => void handleResolveReport(rep.id, 'resolved')}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Rezolvă
                            </button>
                            <button
                              type="button"
                              disabled={resolvingReportId === rep.id}
                              onClick={() => void handleResolveReport(rep.id, 'dismissed')}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                              Respinge
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2.5 border-t border-white/[0.06] pt-2 text-[11px] text-[#94A3B8]">
                          Status: <strong className="text-[#E2E8F0]">{rep.status}</strong> · Procesat
                          de <strong className="text-[#E2E8F0]">{rep.resolvedBy ?? '—'}</strong>
                          {rep.resolutionNote ? ` · Notă: ${rep.resolutionNote}` : ''}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 3: CONTENT EDITOR (ADMIN+)
      ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'content' && isAdminPlus && (
        <div className="space-y-6">
          {/* Domain Selector */}
          <div className="flex flex-wrap gap-1.5">
            {CONTENT_DOMAIN_OPTIONS.map((opt) => {
              const active = opt.id === selectedOptionId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectDomainOption(opt.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#7DD3FC]'
                      : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {contentData && !contentData.publishEnabled && (
            <IntegrationBanner
              status={contentData.integrationStatus}
              compact
              title="Publicarea conținutului în joc este dezactivată momentan"
              description="Poți crea, valida și compara ciorne în siguranță. Publicarea către serverul Minecraft se activează automat când IceLegendsCore raportează capabilitatea contentPublish."
            />
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Draft Creator + Form/JSON Editor */}
            <form
              onSubmit={handleCreateDraft}
              className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-[#38BDF8]" />
                  <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                    Editor Ciornă — {selectedOption.label}
                  </h2>
                </div>
                <span className="rounded-md border border-white/[0.08] bg-[#0C0E12] px-2 py-0.5 font-mono text-[10px] text-[#94A3B8]">
                  domeniu API: {selectedOption.apiDomain}
                </span>
              </div>

              {rollbackPreviewVersion && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <span>
                    Pregătire rollback din versiunea{' '}
                    <strong className="font-mono">v{rollbackPreviewVersion.versionNumber}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setRollbackPreviewVersion(null)}
                    className="text-[11px] underline"
                  >
                    Anulează
                  </button>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                  Nume ciornă
                </label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={`ex: ${selectedOption.label} — actualizare balans`}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                />
              </div>

              {/* Quick Structured Form Fields */}
              <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/65 p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Câmpuri rapide formular
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyQuickFieldsToJson}
                    className="text-[11px] font-semibold text-[#7DD3FC] hover:underline"
                  >
                    Aplică în JSON
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={quickId}
                    onChange={(e) => setQuickId(e.target.value)}
                    placeholder="ID (ex: item_id)"
                    className="rounded-lg border border-white/[0.08] bg-[#13161D] px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none"
                  />
                  <input
                    type="text"
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder="Nume / Titlu"
                    className="rounded-lg border border-white/[0.08] bg-[#13161D] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none"
                  />
                  <input
                    type="text"
                    value={quickDesc}
                    onChange={(e) => setQuickDesc(e.target.value)}
                    placeholder="Descriere scurtă"
                    className="rounded-lg border border-white/[0.08] bg-[#13161D] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none"
                  />
                </div>
              </div>

              {/* JSON Payload Editor */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-[#CBD5E1]">Payload JSON</label>
                  {parsedEditorJson.ok ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      JSON valid
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-rose-300">
                      <AlertTriangle className="h-3 w-3" />
                      {parsedEditorJson.error}
                    </span>
                  )}
                </div>
                <textarea
                  value={jsonText}
                  onChange={(e) => setJsonText(e.target.value)}
                  rows={11}
                  spellCheck={false}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#090B0F] p-3.5 font-mono text-xs leading-relaxed text-[#E2E8F0] outline-none focus:border-[#38BDF8]/50"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={!parsedEditorJson.ok || savingDraft}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
                >
                  {savingDraft ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Salvează ciornă
                </button>
              </div>
            </form>

            {/* Right Column: Live Preview & Drafts Queue */}
            <section className="space-y-5 lg:col-span-5">
              {/* Live Preview */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Previzualizare live
                </h3>
                {parsedEditorJson.ok ? (
                  <div className="mt-3 space-y-2 rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3.5 text-xs">
                    {Object.entries(parsedEditorJson.value).slice(0, 8).map(([k, v]) => (
                      <div key={k} className="flex items-start justify-between gap-3">
                        <span className="font-mono text-[#94A3B8]">{k}</span>
                        <span className="max-w-[65%] truncate text-right font-medium text-[#F8FAFC]">
                          {typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-rose-300">
                    Corectează sintaxa JSON pentru a vedea previzualizarea live.
                  </p>
                )}
              </div>

              {/* Saved Drafts List */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                    Ciorne salvate ({contentData?.drafts.length ?? 0})
                  </h3>
                  <button
                    type="button"
                    onClick={() => void loadContentDomain(selectedOption.apiDomain)}
                    className="text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
                    aria-label="Reîncarcă ciornele"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${contentLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {!contentData || contentData.drafts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-white/[0.08] py-6 text-center text-xs text-[#94A3B8]">
                    Nu există ciorne salvate pentru acest domeniu.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {contentData.drafts.map((draft) => {
                      const active = draft.id === selectedDraftId;
                      return (
                        <div
                          key={draft.id}
                          onClick={() => setSelectedDraftId(draft.id)}
                          className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${
                            active
                              ? 'border-[#38BDF8]/45 bg-[#38BDF8]/[0.07]'
                              : 'border-white/[0.07] bg-[#0C0E12]/70 hover:border-white/[0.15]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate font-display text-xs font-bold text-[#F8FAFC]">
                              #{draft.id} · {draft.name}
                            </p>
                            <span className="rounded-md border border-white/[0.1] bg-[#13161D] px-2 py-0.5 font-mono text-[10px] text-[#CBD5E1]">
                              {draft.status}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#94A3B8]">
                            De {draft.createdBy} · {formatRelativeTimeRo(draft.createdAt)}
                          </p>

                          {draft.validationErrors && draft.validationErrors.length > 0 && (
                            <p className="mt-2 text-[11px] text-rose-300">
                              Erori: {draft.validationErrors.join('; ')}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={validatingDraftId === draft.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleValidateDraft(draft);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-[#1A1E28] px-2.5 py-1 text-[11px] font-medium text-[#F8FAFC] hover:border-[#38BDF8]/40 disabled:opacity-50"
                            >
                              {validatingDraftId === draft.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Play className="h-3 w-3 text-[#38BDF8]" />
                              )}
                              Validează
                            </button>

                            <button
                              type="button"
                              disabled={!contentData.publishEnabled || publishingDraftId === draft.id}
                              title={
                                !contentData.publishEnabled
                                  ? 'Publicarea este dezactivată până la activarea IceLegendsCore (contentPublish).'
                                  : 'Publică această ciornă în joc'
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                void handlePublishDraft(draft);
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                contentData.publishEnabled
                                  ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                                  : 'cursor-not-allowed border border-white/[0.08] bg-white/[0.04] text-[#64748B]'
                              }`}
                            >
                              <Upload className="h-3 w-3" />
                              {contentData.publishEnabled
                                ? 'Publică în joc'
                                : 'Publicare dezactivată (IceLegendsCore)'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Version History + Change Diff + Rollback Preparation */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-5">
              <div className="mb-3 flex items-center gap-2">
                <History className="h-4 w-4 text-[#38BDF8]" />
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Istoric versiuni publicate ({versions.length})
                </h3>
              </div>

              {versions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-[#94A3B8]">
                  Nu există încă versiuni publicate pentru acest domeniu.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-3 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold text-[#F8FAFC]">v{ver.versionNumber}</p>
                        <p className="text-[11px] text-[#94A3B8]">
                          {ver.publishedBy} · {formatDateTimeRo(ver.publishedAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePrepareRollback(ver)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#1A1E28] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] hover:border-amber-400/40 hover:text-amber-200"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Pregătește Rollback
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileDiff className="h-4 w-4 text-[#C084FC]" />
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                    Comparație diferențe (Diff)
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-[#94A3B8]">
                  {latestVersionObj
                    ? `Față de v${latestVersionObj.versionNumber}`
                    : 'Față de versiunea inițială (gol)'}
                </span>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-xl border border-white/[0.07] bg-[#090B0F] p-3 font-mono text-[11px] leading-relaxed">
                {diffLines.length === 0 ? (
                  <p className="text-[#64748B]">Nicio diferență de afișat.</p>
                ) : (
                  diffLines.map((line, i) => (
                    <div
                      key={i}
                      className={`whitespace-pre-wrap px-2 py-0.5 ${
                        line.kind === 'added'
                          ? 'bg-emerald-500/12 text-emerald-200'
                          : line.kind === 'removed'
                            ? 'bg-rose-500/12 text-rose-200'
                            : 'text-[#94A3B8]'
                      }`}
                    >
                      <span className="mr-2 select-none opacity-70">
                        {line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' '}
                      </span>
                      {line.text}
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 4: AUDIT LOG (ADMIN+)
      ═══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'audit' && isAdminPlus && (
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161D]">
          <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Jurnal de Audit Administrativ ({filteredAuditLogs.length})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filtrează actor, acțiune..."
                  className="rounded-xl border border-white/[0.08] bg-[#0C0E12] py-1.5 pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                />
              </div>

              <select
                value={auditRoleFilter}
                onChange={(e) => setAuditRoleFilter(e.target.value)}
                className="rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3 py-1.5 text-xs text-[#F8FAFC] outline-none"
              >
                <option value="all">Toate rolurile</option>
                <option value="owner">Owner</option>
                <option value="admin">Admin</option>
                <option value="mod">Moderator</option>
              </select>

              <button
                type="button"
                onClick={() => void loadAuditLogs()}
                disabled={auditLoading}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0C0E12] text-[#94A3B8] hover:text-[#F8FAFC]"
                aria-label="Reîmprospătează jurnalul"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="px-5 py-3">Dată & Oră</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Acțiune</th>
                  <th className="px-4 py-3">Țintă</th>
                  <th className="px-4 py-3">Detalii</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {auditLoading && auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#94A3B8]">
                      Se încarcă jurnalul de audit...
                    </td>
                  </tr>
                ) : filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#64748B]">
                      Nicio înregistrare de audit nu corespunde filtrelor.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.map((entry) => {
                    const actorMeta = getRoleMeta(entry.actorRole);
                    return (
                      <tr key={entry.id} className="hover:bg-[#1A1E28]/40">
                        <td className="whitespace-nowrap px-5 py-3 font-mono text-[11px] text-[#94A3B8]">
                          {formatDateTimeRo(entry.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#F8FAFC]">{entry.actorName}</span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${actorMeta.className}`}
                            >
                              {actorMeta.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[#7DD3FC]">{entry.action}</td>
                        <td className="px-4 py-3 text-[#CBD5E1]">
                          {entry.targetType}
                          {entry.targetId ? ` #${entry.targetId}` : ''}
                        </td>
                        <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-[#94A3B8]">
                          {entry.details ? JSON.stringify(entry.details) : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
