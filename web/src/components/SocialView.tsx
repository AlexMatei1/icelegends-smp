import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
} from 'react';
import {
  Award,
  Calendar,
  Clock,
  Coins,
  Crown,
  Flag,
  Flame,
  Gamepad2,
  Globe,
  Loader2,
  Lock,
  MapPin,
  Medal,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  ApiError,
  formatClockTime,
  getRoleMeta,
  getRpgClassLabel,
  type ChatChannel,
  type ChatMessage,
  type CreateReportPayload,
  type GuildsResponse,
  type IntegrationStatus,
  type PvpResponse,
  type SeasonResponse,
  type ServerInfo,
  type User,
  type WorldEventsResponse,
  type WorldEventTemplate,
} from '../api';
import {
  formatDateTimeRo,
  formatGalbeni,
  formatNumber,
  formatRelativeTimeRo,
} from '../utils/format';
import { PlayerAvatar } from './PlayerAvatar';
import {
  IntegrationBanner,
  IntegrationStatusBadge,
} from './shared/IntegrationBanner';

export type CommunityMode = 'chat' | 'guilds' | 'arena' | 'leaderboards' | 'events';

export interface SocialViewProps {
  user: User;
  mode?: CommunityMode;
  onModeChange?: (mode: CommunityMode) => void;
  messages: ChatMessage[];
  chatLoading: boolean;
  wsConnected: boolean;
  onChatMessageAdded: (message: ChatMessage) => void;
  onUserUpdate: (user: User) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

interface CommunityTabDef {
  id: CommunityMode;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const COMMUNITY_TABS: readonly CommunityTabDef[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'guilds', label: 'Clanuri', icon: Shield },
  { id: 'arena', label: 'Arenă & PvP', icon: Swords },
  { id: 'leaderboards', label: 'Clasamente', icon: Trophy },
  { id: 'events', label: 'Evenimente', icon: Calendar },
] as const;

const REPORT_CATEGORIES: ReadonlyArray<{
  id: CreateReportPayload['category'];
  label: string;
}> = [
  { id: 'limbaj', label: 'Limbaj neadecvat / Hărțuire' },
  { id: 'cheat', label: 'Cheat / Hack / Exploit' },
  { id: 'grief', label: 'Griefing / Sabotaj' },
  { id: 'spam', label: 'Spam / Reclamă' },
  { id: 'altele', label: 'Altele' },
] as const;

const FALLBACK_ARENA_MODES: ReadonlyArray<{ id: string; label: string; ranked: boolean }> = [
  { id: 'casual_1v1', label: 'Casual 1v1', ranked: false },
  { id: 'ranked_1v1', label: 'Ranked 1v1', ranked: true },
  { id: 'casual_2v2', label: 'Casual 2v2', ranked: false },
  { id: 'ranked_2v2', label: 'Ranked 2v2', ranked: true },
];

const FALLBACK_WORLD_EVENT_TEMPLATES: readonly WorldEventTemplate[] = [
  {
    id: 'invazia-inghetata',
    name: 'Invazia Înghețată',
    type: 'Apărare Mondială',
    description:
      'Valuri de creaturi glaciare atacă avanposturile. Jucătorii cooperează pentru a apăra cristalele și a câștiga relicve.',
    cadence: 'Zilnic · 20:00',
  },
  {
    id: 'luna-sangerie',
    name: 'Luna Sângerie',
    type: 'Supraviețuire Nocturnă',
    description:
      'Noaptea devine mult mai periculoasă, cu inamici amplificați și șanse crescute de pradă rară.',
    cadence: 'La fiecare 3 nopți',
  },
  {
    id: 'boss-mondial',
    name: 'Boss Mondial',
    type: 'Raid Comunitar',
    description:
      'Un titan antic apare într-o zonă marcată a lumii. Recompensele se distribuie în funcție de contribuție.',
    cadence: 'Sâmbătă & Duminică · 19:00',
  },
  {
    id: 'vanatoare-de-comori',
    name: 'Vânătoare de Comori',
    type: 'Explorare',
    description:
      'Cufere ascunse cu indicii apar în biomuri arctice. Primii exploratori obțin Galbeni și obiecte rare.',
    cadence: 'De 2 ori / săptămână',
  },
  {
    id: 'caravana-negustorilor',
    name: 'Caravana Negustorilor',
    type: 'Comerț Temporar',
    description:
      'Negustori rătăcitori aduc oferte limitate, rețete rare și schimburi speciale pentru o perioadă scurtă.',
    cadence: 'Vineri · 18:00',
  },
  {
    id: 'weekend-expeditii',
    name: 'Weekend Expediții',
    type: 'Bonus Temnițe',
    description:
      'Bonusuri de experiență RPG și chei suplimentare pentru temnițe și colecții pe tot parcursul weekend-ului.',
    cadence: 'Sâmbătă – Duminică',
  },
  {
    id: 'proiecte-comunitare',
    name: 'Proiecte Comunitare',
    type: 'Obiectiv Global',
    description:
      'Toți jucătorii contribuie cu resurse pentru a debloca monumente, portaluri și beneficii globale pe server.',
    cadence: 'Sezonier',
  },
];

type LeaderboardTab = 'seasonal' | 'rpg' | 'galbeni' | 'guilds' | 'arena';

function getEventStatusBadge(status: string): { label: string; className: string } {
  const s = status.trim().toLowerCase();
  if (s === 'active' || s === 'live' || s === 'activ') {
    return {
      label: 'Activ acum',
      className: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200',
    };
  }
  if (s === 'scheduled' || s === 'upcoming' || s === 'programat') {
    return {
      label: 'Programat',
      className: 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#7DD3FC]',
    };
  }
  return {
    label: 'Încheiat',
    className: 'border-white/[0.1] bg-white/[0.05] text-[#94A3B8]',
  };
}

function readTournamentField(
  tournament: Record<string, unknown>,
  key: string,
  fallback: string,
): string {
  const value = tournament[key];
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export function SocialView({
  user,
  mode,
  onModeChange,
  messages,
  chatLoading,
  wsConnected,
  onChatMessageAdded,
  onUserUpdate,
  onNotify,
}: SocialViewProps) {
  const [internalMode, setInternalMode] = useState<CommunityMode>(mode ?? 'chat');

  useEffect(() => {
    if (mode) {
      setInternalMode(mode);
    }
  }, [mode]);

  const activeMode = mode ?? internalMode;

  const handleModeChange = useCallback(
    (next: CommunityMode) => {
      setInternalMode(next);
      onModeChange?.(next);
    },
    [onModeChange],
  );

  // Shared server info (presence + RPG leaderboard + chatBridge capability)
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [seasonData, setSeasonData] = useState<SeasonResponse | null>(null);

  // Chat state
  const [chatChannel, setChatChannel] = useState<ChatChannel>('global');
  const [privateRecipient, setPrivateRecipient] = useState('');
  const [channelMessages, setChannelMessages] = useState<ChatMessage[]>([]);
  const [channelLoading, setChannelLoading] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState('');
  const [reportCategory, setReportCategory] = useState<CreateReportPayload['category']>('limbaj');
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Guilds state
  const [guildsData, setGuildsData] = useState<GuildsResponse | null>(null);
  const [guildsLoading, setGuildsLoading] = useState(false);
  const [createGuildOpen, setCreateGuildOpen] = useState(false);
  const [guildName, setGuildName] = useState('');
  const [guildTag, setGuildTag] = useState('');
  const [guildDescription, setGuildDescription] = useState('');
  const [guildSubmitting, setGuildSubmitting] = useState(false);
  const [guildError, setGuildError] = useState<string | null>(null);

  // Arena / PvP state
  const [pvpData, setPvpData] = useState<PvpResponse | null>(null);
  const [pvpLoading, setPvpLoading] = useState(false);
  const [arenaMode, setArenaMode] = useState<string>('ranked_1v1');

  // Leaderboards state
  const [leaderboardTab, setLeaderboardTab] = useState<LeaderboardTab>('seasonal');

  // Events state
  const [eventsData, setEventsData] = useState<WorldEventsResponse | null>(null);
  const [eventsLoading, setEventsLoading] = useState(false);

  const loadServerInfo = useCallback(async () => {
    try {
      const [srv, ssn] = await Promise.all([api.server(), api.season()]);
      setServerInfo(srv);
      setSeasonData(ssn);
    } catch {
      // Non-blocking secondary metadata
    }
  }, []);

  const loadGuilds = useCallback(async () => {
    setGuildsLoading(true);
    try {
      const res = await api.guilds();
      setGuildsData(res);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-au putut încărca datele clanurilor.',
        'error',
      );
    } finally {
      setGuildsLoading(false);
    }
  }, [onNotify]);

  const loadPvp = useCallback(async () => {
    setPvpLoading(true);
    try {
      const res = await api.pvp();
      setPvpData(res);
      if (res.modes.length > 0) {
        setArenaMode((prev) => (res.modes.some((m) => m.id === prev) ? prev : res.modes[0].id));
      }
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-au putut încărca datele Arenei PvP.',
        'error',
      );
    } finally {
      setPvpLoading(false);
    }
  }, [onNotify]);

  const loadEvents = useCallback(async () => {
    setEventsLoading(true);
    try {
      const res = await api.worldEvents();
      setEventsData(res);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-au putut încărca evenimentele mondiale.',
        'error',
      );
    } finally {
      setEventsLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadServerInfo();
  }, [loadServerInfo]);

  useEffect(() => {
    if (activeMode === 'guilds' || activeMode === 'leaderboards') {
      if (!guildsData && !guildsLoading) {
        void loadGuilds();
      }
    }
    if (activeMode === 'arena' || activeMode === 'leaderboards') {
      if (!pvpData && !pvpLoading) {
        void loadPvp();
      }
    }
    if (activeMode === 'events') {
      if (!eventsData && !eventsLoading) {
        void loadEvents();
      }
    }
  }, [
    activeMode,
    guildsData,
    guildsLoading,
    loadGuilds,
    pvpData,
    pvpLoading,
    loadPvp,
    eventsData,
    eventsLoading,
    loadEvents,
  ]);

  // Load non-global chat channels
  const loadChannelMessages = useCallback(
    async (channel: ChatChannel, recipient?: string) => {
      if (channel === 'global') return;
      if (channel === 'guild' && !user.clanId) {
        setChannelMessages([]);
        return;
      }
      if (channel === 'private' && !recipient?.trim()) {
        setChannelMessages([]);
        return;
      }
      setChannelLoading(true);
      try {
        const res = await api.chat(channel, recipient?.trim() || undefined);
        setChannelMessages(res.messages);
      } catch (err) {
        onNotify(
          err instanceof ApiError ? err.message : 'Nu s-au putut încărca mesajele canalului.',
          'error',
        );
      } finally {
        setChannelLoading(false);
      }
    },
    [onNotify, user.clanId],
  );

  useEffect(() => {
    if (chatChannel === 'guild') {
      void loadChannelMessages('guild');
    } else if (chatChannel === 'private' && privateRecipient.trim()) {
      void loadChannelMessages('private', privateRecipient);
    }
  }, [chatChannel, privateRecipient, loadChannelMessages]);

  // Escape handler for modals
  useEffect(() => {
    if (!reportOpen && !createGuildOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setReportOpen(false);
        setCreateGuildOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reportOpen, createGuildOpen]);

  const displayedMessages = useMemo(() => {
    if (chatChannel === 'global') {
      return messages.filter((m) => !m.channel || m.channel === 'global');
    }
    return channelMessages;
  }, [chatChannel, messages, channelMessages]);

  useEffect(() => {
    if (activeMode === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [displayedMessages.length, activeMode]);

  // Recent speakers for quick DM recipient selection & presence
  const recentSpeakers = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const name = messages[i].username;
      if (name && name !== user.username && !seen.has(name)) {
        seen.add(name);
        list.push(name);
      }
      if (list.length >= 8) break;
    }
    return list;
  }, [messages, user.username]);

  const chatBridgeEnabled = serverInfo?.integration.capabilities.chatBridge ?? false;
  const serverIntegrationStatus: IntegrationStatus =
    serverInfo?.integration.status ?? 'unconfigured';

  async function handleSendChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = chatInput.trim();
    if (!text || sendingChat) return;

    if (chatChannel === 'guild' && !user.clanId) {
      onNotify('Trebuie să faci parte dintr-un clan pentru a trimite mesaje pe canalul Clan.', 'error');
      return;
    }
    if (chatChannel === 'private' && !privateRecipient.trim()) {
      onNotify('Selectează sau introdu numele destinatarului pentru mesajul privat.', 'error');
      return;
    }

    setSendingChat(true);
    try {
      const response = await api.sendChat(
        text,
        chatChannel,
        chatChannel === 'private' ? privateRecipient.trim() : undefined,
      );
      if (chatChannel === 'global') {
        onChatMessageAdded(response.message);
      } else {
        setChannelMessages((prev) => [...prev, response.message]);
      }
      setChatInput('');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Mesajul nu a putut fi trimis.',
        'error',
      );
    } finally {
      setSendingChat(false);
    }
  }

  function openReportFor(targetName = '') {
    setReportTarget(targetName);
    setReportCategory('limbaj');
    setReportReason('');
    setReportError(null);
    setReportOpen(true);
  }

  async function handleSubmitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = reportTarget.trim();
    const reason = reportReason.trim();
    if (!target) {
      setReportError('Introdu numele jucătorului raportat.');
      return;
    }
    if (reason.length < 8) {
      setReportError('Descrie motivul raportării (minim 8 caractere).');
      return;
    }

    setReportError(null);
    setReportSubmitting(true);
    try {
      const res = await api.createReport({
        targetName: target,
        category: reportCategory,
        reason,
      });
      setReportOpen(false);
      onNotify(res.message || `Raportarea #${res.reportId} a fost trimisă echipei de moderare.`);
    } catch (err) {
      setReportError(
        err instanceof ApiError ? err.message : 'Raportarea nu a putut fi trimisă.',
      );
    } finally {
      setReportSubmitting(false);
    }
  }

  async function handleCreateGuild(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = guildName.trim();
    const tag = guildTag.trim().toUpperCase();
    const desc = guildDescription.trim();
    if (!name || tag.length < 2 || tag.length > 5) {
      setGuildError('Introdu un nume valid și un tag între 2 și 5 caractere.');
      return;
    }

    setGuildError(null);
    setGuildSubmitting(true);
    try {
      const res = await api.createGuild(name, tag, desc);
      onUserUpdate(res.user);
      setCreateGuildOpen(false);
      setGuildName('');
      setGuildTag('');
      setGuildDescription('');
      onNotify(`Clanul [${res.guild.tag}] ${res.guild.name} a fost creat cu succes.`);
      void loadGuilds();
    } catch (err) {
      setGuildError(err instanceof ApiError ? err.message : 'Nu s-a putut crea clanul.');
    } finally {
      setGuildSubmitting(false);
    }
  }

  // Arena derived data
  const arenaModes = pvpData && pvpData.modes.length > 0 ? pvpData.modes : FALLBACK_ARENA_MODES;
  const filteredPvpLeaderboard = useMemo(() => {
    const entries = pvpData?.leaderboard ?? [];
    const byMode = entries.filter((e) => e.mode === arenaMode);
    return byMode.length > 0 ? byMode : entries;
  }, [pvpData, arenaMode]);

  const filteredPvpMatches = useMemo(() => {
    const entries = pvpData?.matches ?? [];
    const byMode = entries.filter((m) => m.mode === arenaMode);
    return byMode.length > 0 ? byMode : entries;
  }, [pvpData, arenaMode]);

  // Events catalog combining API templates with fallback 7 canonical events
  const eventCatalog = useMemo(() => {
    const apiTemplates = eventsData?.templates ?? [];
    if (apiTemplates.length >= 7) return apiTemplates;
    const seen = new Set(apiTemplates.map((t) => t.name.toLowerCase()));
    const merged = [...apiTemplates];
    for (const fallback of FALLBACK_WORLD_EVENT_TEMPLATES) {
      if (!seen.has(fallback.name.toLowerCase())) {
        merged.push(fallback);
      }
    }
    return merged;
  }, [eventsData]);

  return (
    <div className="space-y-6 animate-panel-in">
      {/* Header + Top Pill Tab Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-xl font-bold text-[#F8FAFC]">Comunitate & Social</h1>
            <IntegrationStatusBadge status={serverIntegrationStatus} />
          </div>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Chat sincronizat, clanuri, arenă PvP opțională, clasamente și evenimente mondiale.
          </p>
        </div>

        <nav aria-label="Sub-secțiuni Comunitate" className="flex flex-wrap items-center gap-1.5">
          {COMMUNITY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleModeChange(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#F8FAFC]'
                    : 'border-white/[0.08] bg-[#0C0E12] text-[#94A3B8] hover:border-white/[0.16] hover:text-[#F8FAFC]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#38BDF8]' : 'text-[#94A3B8]'}`} />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* 1. CHAT */}
      {activeMode === 'chat' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="flex h-[580px] flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161D] lg:col-span-8 lg:h-[640px]">
            {/* Chat Header & Channel Tabs */}
            <div className="flex flex-col gap-3 border-b border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'global', label: 'Global' },
                    { id: 'guild', label: 'Clan' },
                    { id: 'private', label: 'Mesaje Private' },
                  ] as const
                ).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setChatChannel(ch.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      chatChannel === ch.id
                        ? 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#F8FAFC]'
                        : 'border-white/[0.08] bg-[#0C0E12] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0C0E12] px-2.5 py-1 text-[11px] text-[#CBD5E1]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      wsConnected ? 'bg-emerald-400' : 'bg-[#64748B]'
                    }`}
                  />
                  {wsConnected ? 'WebSocket Live' : 'Reconectare...'}
                </span>

                <button
                  type="button"
                  onClick={() => openReportFor('')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1E28] px-2.5 py-1.5 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-rose-400/40 hover:text-rose-200"
                >
                  <Flag className="h-3 w-3" />
                  Raportează
                </button>
              </div>
            </div>

            {/* Private message recipient selector */}
            {chatChannel === 'private' && (
              <div className="flex flex-col gap-2 border-b border-white/[0.07] bg-[#0C0E12]/70 px-5 py-3 sm:flex-row sm:items-center">
                <label
                  htmlFor="dm-recipient"
                  className="shrink-0 text-xs font-medium text-[#94A3B8]"
                >
                  Destinatar:
                </label>
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <input
                    id="dm-recipient"
                    type="text"
                    value={privateRecipient}
                    onChange={(e) => setPrivateRecipient(e.target.value)}
                    placeholder="Introdu username-ul jucătorului..."
                    className="w-full max-w-xs rounded-lg border border-white/[0.1] bg-[#13161D] px-3 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
                  />
                  {recentSpeakers.slice(0, 4).map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setPrivateRecipient(name)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                        privateRecipient === name
                          ? 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#7DD3FC]'
                          : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Chat bridge notice */}
            {!chatBridgeEnabled && (
              <div className="border-b border-amber-400/20 bg-amber-500/[0.06] px-5 py-2 text-[11px] text-amber-200">
                Puntea Chat Minecraft (IceLegendsCore) nu este conectată. Mesajele trimise acum sunt
                vizibile doar pe web (<strong className="text-[#F8FAFC]">Web-only</strong>).
              </div>
            )}

            {/* Messages list */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {chatChannel === 'guild' && !user.clanId ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <Shield className="mb-3 h-6 w-6 text-[#64748B]" />
                  <p className="text-sm font-medium text-[#F8FAFC]">Nu faci parte dintr-un clan.</p>
                  <p className="mt-1 max-w-xs text-xs text-[#94A3B8]">
                    Creează sau alătură-te unui clan pentru a debloca canalul privat de chat al
                    clanului.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleModeChange('guilds')}
                    className="mt-4 rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#071018] hover:bg-[#7DD3FC]"
                  >
                    Deschide Clanuri
                  </button>
                </div>
              ) : (chatChannel === 'global' ? chatLoading : channelLoading) ? (
                <div className="flex h-full items-center justify-center text-sm text-[#94A3B8]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#38BDF8]" />
                  Se încarcă mesajele...
                </div>
              ) : displayedMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <MessageSquare className="mb-2.5 h-5 w-5 text-[#64748B]" />
                  <p className="text-sm text-[#94A3B8]">
                    {chatChannel === 'private' && !privateRecipient.trim()
                      ? 'Alege un destinatar pentru a vedea conversația privată.'
                      : 'Niciun mesaj în acest canal momentan.'}
                  </p>
                </div>
              ) : (
                <ul className="space-y-4">
                  {displayedMessages.map((msg) => {
                    const roleMeta = getRoleMeta(msg.role);
                    const showRole = msg.role !== 'player';
                    const isMinecraft = msg.source === 'minecraft';

                    return (
                      <li key={msg.id} className="group flex items-start gap-3">
                        <PlayerAvatar
                          username={msg.username}
                          size={32}
                          className="mt-0.5 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-[#F8FAFC]">
                              {msg.username}
                            </span>
                            {showRole && (
                              <span
                                className={`rounded-md border px-1.5 py-px text-[10px] font-medium leading-tight ${roleMeta.className}`}
                              >
                                {roleMeta.label}
                              </span>
                            )}
                            {/* Source badge: Sincronizat Minecraft vs Web-only */}
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-px text-[10px] font-medium ${
                                isMinecraft
                                  ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
                                  : 'border-white/[0.1] bg-white/[0.04] text-[#94A3B8]'
                              }`}
                            >
                              {isMinecraft ? (
                                <Gamepad2 className="h-2.5 w-2.5" />
                              ) : (
                                <Globe className="h-2.5 w-2.5" />
                              )}
                              {isMinecraft ? 'Sincronizat Minecraft' : 'Web-only'}
                            </span>

                            <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                              {formatClockTime(msg.createdAt)}
                            </span>

                            {msg.username !== user.username && (
                              <button
                                type="button"
                                onClick={() => openReportFor(msg.username)}
                                title={`Raportează pe ${msg.username}`}
                                className="ml-auto hidden items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#94A3B8] hover:bg-rose-500/15 hover:text-rose-200 group-hover:inline-flex"
                              >
                                <Flag className="h-2.5 w-2.5" />
                                Raportează
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 break-words text-sm leading-relaxed text-[#CBD5E1]">
                            {msg.text}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </ul>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSendChat}
              className="flex items-center gap-2.5 border-t border-white/[0.07] bg-[#0C0E12] px-4 py-3.5"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={
                  (chatChannel === 'guild' && !user.clanId) ||
                  (chatChannel === 'private' && !privateRecipient.trim())
                }
                placeholder={
                  chatChannel === 'global'
                    ? 'Scrie un mesaj în chat-ul global...'
                    : chatChannel === 'guild'
                      ? 'Scrie un mesaj către clan...'
                      : privateRecipient.trim()
                        ? `Mesaj privat către ${privateRecipient.trim()}...`
                        : 'Selectează un destinatar mai sus...'
                }
                maxLength={320}
                className="flex-1 rounded-xl border border-white/[0.08] bg-[#13161D] px-4 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition-colors focus:border-[#38BDF8]/55 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={
                  sendingChat ||
                  !chatInput.trim() ||
                  (chatChannel === 'guild' && !user.clanId) ||
                  (chatChannel === 'private' && !privateRecipient.trim())
                }
                aria-label="Trimite mesaj"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#38BDF8] text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
              >
                {sendingChat ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </form>
          </section>

          {/* Online Presence Summary Sidebar */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  Prezență Online
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    serverInfo?.online
                      ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
                      : 'border-white/[0.1] bg-white/[0.05] text-[#94A3B8]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      serverInfo?.online ? 'bg-emerald-400' : 'bg-[#64748B]'
                    }`}
                  />
                  {serverInfo?.online ? 'Server Online' : 'Server Nesincronizat'}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12] p-3">
                  <p className="text-[10px] uppercase text-[#94A3B8]">Jucători pe MC</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#F8FAFC]">
                    {serverInfo?.playersOnline !== null && serverInfo?.playersOnline !== undefined
                      ? `${serverInfo.playersOnline}/${serverInfo.maxPlayers ?? '?'}`
                      : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12] p-3">
                  <p className="text-[10px] uppercase text-[#94A3B8]">Starea ta</p>
                  <p className="mt-1 text-xs font-semibold text-emerald-300">
                    Conectat Web {user.minecraftLinked ? '· MC Asociat' : '· MC Neasociat'}
                  </p>
                </div>
              </div>

              <div className="mt-4 border-t border-white/[0.07] pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Activi recent în chat
                </p>
                {recentSpeakers.length === 0 ? (
                  <p className="mt-2 text-xs text-[#64748B]">
                    Niciun alt jucător activ recent în chat.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {recentSpeakers.map((name) => (
                      <li key={name} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <PlayerAvatar username={name} size={24} className="rounded-md" />
                          <span className="truncate font-medium text-[#F8FAFC]">{name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setChatChannel('private');
                            setPrivateRecipient(name);
                          }}
                          className="rounded-lg border border-white/[0.08] bg-[#0C0E12] px-2 py-1 text-[10px] text-[#7DD3FC] hover:border-[#38BDF8]/40"
                        >
                          Mesaj
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <ShieldAlert className="h-4 w-4 text-[#38BDF8]" />
                Reguli & Moderare
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                Respectă comunitatea IceLegends SMP. Folosește butonul{' '}
                <strong className="text-[#CBD5E1]">Raportează</strong> pentru limbaj neadecvat,
                spam sau comportament suspect; toate raportările ajung direct la moderatori.
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* 2. CLANURI */}
      {activeMode === 'guilds' && (
        <section className="space-y-6">
          {guildsData && !guildsData.integration.guildsEnabled && (
            <IntegrationBanner
              status={guildsData.integration.status}
              title="Sincronizarea clanurilor în joc așteaptă IceLegendsCore"
              description="Poți consulta structura clanurilor și clasamentul de pe portal, iar teritoriile și progresul live se sincronizează odată cu conectarea serverului."
              actionLabel="Reîncarcă"
              onAction={() => void loadGuilds()}
              actionDisabled={guildsLoading}
            />
          )}

          {guildsLoading && !guildsData ? (
            <div className="flex items-center justify-center rounded-2xl border border-white/[0.07] bg-[#13161D] py-20 text-sm text-[#94A3B8]">
              <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#38BDF8]" />
              Se încarcă datele clanurilor...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* My Guild Overview */}
                <div className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Shield className="h-5 w-5 text-[#38BDF8]" />
                      <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                        {guildsData?.myGuild ? 'Clanul Tău' : 'Nu faci parte dintr-un clan'}
                      </h2>
                    </div>
                    {!guildsData?.myGuild && (
                      <button
                        type="button"
                        onClick={() => {
                          setGuildError(null);
                          setCreateGuildOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#071018] hover:bg-[#7DD3FC]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Creează Clan
                      </button>
                    )}
                  </div>

                  {guildsData?.myGuild ? (
                    <div className="space-y-5">
                      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#38BDF8]/25 bg-[#0C0E12] p-4 sm:flex-row sm:items-center">
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/12 font-mono text-sm font-bold text-[#7DD3FC]">
                            {guildsData.myGuild.tag}
                          </div>
                          <div>
                            <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                              {guildsData.myGuild.name}
                            </h3>
                            <p className="text-xs text-[#94A3B8]">
                              Lider:{' '}
                              <strong className="text-[#CBD5E1]">
                                {guildsData.myGuild.leader}
                              </strong>{' '}
                              · {guildsData.myGuild.members} membri
                            </p>
                          </div>
                        </div>

                        <div className="text-left sm:text-right">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1 font-mono text-xs font-semibold text-[#7DD3FC]">
                            Nivel {guildsData.myGuild.level}
                          </span>
                          <p className="mt-1 font-mono text-[11px] text-[#94A3B8]">
                            {formatNumber(guildsData.myGuild.xp ?? 0)} XP Clan
                          </p>
                        </div>
                      </div>

                      {/* Progression bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#94A3B8]">Progres nivel clan</span>
                          <span className="font-mono text-[#CBD5E1]">
                            {formatNumber((guildsData.myGuild.xp ?? 0) % 1000)} / 1.000 XP
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full rounded-full bg-[#38BDF8]"
                            style={{
                              width: `${Math.min(100, (((guildsData.myGuild.xp ?? 0) % 1000) / 1000) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>

                      {/* Members & Roles */}
                      <div>
                        <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                          Membri & Roluri ({guildsData.myGuild.membersList.length})
                        </h4>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {guildsData.myGuild.membersList.map((member) => (
                            <div
                              key={member.userId}
                              className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0C0E12] px-3 py-2.5 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <PlayerAvatar
                                  username={member.username}
                                  size={28}
                                  className="rounded-md"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-[#F8FAFC]">
                                    {member.username}
                                  </p>
                                  <p className="text-[11px] text-[#94A3B8]">
                                    Niv. {member.level} · {member.role}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  member.online ? 'bg-emerald-400' : 'bg-[#64748B]'
                                }`}
                                title={member.online ? 'Online' : 'Offline'}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0C0E12]/60 p-8 text-center">
                      <Users className="mx-auto mb-2.5 h-6 w-6 text-[#64748B]" />
                      <p className="text-sm font-medium text-[#F8FAFC]">
                        Alătură-te unui clan sau fondează-ți propria breaslă.
                      </p>
                      <p className="mt-1 text-xs text-[#94A3B8]">
                        Clanurile oferă obiective comune, chat dedicat, clasamente și teritorii pe
                        serverul IceLegends SMP.
                      </p>
                    </div>
                  )}
                </div>

                {/* Right column: Disabled Guild Bank + Invites */}
                <div className="space-y-5 lg:col-span-4">
                  {/* Clearly Disabled Bancă de Clan Card */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#13161D]/80 p-5 opacity-85">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Lock className="h-4 w-4 text-[#94A3B8]" />
                        <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                          Bancă de Clan
                        </h3>
                      </div>
                      <span className="rounded-full border border-white/[0.12] bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#94A3B8]">
                        Dezactivat
                      </span>
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-[#94A3B8]">
                      Funcționalitate indisponibilă momentan — va fi activată după implementarea pe
                      serverul IceLegendsCore
                    </p>
                    <button
                      type="button"
                      disabled
                      className="mt-4 w-full cursor-not-allowed rounded-xl border border-white/[0.08] bg-[#0C0E12] py-2 text-xs font-medium text-[#64748B]"
                    >
                      Indisponibil momentan
                    </button>
                  </div>

                  {/* Invitations */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                    <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                      Invitații Clan ({guildsData?.invites.length ?? 0})
                    </h3>
                    {!guildsData || guildsData.invites.length === 0 ? (
                      <p className="mt-2.5 text-xs text-[#94A3B8]">
                        Nu ai invitații active în clanuri.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2.5">
                        {guildsData.invites.map((inv) => (
                          <li
                            key={inv.id}
                            className="rounded-xl border border-white/[0.07] bg-[#0C0E12] p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#F8FAFC]">
                                [{inv.guildTag}] {inv.guildName}
                              </span>
                              <span className="text-[10px] text-[#94A3B8]">
                                {formatRelativeTimeRo(inv.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#94A3B8]">
                              Invitat de <strong className="text-[#CBD5E1]">{inv.invitedBy}</strong>
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              {/* Objectives + Activity + Territories + Rankings */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Guild Objectives */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                  <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                    Obiective de Clan
                  </h3>
                  {!guildsData || guildsData.objectives.length === 0 ? (
                    <p className="mt-3 text-xs text-[#94A3B8]">
                      Obiectivele săptămânale ale clanurilor se încarcă din IceLegendsCore.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {guildsData.objectives.map((obj) => {
                        const progress = obj.progress ?? 0;
                        const goal = obj.goal && obj.goal > 0 ? obj.goal : 100;
                        const pct = Math.min(100, Math.round((progress / goal) * 100));
                        return (
                          <li
                            key={obj.id}
                            className="rounded-xl border border-white/[0.07] bg-[#0C0E12] p-3.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-xs font-semibold text-[#F8FAFC]">{obj.title}</p>
                                <p className="mt-0.5 text-[11px] text-[#94A3B8]">{obj.objective}</p>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] text-[#7DD3FC]">
                                {pct}%
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                              <div
                                className="h-full rounded-full bg-[#38BDF8]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <p className="mt-2 text-[11px] text-amber-200/90">
                              Recompensă: {obj.rewardSummary}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Territories & Activity */}
                <div className="space-y-5">
                  <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-[#38BDF8]" />
                      <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                        Teritorii Controlate
                      </h3>
                    </div>
                    {!guildsData || guildsData.territories.length === 0 ? (
                      <p className="mt-3 text-xs text-[#94A3B8]">
                        Niciun teritoriu sincronizat momentan de pe serverul Minecraft.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-white/[0.06]">
                        {guildsData.territories.slice(0, 6).map((t) => (
                          <li
                            key={t.id}
                            className="flex items-center justify-between gap-3 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-medium text-[#F8FAFC]">{t.name}</p>
                              <p className="text-[11px] text-[#94A3B8]">
                                {t.world} · {t.chunkCount} chunk-uri
                              </p>
                            </div>
                            <span className="rounded-lg border border-white/[0.08] bg-[#0C0E12] px-2.5 py-1 text-[11px] text-[#7DD3FC]">
                              {t.guildName ?? 'Necucerit'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                    <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                      Istoric Activitate Clan
                    </h3>
                    <p className="mt-2.5 text-xs text-[#94A3B8]">
                      Jurnalul de promovări, cuceriri de teritorii și obiective completate se
                      populează automat prin evenimentele IceLegendsCore.
                    </p>
                  </div>
                </div>
              </div>

              {/* Guild Rankings */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                    Clasament Clanuri
                  </h3>
                  <span className="text-[11px] text-[#94A3B8]">
                    {guildsData?.rankings.length ?? 0} clanuri înregistrate
                  </span>
                </div>

                {!guildsData || guildsData.rankings.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#94A3B8]">
                    Nu există clanuri în clasament momentan.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.07] text-[10px] uppercase tracking-wider text-[#94A3B8]">
                          <th className="py-2 pr-3">#</th>
                          <th className="py-2 pr-3">Clan</th>
                          <th className="py-2 pr-3">Nivel</th>
                          <th className="py-2 pr-3">XP</th>
                          <th className="py-2 text-right">Membri</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05]">
                        {guildsData.rankings.map((g) => (
                          <tr key={g.id}>
                            <td className="py-2.5 pr-3 font-mono font-semibold text-[#94A3B8]">
                              #{g.rank}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span className="mr-2 rounded border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#7DD3FC]">
                                {g.tag}
                              </span>
                              <span className="font-medium text-[#F8FAFC]">{g.name}</span>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[#CBD5E1]">Lv. {g.level}</td>
                            <td className="py-2.5 pr-3 font-mono text-[#CBD5E1]">
                              {formatNumber(g.xp)}
                            </td>
                            <td className="py-2.5 text-right font-mono text-[#94A3B8]">
                              {g.members}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {/* 3. ARENĂ & PVP */}
      {activeMode === 'arena' && (
        <section className="space-y-6">
          {/* Optional PvP / No Gambling Banner */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#38BDF8]/25 bg-[#38BDF8]/[0.06] p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Swords className="mt-0.5 h-5 w-5 shrink-0 text-[#38BDF8]" />
              <div>
                <p className="font-display text-sm font-semibold text-[#F8FAFC]">
                  PvP 100% Opțional · Fără Pariuri sau Mize
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#CBD5E1]">
                  Arena IceLegends SMP este strict competitivă și opțională. Nu există pariuri,
                  jocuri de noroc sau mize de Galbeni/obiecte — toate recompensele sezoniere sunt
                  exclusiv cosmetice.
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-3 py-1 text-[11px] font-semibold text-emerald-200">
              Fair-Play · Zero Gambling
            </span>
          </div>

          {pvpData && !pvpData.integration.pvpEnabled && (
            <IntegrationBanner
              status={pvpData.integration.status}
              title="Arena PvP live așteaptă conectarea IceLegendsCore"
              description="Meciurile 1v1 / 2v2, rating-ul ELO și turneele sezoniere se sincronizează automat odată cu activarea modulului PvP pe server."
              actionLabel="Reîncarcă"
              onAction={() => void loadPvp()}
              actionDisabled={pvpLoading}
            />
          )}

          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {arenaModes.map((m) => {
              const active = arenaMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setArenaMode(m.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#F8FAFC]'
                      : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {m.ranked && <Crown className="h-3 w-3 text-[#FBBF24]" />}
                  {m.label}
                </button>
              );
            })}
          </div>

          {pvpLoading && !pvpData ? (
            <div className="flex items-center justify-center rounded-2xl border border-white/[0.07] bg-[#13161D] py-20 text-sm text-[#94A3B8]">
              <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#38BDF8]" />
              Se încarcă statisticile Arenei...
            </div>
          ) : (
            <>
              {/* Player ELO Stats */}
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#38BDF8]/25 bg-[#13161D] p-4">
                  <p className="text-[11px] text-[#94A3B8]">Rating ELO</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#F8FAFC]">
                    {pvpData?.playerRating ? formatNumber(pvpData.playerRating.rating) : '—'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">
                    {pvpData?.playerRating ? `Mod: ${pvpData.playerRating.mode}` : 'Neclasificat'}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-4">
                  <p className="text-[11px] text-[#94A3B8]">Victorii / Înfrângeri</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#F8FAFC]">
                    {pvpData?.playerRating
                      ? `${pvpData.playerRating.wins}W / ${pvpData.playerRating.losses}L`
                      : '0W / 0L'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">
                    {pvpData?.playerRating &&
                    pvpData.playerRating.wins + pvpData.playerRating.losses > 0
                      ? `Rată victorie: ${Math.round(
                          (pvpData.playerRating.wins /
                            (pvpData.playerRating.wins + pvpData.playerRating.losses)) *
                            100,
                        )}%`
                      : 'Niciun meci jucat'}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-4">
                  <p className="text-[11px] text-[#94A3B8]">Serie curentă</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#F8FAFC]">
                    {pvpData?.playerRating ? pvpData.playerRating.streak : 0}
                  </p>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">Victorii consecutive</p>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-4">
                  <p className="text-[11px] text-[#94A3B8]">Recompense Sezon</p>
                  <p className="mt-1 font-display text-sm font-bold text-[#7DD3FC]">
                    Strict Cosmetice
                  </p>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">
                    Titluri, rame de profil & particule
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* ELO Leaderboard */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-7">
                  <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                    Clasament ELO Arenă
                  </h3>
                  {filteredPvpLeaderboard.length === 0 ? (
                    <p className="py-10 text-center text-xs text-[#94A3B8]">
                      Niciun jucător clasat încă în acest mod de arenă.
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/[0.07] text-[10px] uppercase text-[#94A3B8]">
                            <th className="py-2 pr-3">#</th>
                            <th className="py-2 pr-3">Jucător</th>
                            <th className="py-2 pr-3">ELO</th>
                            <th className="py-2 pr-3">W/L</th>
                            <th className="py-2 text-right">Serie</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {filteredPvpLeaderboard.map((row) => (
                            <tr key={`${row.mode}-${row.username}`}>
                              <td className="py-2.5 pr-3 font-mono font-semibold text-[#94A3B8]">
                                #{row.rank}
                              </td>
                              <td className="py-2.5 pr-3 font-medium text-[#F8FAFC]">
                                {row.username}
                              </td>
                              <td className="py-2.5 pr-3 font-mono font-semibold text-[#7DD3FC]">
                                {formatNumber(row.rating)}
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-[#CBD5E1]">
                                {row.wins}W / {row.losses}L
                              </td>
                              <td className="py-2.5 text-right font-mono text-amber-300">
                                {row.streak}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Match History */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-5">
                  <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                    Istoric Meciuri Recente
                  </h3>
                  {filteredPvpMatches.length === 0 ? (
                    <p className="py-10 text-center text-xs text-[#94A3B8]">
                      Nu există meciuri înregistrate încă.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-white/[0.06]">
                      {filteredPvpMatches.slice(0, 8).map((m) => (
                        <li key={m.id} className="py-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#F8FAFC]">
                              {m.winnerName}{' '}
                              <span className="font-normal text-[#94A3B8]">vs</span> {m.loserName}
                            </span>
                            <span
                              className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] ${
                                m.ranked
                                  ? 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                                  : 'border-white/[0.08] bg-[#0C0E12] text-[#94A3B8]'
                              }`}
                            >
                              {m.ranked ? `+${m.ratingDelta} ELO` : 'Casual'}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#94A3B8]">
                            {m.mode} · {formatRelativeTimeRo(m.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Seasonal Tournaments & Cosmetic Rewards */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#38BDF8]" />
                    <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                      Turnee Sezoniere & Recompense Cosmetice
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#94A3B8]">
                    Recompense strict decorative (fără avantaje de luptă)
                  </span>
                </div>

                {!pvpData || pvpData.tournaments.length === 0 ? (
                  <div className="mt-3 rounded-xl border border-dashed border-white/[0.08] bg-[#0C0E12]/60 p-6 text-center text-xs text-[#94A3B8]">
                    Niciun turneu sezonier activ momentan. Turneele oficiale oferă titluri exclusive,
                    efecte de particule și rame de profil.
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {pvpData.tournaments.map((t, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-white/[0.08] bg-[#0C0E12] p-4 text-xs"
                      >
                        <p className="font-display text-sm font-semibold text-[#F8FAFC]">
                          {readTournamentField(t, 'name', `Turneu Sezonier #${idx + 1}`)}
                        </p>
                        <p className="mt-1 text-[#94A3B8]">
                          {readTournamentField(
                            t,
                            'description',
                            'Competiție oficială cu recompense exclusiv cosmetice.',
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {/* 4. CLASAMENTE */}
      {activeMode === 'leaderboards' && (
        <section className="space-y-5">
          {serverIntegrationStatus !== 'connected' && (
            <IntegrationBanner
              status={serverIntegrationStatus}
              title="Clasamentele live necesită sincronizarea IceLegendsCore"
              description="Afișăm doar date reale din baza de date și sincronizările serverului. Clasamentele nepopulate rămân goale până la activarea integrării."
              compact
            />
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'seasonal', label: 'Sezonier', icon: Flame },
                { id: 'rpg', label: 'Nivel RPG', icon: Award },
                { id: 'galbeni', label: 'Galbeni', icon: Coins },
                { id: 'guilds', label: 'Clanuri', icon: Shield },
                { id: 'arena', label: 'Arenă ELO', icon: Medal },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = leaderboardTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLeaderboardTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-white/[0.2] bg-[#F8FAFC] text-[#0C0E12]'
                      : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Seasonal */}
          {leaderboardTab === 'seasonal' && (
            <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                    Clasament Sezonier
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    {seasonData?.active && seasonData.season?.name
                      ? `Sezon activ: ${seasonData.season.name}`
                      : 'Niciun sezon activ sincronizat momentan.'}
                  </p>
                </div>
                {seasonData?.season?.daysRemaining !== undefined && (
                  <span className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-3 py-1 font-mono text-xs text-[#7DD3FC]">
                    {seasonData.season.daysRemaining} zile rămase
                  </span>
                )}
              </div>

              {!serverInfo || serverInfo.leaderboard.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#94A3B8]">
                  Clasamentul sezonier va apărea imediat ce jucătorii acumulează progres sincronizat.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-[10px] uppercase text-[#94A3B8]">
                        <th className="py-2 pr-3">#</th>
                        <th className="py-2 pr-3">Jucător</th>
                        <th className="py-2 pr-3">Clasă</th>
                        <th className="py-2 pr-3">Nivel</th>
                        <th className="py-2 text-right">XP Sezon</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {serverInfo.leaderboard.map((entry) => (
                        <tr key={entry.username}>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-[#94A3B8]">
                            #{entry.rank}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-[#F8FAFC]">
                            {entry.username}
                          </td>
                          <td className="py-2.5 pr-3 text-[#94A3B8]">
                            {getRpgClassLabel(entry.rpgClass)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[#7DD3FC]">
                            Lv. {entry.level}
                          </td>
                          <td className="py-2.5 text-right font-mono text-[#CBD5E1]">
                            {formatNumber(entry.xp)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* RPG Level */}
          {leaderboardTab === 'rpg' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Clasament Nivel RPG
              </h2>
              {!serverInfo || serverInfo.leaderboard.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#94A3B8]">
                  Nu există încă date de progres RPG sincronizate.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-[10px] uppercase text-[#94A3B8]">
                        <th className="py-2 pr-3">#</th>
                        <th className="py-2 pr-3">Jucător</th>
                        <th className="py-2 pr-3">Clasă RPG</th>
                        <th className="py-2 pr-3">Nivel</th>
                        <th className="py-2 text-right">Ore jucate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {serverInfo.leaderboard.map((entry) => (
                        <tr key={entry.username}>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-[#94A3B8]">
                            #{entry.rank}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-[#F8FAFC]">
                            {entry.username}
                          </td>
                          <td className="py-2.5 pr-3 text-[#CBD5E1]">
                            {getRpgClassLabel(entry.rpgClass)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-[#7DD3FC]">
                            Lv. {entry.level}
                          </td>
                          <td className="py-2.5 text-right font-mono text-[#94A3B8]">
                            {formatNumber(entry.playtimeHours)}h
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Galbeni */}
          {leaderboardTab === 'galbeni' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                  Clasament Galbeni
                </h2>
                <span className="font-mono text-xs text-[#FBBF24]">
                  Soldul tău: {formatGalbeni(user.coins + user.bankCoins)}
                </span>
              </div>
              <div className="mt-4 rounded-xl border border-dashed border-white/[0.1] bg-[#0C0E12]/60 py-12 text-center">
                <Coins className="mx-auto mb-2.5 h-6 w-6 text-[#64748B]" />
                <p className="text-sm font-medium text-[#F8FAFC]">
                  Clasamentul public de Galbeni așteaptă sincronizarea IceLegendsCore.
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Pentru transparență, afișăm clasamentul economic doar din balanțe verificate de
                  server.
                </p>
              </div>
            </div>
          )}

          {/* Guilds */}
          {leaderboardTab === 'guilds' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Clasament Clanuri
              </h2>
              {!guildsData || guildsData.rankings.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#94A3B8]">
                  Niciun clan înregistrat în clasament momentan.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-[10px] uppercase text-[#94A3B8]">
                        <th className="py-2 pr-3">#</th>
                        <th className="py-2 pr-3">Clan</th>
                        <th className="py-2 pr-3">Nivel</th>
                        <th className="py-2 pr-3">XP</th>
                        <th className="py-2 text-right">Membri</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {guildsData.rankings.map((g) => (
                        <tr key={g.id}>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-[#94A3B8]">
                            #{g.rank}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-[#F8FAFC]">
                            [{g.tag}] {g.name}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[#7DD3FC]">Lv. {g.level}</td>
                          <td className="py-2.5 pr-3 font-mono text-[#CBD5E1]">
                            {formatNumber(g.xp)}
                          </td>
                          <td className="py-2.5 text-right font-mono text-[#94A3B8]">
                            {g.members}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Arena ELO */}
          {leaderboardTab === 'arena' && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Clasament Arenă ELO
              </h2>
              {!pvpData || pvpData.leaderboard.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#94A3B8]">
                  Clasamentul Arenă ELO va fi populat după primele meciuri Ranked sincronizate.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-[10px] uppercase text-[#94A3B8]">
                        <th className="py-2 pr-3">#</th>
                        <th className="py-2 pr-3">Jucător</th>
                        <th className="py-2 pr-3">Mod</th>
                        <th className="py-2 pr-3">ELO</th>
                        <th className="py-2 text-right">W/L</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {pvpData.leaderboard.map((row) => (
                        <tr key={`${row.mode}-${row.username}`}>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-[#94A3B8]">
                            #{row.rank}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-[#F8FAFC]">{row.username}</td>
                          <td className="py-2.5 pr-3 text-[#94A3B8]">{row.mode}</td>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-[#7DD3FC]">
                            {formatNumber(row.rating)}
                          </td>
                          <td className="py-2.5 text-right font-mono text-[#CBD5E1]">
                            {row.wins}W / {row.losses}L
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 5. EVENIMENTE */}
      {activeMode === 'events' && (
        <section className="space-y-6">
          <IntegrationBanner
            status={eventsData?.integration.status ?? serverIntegrationStatus}
            title={
              eventsData?.integration.status === 'connected'
                ? 'Evenimente Mondiale sincronizate'
                : 'Calendarul live al evenimentelor așteaptă IceLegendsCore'
            }
            description={
              eventsData?.integration.status === 'connected'
                ? 'Evenimentele active și programate sunt actualizate în timp real de pe serverul Minecraft.'
                : 'Evenimentele active apar automat când serverul este conectat. Mai jos poți consulta catalogul celor 7 tipuri de evenimente mondiale IceLegends SMP.'
            }
            actionLabel="Actualizează"
            onAction={() => void loadEvents()}
            actionDisabled={eventsLoading}
          />

          {/* Active & Scheduled Events */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Evenimente Active & Programate
              </h2>
              <button
                type="button"
                onClick={() => void loadEvents()}
                disabled={eventsLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1E28] px-3 py-1.5 text-xs text-[#F8FAFC] hover:border-[#38BDF8]/40 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${eventsLoading ? 'animate-spin' : ''}`} />
                Reîncarcă
              </button>
            </div>

            {eventsLoading && !eventsData ? (
              <div className="flex items-center justify-center py-12 text-xs text-[#94A3B8]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#38BDF8]" />
                Se încarcă evenimentele...
              </div>
            ) : !eventsData || eventsData.events.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#0C0E12]/60 py-10 text-center">
                <Calendar className="mx-auto mb-2.5 h-6 w-6 text-[#64748B]" />
                <p className="text-sm font-medium text-[#F8FAFC]">
                  Niciun eveniment live programat momentan.
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Când un eveniment este declanșat pe server, cronometrul și detaliile apar imediat
                  aici.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {eventsData.events.map((ev) => {
                  const badge = getEventStatusBadge(ev.status);
                  return (
                    <article
                      key={ev.id}
                      className="rounded-xl border border-white/[0.08] bg-[#0C0E12] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7DD3FC]">
                            {ev.type}
                          </span>
                          <h3 className="mt-0.5 font-display text-sm font-bold text-[#F8FAFC]">
                            {ev.name}
                          </h3>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#CBD5E1]">
                        {ev.description}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[#94A3B8]">
                        {ev.startsAt && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-[#38BDF8]" />
                            Începe: {formatDateTimeRo(ev.startsAt)}
                          </span>
                        )}
                        {ev.endsAt && (
                          <span>Se încheie: {formatRelativeTimeRo(ev.endsAt)}</span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* World Event Catalog (7 Events) */}
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Catalog Evenimente Mondiale IceLegends SMP
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Evenimentele recurente ale lumii de joc, coordonate de IceLegendsCore.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {eventCatalog.map((tpl) => (
                <article
                  key={tpl.id}
                  className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#13161D] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#7DD3FC]">
                        {tpl.type}
                      </span>
                      <span className="font-mono text-[11px] text-[#94A3B8]">{tpl.cadence}</span>
                    </div>
                    <h3 className="mt-2.5 font-display text-base font-bold text-[#F8FAFC]">
                      {tpl.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">
                      {tpl.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Moderation Report Modal */}
      {reportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Raportează jucător"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setReportOpen(false)}
        >
          <div
            className="w-full max-w-md animate-panel-in rounded-2xl border border-white/[0.1] bg-[#13161D] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag className="h-4 w-4 text-rose-300" />
                <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                  Raportează jucător
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                aria-label="Închide"
                className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#1A1E28] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReport} className="space-y-4">
              <div>
                <label
                  htmlFor="report-target"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Nume jucător
                </label>
                <input
                  id="report-target"
                  type="text"
                  value={reportTarget}
                  onChange={(e) => setReportTarget(e.target.value)}
                  maxLength={32}
                  placeholder="ex. Player123"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/55"
                />
              </div>

              <div>
                <label
                  htmlFor="report-category"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Categorie
                </label>
                <select
                  id="report-category"
                  value={reportCategory}
                  onChange={(e) =>
                    setReportCategory(e.target.value as CreateReportPayload['category'])
                  }
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-[#38BDF8]/55"
                >
                  {REPORT_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-reason"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Detalii / Dovezi
                </label>
                <textarea
                  id="report-reason"
                  rows={3}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  maxLength={400}
                  placeholder="Descrie pe scurt ce s-a întâmplat..."
                  className="w-full resize-none rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/55"
                />
              </div>

              {reportError && <p className="text-xs text-rose-300">{reportError}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="rounded-xl border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Anulează
                </button>
                <button
                  type="submit"
                  disabled={reportSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-60"
                >
                  {reportSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Trimite raportarea
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Guild Modal */}
      {createGuildOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Creează clan"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setCreateGuildOpen(false)}
        >
          <div
            className="w-full max-w-md animate-panel-in rounded-2xl border border-white/[0.1] bg-[#13161D] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">Creează Clan</h3>
              <button
                type="button"
                onClick={() => setCreateGuildOpen(false)}
                aria-label="Închide"
                className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#1A1E28] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateGuild} className="space-y-4">
              <div>
                <label
                  htmlFor="guild-name"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Nume clan
                </label>
                <input
                  id="guild-name"
                  type="text"
                  value={guildName}
                  onChange={(e) => setGuildName(e.target.value)}
                  maxLength={24}
                  placeholder="ex. Gardienii Nordului"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/55"
                />
              </div>

              <div>
                <label
                  htmlFor="guild-tag"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Tag / Emblemă (2–5 caractere)
                </label>
                <input
                  id="guild-tag"
                  type="text"
                  value={guildTag}
                  onChange={(e) => setGuildTag(e.target.value.toUpperCase())}
                  maxLength={5}
                  placeholder="ICE"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 font-mono text-sm uppercase text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/55"
                />
              </div>

              <div>
                <label
                  htmlFor="guild-desc"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Descriere (opțional)
                </label>
                <textarea
                  id="guild-desc"
                  rows={2}
                  value={guildDescription}
                  onChange={(e) => setGuildDescription(e.target.value)}
                  maxLength={180}
                  placeholder="Obiectivele și stilul de joc al clanului..."
                  className="w-full resize-none rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/55"
                />
              </div>

              {guildError && <p className="text-xs text-rose-300">{guildError}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateGuildOpen(false)}
                  className="rounded-xl border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Anulează
                </button>
                <button
                  type="submit"
                  disabled={guildSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#071018] hover:bg-[#7DD3FC] disabled:opacity-60"
                >
                  {guildSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Creează clan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
