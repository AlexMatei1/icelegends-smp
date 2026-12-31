import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Award,
  CalendarClock,
  Check,
  Clock,
  Coins,
  Compass,
  Copy,
  Crown,
  EyeOff,
  Globe,
  Info,
  KeyRound,
  Layers,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Map as MapIcon,
  MapPin,
  Package,
  RefreshCw,
  ScrollText,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Unlink,
  Users,
} from 'lucide-react';
import {
  api,
  ApiError,
  copyToClipboard,
  getRoleMeta,
  getRpgClassLabel,
  type AchievementsResponse,
  type DungeonsResponse,
  type GraveEntry,
  type GravesResponse,
  type GuildsResponse,
  type IntegrationStatus,
  type MinecraftLinkStartResponse,
  type QuestDef,
  type SeasonInfo,
  type SeasonResponse,
  type ServerInfo,
  type TerritoriesResponse,
  type TerritoryEntry,
  type User,
} from '../api';
import {
  formatDateTimeRo,
  formatDurationRo,
  formatGalbeni,
  formatNumber,
  formatRelativeTimeRo,
  getRarityMeta,
} from '../utils/format';
import { PlayerAvatar } from './PlayerAvatar';
import { IntegrationBanner, IntegrationStatusBadge } from './shared/IntegrationBanner';
import { ItemCard, type ItemDefinition } from './shared/ItemCard';

// ─────────────────────────────────────────────────────────────────────────────
// Shared Helpers
// ─────────────────────────────────────────────────────────────────────────────

function LoadingPanel({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center py-20 text-sm text-[#94A3B8]">
      <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#38BDF8]" />
      {label}
    </div>
  );
}

function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-10 text-center">
      <p className="text-sm text-rose-300">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-4 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-[#38BDF8]/40"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Reîncearcă
      </button>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. WORLD MAP VIEW
// ═════════════════════════════════════════════════════════════════════════════

export interface WorldMapViewProps {
  server?: ServerInfo | null;
  onNavigate?: (page: string) => void;
}

interface WorldRegionDef {
  id: string;
  name: string;
  biome: string;
  danger: string;
  levelRange: string;
  summary: string;
  highlights: string[];
  accentClass: string;
}

const WORLD_REGIONS: WorldRegionDef[] = [
  {
    id: 'spawn-bastion',
    name: 'Bastionul Glaciar (Spawn)',
    biome: 'Cetate Nordic-Glaciară',
    danger: 'Zonă Sigură (PvE)',
    levelRange: 'Nivel 1+',
    summary:
      'Centrul comercial și administrativ al serverului. Aici găsești negustorii NPC, portalurile către temnițe, banca în Galbeni și tabla misiunilor.',
    highlights: ['Protecție completă PvP', 'Magazine NPC & Bancă', 'Portaluri Expediții'],
    accentClass: 'border-[#38BDF8]/30 bg-[#38BDF8]/[0.06]',
  },
  {
    id: 'permafrost-plains',
    name: 'Câmpiile de Permafrost',
    biome: 'Tundră & Păduri de Molid',
    danger: 'Moderat',
    levelRange: 'Nivel 1–20',
    summary:
      'Regiune deschisă pentru revendicarea teritoriului gratuit de start, colectarea resurselor de bază și construirea așezărilor de breaslă.',
    highlights: ['Teritoriu gratuit de start', 'Minereuri & lemn runic', 'Misiuni zilnice'],
    accentClass: 'border-emerald-400/25 bg-emerald-500/[0.05]',
  },
  {
    id: 'ember-peaks',
    name: 'Culmile Jarului',
    biome: 'Munți Vulcanici & Gheață Neagră',
    danger: 'Ridicat',
    levelRange: 'Nivel 20–40',
    summary:
      'Zonă montană cu resurse rare pentru fierari și alchimiști, patrulată de creaturi elite și intrări către temnițe eroice.',
    highlights: ['Intrări Temnițe Eroice', 'Minereuri rare de jar', 'Evenimente mondiale'],
    accentClass: 'border-amber-400/25 bg-amber-500/[0.05]',
  },
  {
    id: 'obsidian-abyss',
    name: 'Abisul de Obsidian',
    biome: 'Ghețari Abisali',
    danger: 'Mitic',
    levelRange: 'Nivel 40+',
    summary:
      'Teritoriile de endgame unde apar boșii mitici și relicvele glaciare. Recomandat pentru grupuri coordonate sau bresle.',
    highlights: ['Boși Mitici', 'Relicve Glaciare', 'Pradă de sezon'],
    accentClass: 'border-[#C084FC]/30 bg-[#C084FC]/[0.05]',
  },
];

export function WorldMapView({ server, onNavigate }: WorldMapViewProps) {
  const [territories, setTerritories] = useState<TerritoryEntry[]>([]);
  const [dungeonsData, setDungeonsData] = useState<DungeonsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, dRes] = await Promise.allSettled([api.territories(), api.dungeons()]);
      if (tRes.status === 'fulfilled') setTerritories(tRes.value.territories);
      if (dRes.status === 'fulfilled') setDungeonsData(dRes.value);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const integrationStatus: IntegrationStatus = server?.integration?.status ?? 'unconfigured';
  const mapUrl = (import.meta.env.VITE_WORLD_MAP_URL as string | undefined)?.trim() || '';

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">Harta Lumii</h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Prezentare generală a regiunilor, zonei de Spawn, temnițelor și teritoriilor de pe
            IceLegends SMP.
          </p>
        </div>

        <IntegrationStatusBadge
          status={integrationStatus}
          label={server?.integration?.statusLabel}
          lastSyncedAt={server?.integration?.lastHeartbeatAt}
        />
      </div>

      {/* Live Map Integration Section */}
      {!mapUrl ? (
        <div className="space-y-4">
          <IntegrationBanner
            status={integrationStatus === 'connected' ? 'unavailable' : integrationStatus}
            title="Harta live (BlueMap / Dynmap) nu este configurată încă"
            description="URL-ul hărții interactive BlueMap/Dynmap nu este setat în configurația serverului. După activarea renderizării live prin IceLegendsCore, harta 3D va fi încorporată direct aici."
          />

          <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161D] p-6 sm:p-8">
            <div
              className="pointer-events-none absolute inset-0 opacity-60"
              style={{
                background:
                  'radial-gradient(520px circle at 20% 25%, rgba(56, 189, 248, 0.14), transparent 60%), radial-gradient(460px circle at 82% 75%, rgba(192, 132, 252, 0.10), transparent 62%)',
              }}
            />
            <div className="relative z-10 flex flex-col items-center justify-center py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8]">
                <MapIcon className="h-7 w-7" />
              </div>
              <h2 className="mt-4 font-display text-lg font-bold text-[#F8FAFC]">
                Hartă interactivă în pregătire
              </h2>
              <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-[#94A3B8]">
                Poți consulta mai jos regiunile oficiale ale lumii, zona de Spawn, intrările în
                temnițe și teritoriile revendicate. Coordonatele mormintelor personale nu apar
                niciodată pe harta publică.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 text-xs">
                {onNavigate && (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('territories')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-4 py-2 font-semibold text-[#7DD3FC] transition-colors hover:bg-[#38BDF8]/20"
                    >
                      <Shield className="h-3.5 w-3.5" />
                      Vezi Teritorii
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('dungeons')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-4 py-2 font-medium text-[#E2E8F0] transition-colors hover:border-[#38BDF8]/35"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      Vezi Expediții
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161D]">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3">
            <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-[#F8FAFC]">
              <Globe className="h-4 w-4 text-[#38BDF8]" />
              Hartă Live IceLegends SMP
            </span>
            <a
              href={mapUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-medium text-[#7DD3FC] hover:underline"
            >
              Deschide în filă nouă
            </a>
          </div>
          <iframe
            src={mapUrl}
            title="Harta interactivă IceLegends SMP"
            className="h-[480px] w-full border-0 bg-[#0C0E12]"
          />
        </section>
      )}

      {/* Regions & Spawn Overview */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#38BDF8]" />
          <h2 className="font-display text-base font-bold text-[#F8FAFC]">
            Regiuni & Zonă de Spawn
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {WORLD_REGIONS.map((region) => (
            <article
              key={region.id}
              className={`rounded-2xl border p-5 ${region.accentClass}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-md border border-white/[0.1] bg-[#0C0E12]/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#CBD5E1]">
                  {region.biome}
                </span>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="text-[#94A3B8]">{region.danger}</span>
                  <span className="text-[#64748B]">·</span>
                  <span className="text-[#7DD3FC]">{region.levelRange}</span>
                </div>
              </div>
              <h3 className="mt-3 font-display text-base font-bold text-[#F8FAFC]">
                {region.name}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">{region.summary}</p>
              <div className="mt-3.5 flex flex-wrap gap-1.5">
                {region.highlights.map((h) => (
                  <span
                    key={h}
                    className="rounded-lg border border-white/[0.08] bg-[#0C0E12]/70 px-2.5 py-1 text-[11px] text-[#E2E8F0]"
                  >
                    {h}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Dungeons & Territories Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Skull className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Temnițe din lume
              </h2>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('dungeons')}
                className="text-xs font-medium text-[#7DD3FC] hover:underline"
              >
                Toate expedițiile
              </button>
            )}
          </div>

          {loading ? (
            <LoadingPanel label="Se încarcă temnițele..." />
          ) : !dungeonsData || dungeonsData.dungeons.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-[#94A3B8]">
              Nu există temnițe încărcate momentan.
            </p>
          ) : (
            <div className="space-y-2.5">
              {dungeonsData.dungeons.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-semibold text-[#F8FAFC]">
                      {d.name}
                    </p>
                    <p className="truncate text-xs text-[#94A3B8]">Boss: {d.bossName}</p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-white/[0.08] bg-[#13161D] px-2.5 py-1 font-mono text-[11px] text-[#7DD3FC]">
                    Niv. {d.recommendedLevel}+
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-emerald-400" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Teritorii revendicate
              </h2>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('territories')}
                className="text-xs font-medium text-[#7DD3FC] hover:underline"
              >
                Gestionează
              </button>
            )}
          </div>

          {loading ? (
            <LoadingPanel label="Se încarcă teritoriile..." />
          ) : territories.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-[#94A3B8]">
              Nu există teritorii sincronizate încă. Revendicările apar automat din IceLegendsCore.
            </p>
          ) : (
            <div className="space-y-2.5">
              {territories.slice(0, 6).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-semibold text-[#F8FAFC]">
                      {t.name}
                    </p>
                    <p className="truncate text-xs text-[#94A3B8]">
                      {t.guildName ? `Breaslă: ${t.guildName}` : 'Teritoriu liber'} · {t.world}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-[#CBD5E1]">
                    {formatNumber(t.chunkCount)} chunk-uri
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. TERRITORIES VIEW
// ═════════════════════════════════════════════════════════════════════════════

export interface TerritoriesViewProps {
  user: User;
  onNavigate?: (page: string) => void;
}

const PERMISSION_MATRIX = [
  {
    role: 'Proprietar',
    build: true,
    containers: true,
    doors: true,
    pve: true,
    manage: true,
  },
  {
    role: 'Ofițer / Co-proprietar',
    build: true,
    containers: true,
    doors: true,
    pve: true,
    manage: true,
  },
  {
    role: 'Jucător de încredere (Trusted)',
    build: true,
    containers: true,
    doors: true,
    pve: true,
    manage: false,
  },
  {
    role: 'Membru Breaslă',
    build: false,
    containers: false,
    doors: true,
    pve: true,
    manage: false,
  },
  {
    role: 'Vizitator',
    build: false,
    containers: false,
    doors: false,
    pve: false,
    manage: false,
  },
];

export function TerritoriesView({ user, onNavigate }: TerritoriesViewProps) {
  const [data, setData] = useState<TerritoriesResponse | null>(null);
  const [guildsData, setGuildsData] = useState<GuildsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tRes, gRes] = await Promise.allSettled([api.territories(), api.guilds()]);
      if (tRes.status === 'fulfilled') {
        setData(tRes.value);
      } else {
        throw tRes.reason;
      }
      if (gRes.status === 'fulfilled') {
        setGuildsData(gRes.value);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-au putut încărca teritoriile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) return <LoadingPanel label="Se încarcă teritoriile..." />;
  if (error || !data) return <ErrorPanel message={error ?? 'Date indisponibile.'} onRetry={load} />;

  const myTerritories = data.territories.filter(
    (t) => user.clanId !== null && t.guildId === user.clanId,
  );
  const totalProtectedChunks = myTerritories.reduce((sum, t) => sum + t.chunkCount, 0);
  const trustedMembers = guildsData?.myGuild?.membersList ?? [];

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
            Teritorii & Protecții
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Protejează-ți construcțiile împotriva grief-ului, extinde suprafața în Galbeni și
            administrează permisiunile jucătorilor de încredere.
          </p>
        </div>
        <IntegrationStatusBadge status={data.integrationStatus} />
      </div>

      {data.integrationStatus !== 'connected' && (
        <IntegrationBanner
          status={data.integrationStatus}
          compact
          description="Modificările de protecție, revendicarea chunk-urilor și lista jucătorilor de încredere se sincronizează live cu IceLegendsCore."
        />
      )}

      {/* Starter Free Protection + Galbeni Expansion Info */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <section className="rounded-2xl border border-emerald-400/25 bg-[#13161D] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Teritoriu de start gratuit
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-[#F8FAFC]">
            Protecție inițială inclusă
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
            Fiecare jucător primește gratuit un teritoriu protejat de start (4 chunk-uri) pentru a-și
            construi baza în siguranță, fără costuri inițiale.
          </p>
        </section>

        <section className="rounded-2xl border border-[#38BDF8]/25 bg-[#13161D] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#7DD3FC]">
            <Coins className="h-4 w-4 text-[#FBBF24]" />
            Extindere cu Galbeni
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-[#F8FAFC]">
            Extindere progresivă pe chunk
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
            Chunk-urile suplimentare se achiziționează cu{' '}
            <strong className="text-[#E2E8F0]">Galbeni</strong> direct în joc. Costul crește
            progresiv pe măsură ce suprafața protejată se mărește.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#CBD5E1]">
            <Layers className="h-4 w-4 text-[#38BDF8]" />
            Suprafața ta protejată
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#F8FAFC]">
            {formatNumber(totalProtectedChunks)}{' '}
            <span className="text-xs font-normal text-[#94A3B8]">chunk-uri sincronizate</span>
          </p>
          <p className="mt-1.5 text-xs text-[#94A3B8]">
            Portofel disponibil:{' '}
            <strong className="font-mono text-[#FBBF24]">{formatGalbeni(user.coins)}</strong>
          </p>
        </section>
      </div>

      {/* Owned Territories & World Territories */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">
              Teritorii înregistrate ({data.territories.length})
            </h2>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="text-xs font-medium text-[#7DD3FC] hover:underline"
              >
                Deschide Harta
              </button>
            )}
          </div>

          {data.territories.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#0C0E12]/50 px-5 py-10 text-center">
              <MapPin className="mx-auto mb-2 h-5 w-5 text-[#64748B]" />
              <p className="text-sm font-medium text-[#CBD5E1]">
                Nu există teritorii sincronizate încă.
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Folosește comanda de revendicare pe serverul Minecraft pentru a-ți proteja baza;
                teritoriile tale și ale breslei vor apărea automat aici.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.territories.map((t) => {
                const isMine = user.clanId !== null && t.guildId === user.clanId;
                return (
                  <div
                    key={t.id}
                    className={`rounded-xl border p-4 ${
                      isMine
                        ? 'border-[#38BDF8]/35 bg-[#38BDF8]/[0.06]'
                        : 'border-white/[0.07] bg-[#0C0E12]/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-[#F8FAFC]">{t.name}</h3>
                        {isMine && (
                          <span className="rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/15 px-2 py-0.5 text-[10px] font-semibold text-[#7DD3FC]">
                            Breasla ta
                          </span>
                        )}
                      </div>
                      <span className="rounded-md border border-white/[0.08] bg-[#13161D] px-2 py-0.5 font-mono text-[11px] text-[#CBD5E1]">
                        {formatNumber(t.chunkCount)} chunk-uri
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                      <span>
                        Lume: <strong className="text-[#E2E8F0]">{t.world}</strong> · Deținător:{' '}
                        <strong className="text-[#E2E8F0]">
                          {t.guildName ?? 'Neasignat'}
                        </strong>
                      </span>
                      <span className="font-mono text-[11px] text-[#64748B]">
                        {t.updatedAt ? `Actualizat ${formatRelativeTimeRo(t.updatedAt)}` : t.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Trusted Players & Expansion Cost */}
        <section className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Jucători de încredere
              </h2>
            </div>

            {trustedMembers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.08] py-6 text-center text-xs text-[#94A3B8]">
                Niciun jucător de încredere sincronizat. Poți adăuga coechipieri din joc sau prin
                breaslă.
              </p>
            ) : (
              <div className="space-y-2">
                {trustedMembers.map((member) => (
                  <div
                    key={member.userId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <PlayerAvatar username={member.username} size={26} className="rounded-lg" />
                      <div>
                        <p className="text-xs font-semibold text-[#F8FAFC]">{member.username}</p>
                        <p className="text-[10px] text-[#94A3B8]">Nivel {member.level}</p>
                      </div>
                    </div>
                    <span className="rounded-md border border-white/[0.08] bg-[#13161D] px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1]">
                      {member.role}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
            <div className="mb-3 flex items-center gap-2">
              <Coins className="h-4 w-4 text-[#FBBF24]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Grilă orientativă de extindere
              </h2>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-2.5">
                <span className="text-[#CBD5E1]">Chunk-urile 1–4 (Start)</span>
                <span className="font-mono font-semibold text-emerald-300">Gratuit</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-2.5">
                <span className="text-[#CBD5E1]">Chunk-urile 5–12</span>
                <span className="font-mono font-semibold text-[#FBBF24]">
                  {formatGalbeni(250)} / chunk
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-2.5">
                <span className="text-[#CBD5E1]">Chunk-urile 13+</span>
                <span className="font-mono font-semibold text-[#FBBF24]">
                  {formatGalbeni(500)} / chunk
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Building & Container Permissions Matrix */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161D]">
        <div className="border-b border-white/[0.07] px-5 py-4">
          <h2 className="font-display text-base font-bold text-[#F8FAFC]">
            Matrice Permisiuni Construcție & Containere
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Regulile standard de acces aplicate automat în interiorul teritoriilor protejate.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-5 py-3">Nivel de acces</th>
                <th className="px-4 py-3 text-center">Construire / Distrugere</th>
                <th className="px-4 py-3 text-center">Cufere & Containere</th>
                <th className="px-4 py-3 text-center">Uși & Mecanisme</th>
                <th className="px-4 py-3 text-center">Interacțiune PvE</th>
                <th className="px-4 py-3 text-center">Administrare</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.role} className="hover:bg-[#1A1E28]/40">
                  <td className="px-5 py-3 font-medium text-[#F8FAFC]">{row.role}</td>
                  {[row.build, row.containers, row.doors, row.pve, row.manage].map((allowed, i) => (
                    <td key={i} className="px-4 py-3 text-center">
                      {allowed ? (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/12 text-emerald-300">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      ) : (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-[#64748B]">
                          —
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Territory History */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Archive className="h-4 w-4 text-[#94A3B8]" />
          <h2 className="font-display text-base font-bold text-[#F8FAFC]">
            Istoric modificări teritoriu
          </h2>
        </div>
        <p className="rounded-xl border border-dashed border-white/[0.08] bg-[#0C0E12]/40 px-4 py-6 text-center text-xs text-[#94A3B8]">
          Istoricul revendicărilor, extinderilor și modificărilor de permisiuni va fi înregistrat
          automat odată cu sincronizarea evenimentelor de teritoriu din IceLegendsCore.
        </p>
      </section>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. GRAVES VIEW (STRICTLY PRIVATE TO AUTHENTICATED PLAYER)
// ═════════════════════════════════════════════════════════════════════════════

export interface GravesViewProps {
  user: User;
  onNotify?: (message: string, tone?: 'info' | 'error') => void;
}

interface ExtendedGraveEntry extends GraveEntry {
  cause?: string | null;
  lostGalbeni?: number | null;
  lostXp?: number | null;
  items?: ItemDefinition[];
}

function getGraveStatus(grave: GraveEntry, nowMs: number): {
  kind: 'active' | 'recovered' | 'expired';
  label: string;
  badgeClass: string;
  remainingSec: number;
} {
  if (grave.recoveredAt || !grave.active) {
    if (grave.recoveredAt) {
      return {
        kind: 'recovered',
        label: 'Recuperat',
        badgeClass: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200',
        remainingSec: 0,
      };
    }
    return {
      kind: 'expired',
      label: 'Mutat la capelă',
      badgeClass: 'border-white/[0.1] bg-white/[0.05] text-[#94A3B8]',
      remainingSec: 0,
    };
  }

  if (grave.expiresAt) {
    const expMs = new Date(grave.expiresAt).getTime();
    if (!Number.isNaN(expMs)) {
      const rem = Math.max(0, Math.floor((expMs - nowMs) / 1000));
      if (rem === 0) {
        return {
          kind: 'expired',
          label: 'Mutat la capelă',
          badgeClass: 'border-amber-400/30 bg-amber-500/12 text-amber-200',
          remainingSec: 0,
        };
      }
      return {
        kind: 'active',
        label: 'Activ — se mută la capelă după 60 min. jucate',
        badgeClass: 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#7DD3FC]',
        remainingSec: rem,
      };
    }
  }

  return {
    kind: 'active',
    label: 'Activ — Recuperabil',
    badgeClass: 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#7DD3FC]',
    remainingSec: 0,
  };
}

export function GravesView({ user, onNotify }: GravesViewProps) {
  const [data, setData] = useState<GravesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'active' | 'recovered'>('all');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.graves());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-au putut încărca mormintele tale.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  async function handleCopyCoords(grave: GraveEntry) {
    const coordStr = `X: ${grave.x}, Y: ${grave.y}, Z: ${grave.z} (${grave.world})`;
    const ok = await copyToClipboard(coordStr);
    if (ok) {
      setCopiedId(grave.id);
      onNotify?.(`Coordonatele private au fost copiate: ${coordStr}`);
      window.setTimeout(() => setCopiedId((prev) => (prev === grave.id ? null : prev)), 2000);
    } else {
      onNotify?.('Nu s-au putut copia coordonatele.', 'error');
    }
  }

  if (loading && !data) return <LoadingPanel label="Se încarcă mormintele tale private..." />;
  if (error || !data) return <ErrorPanel message={error ?? 'Date indisponibile.'} onRetry={load} />;

  const graves = data.graves as ExtendedGraveEntry[];
  const filtered = graves.filter((g) => {
    const st = getGraveStatus(g, nowMs);
    if (filter === 'active') return st.kind === 'active';
    if (filter === 'recovered') return st.kind === 'recovered';
    return true;
  });

  const activeCount = graves.filter((g) => getGraveStatus(g, nowMs).kind === 'active').length;

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
              Decese & Morminte
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-200">
              <Lock className="h-3.5 w-3.5" />
              Coordonate Strict Private
            </span>
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Vizibile exclusiv pentru contul tău (
            <strong className="text-[#E2E8F0]">{user.minecraftName ?? user.username}</strong>).
            Niciun alt jucător nu poate vedea coordonatele sau conținutul mormintelor tale.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#13161D] px-3.5 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#38BDF8]/40"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Actualizează
        </button>
      </div>

      {/* Privacy Guarantee Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.06] px-4 py-3 text-xs text-emerald-100">
        <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-emerald-200">Protecție anti-loot activă:</strong>{' '}
          API-ul returnează exclusiv mormintele asociate sesiunii tale autentificate. Coordonatele
          X / Y / Z nu sunt publicate pe harta lumii sau în fluxul de activitate.
        </p>
      </div>

      {!data.integration.gravesEnabled && (
        <IntegrationBanner
          status={data.integration.status}
          compact
          description="Mormintele noi, obiectele recuperabile și temporizatoarele de expirare se sincronizează automat când pluginul IceLegendsCore este conectat."
        />
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all' as const, label: `Toate (${graves.length})` },
            { id: 'active' as const, label: `Active (${activeCount})` },
            { id: 'recovered' as const, label: 'Recuperate' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                filter === tab.id
                  ? 'border-[#F8FAFC] bg-[#F8FAFC] text-[#0C0E12]'
                  : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Graves List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#13161D] px-6 py-14 text-center">
          <Skull className="mx-auto mb-3 h-7 w-7 text-[#64748B]" />
          <p className="font-display text-sm font-semibold text-[#CBD5E1]">
            Nu ai morminte în această categorie.
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Când mori pe serverul IceLegends SMP, mormântul tău privat va apărea aici împreună cu
            coordonatele X / Y / Z și cronometrul de recuperare.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((grave) => {
            const st = getGraveStatus(grave, nowMs);
            const items = Array.isArray(grave.items) ? grave.items : [];

            return (
              <article
                key={grave.id}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#13161D] p-5"
              >
                <div className="space-y-4">
                  {/* Top row: status + timestamp */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.badgeClass}`}
                    >
                      <Skull className="h-3 w-3" />
                      {st.label}
                    </span>
                    <span className="font-mono text-[11px] text-[#94A3B8]">
                      {formatDateTimeRo(grave.createdAt)}
                    </span>
                  </div>

                  {/* Cause & World */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-[#64748B]">
                        Cauză deces
                      </p>
                      <p className="mt-0.5 font-display text-sm font-bold text-[#F8FAFC]">
                        {grave.cause?.trim() || 'Deces înregistrat pe server'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] uppercase tracking-wider text-[#64748B]">Lume</p>
                      <p className="mt-0.5 font-mono text-xs font-semibold text-[#7DD3FC]">
                        {grave.world}
                      </p>
                    </div>
                  </div>

                  {/* Private Coordinates with click-to-copy */}
                  <button
                    type="button"
                    onClick={() => void handleCopyCoords(grave)}
                    title="Click pentru a copia coordonatele private"
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#38BDF8]/30 bg-[#0C0E12] px-4 py-3 text-left transition-colors hover:border-[#38BDF8]/55"
                  >
                    <div className="flex items-center gap-2.5">
                      <Lock className="h-4 w-4 shrink-0 text-emerald-400" />
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                          Coordonate private (click pentru copiere)
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-[#F8FAFC]">
                          X: {grave.x} · Y: {grave.y} · Z: {grave.z}
                        </p>
                      </div>
                    </div>
                    {copiedId === grave.id ? (
                      <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Copy className="h-4 w-4 shrink-0 text-[#94A3B8]" />
                    )}
                  </button>

                  {/* Metrics: Items, Lost Galbeni, Lost XP, Countdown */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-2.5">
                      <span className="text-[10px] text-[#94A3B8]">Obiecte</span>
                      <p className="mt-0.5 font-mono text-sm font-bold text-[#F8FAFC]">
                        {formatNumber(grave.itemCount)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-2.5">
                      <span className="text-[10px] text-[#94A3B8]">Galbeni pierduți</span>
                      <p className="mt-0.5 font-mono text-sm font-bold text-[#FBBF24]">
                        {typeof grave.lostGalbeni === 'number'
                          ? formatNumber(grave.lostGalbeni)
                          : '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-2.5">
                      <span className="text-[10px] text-[#94A3B8]">XP pierdut</span>
                      <p className="mt-0.5 font-mono text-sm font-bold text-[#7DD3FC]">
                        {typeof grave.lostXp === 'number' ? formatNumber(grave.lostXp) : '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-2.5">
                      <span className="text-[10px] text-[#94A3B8]">Timp rămas</span>
                      <p className="mt-0.5 font-mono text-sm font-bold text-[#F8FAFC]">
                        {st.kind === 'active'
                          ? st.remainingSec > 0
                            ? formatDurationRo(st.remainingSec)
                            : 'Activ'
                          : '—'}
                      </p>
                    </div>
                  </div>

                  {/* Recoverable Items */}
                  {items.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Obiecte recuperabile
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {items.map((item) => (
                          <ItemCard key={item.id} item={item} variant="compact" />
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0C0E12]/50 px-3.5 py-2.5 text-xs text-[#94A3B8]">
                      <Package className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                      <span>
                        {grave.itemCount > 0
                          ? `${formatNumber(grave.itemCount)} obiecte salvate în mormânt — recuperează-le la coordonatele de mai sus.`
                          : 'Fără obiecte înregistrate în acest mormânt.'}
                      </span>
                    </div>
                  )}
                </div>

                {grave.recoveredAt && (
                  <p className="mt-4 border-t border-white/[0.07] pt-3 text-[11px] text-emerald-300">
                    Recuperat la: {formatDateTimeRo(grave.recoveredAt)}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. SEASON VIEW
// ═════════════════════════════════════════════════════════════════════════════

export interface SeasonViewProps {
  server?: ServerInfo | null;
  onNavigate?: (page: string) => void;
}

export function SeasonView({ server, onNavigate }: SeasonViewProps) {
  const [seasonRes, setSeasonRes] = useState<SeasonResponse | null>(null);
  const [seasonalQuests, setSeasonalQuests] = useState<QuestDef[]>([]);
  const [achievementsData, setAchievementsData] = useState<AchievementsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, qRes, aRes] = await Promise.allSettled([
        api.season(),
        api.quests(),
        api.achievements(),
      ]);
      if (sRes.status === 'fulfilled') {
        setSeasonRes(sRes.value);
      } else {
        throw sRes.reason;
      }
      if (qRes.status === 'fulfilled') {
        setSeasonalQuests(qRes.value.quests.filter((q) => q.category === 'seasonal'));
      }
      if (aRes.status === 'fulfilled') {
        setAchievementsData(aRes.value);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-au putut încărca datele sezonului.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const season: SeasonInfo | null = seasonRes?.season ?? server?.season ?? null;

  const countdownText = useMemo(() => {
    if (!season) return '—';
    if (typeof season.endsAt === 'string') {
      const diffSec = Math.floor((new Date(season.endsAt).getTime() - Date.now()) / 1000);
      if (Number.isFinite(diffSec)) {
        return diffSec > 0 ? formatDurationRo(diffSec) : 'Încheiat';
      }
    }
    if (typeof season.daysRemaining === 'number' && Number.isFinite(season.daysRemaining)) {
      return `${formatNumber(season.daysRemaining)} zile`;
    }
    return '—';
  }, [season]);

  if (loading && !seasonRes) return <LoadingPanel label="Se încarcă sezonul curent..." />;
  if (error || !seasonRes) {
    return <ErrorPanel message={error ?? 'Date indisponibile.'} onRetry={load} />;
  }

  const seasonName =
    season && typeof season.name === 'string' && season.name.trim()
      ? season.name
      : season && typeof season.number === 'number'
        ? `Sezonul ${season.number}`
        : 'Sezon în așteptare';

  const seasonTheme =
    season && typeof season.theme === 'string' && season.theme.trim()
      ? season.theme
      : 'Cronicile Nordului Înghețat';

  const progressPct =
    season && typeof season.progressPct === 'number' && Number.isFinite(season.progressPct)
      ? Math.max(0, Math.min(100, Math.round(season.progressPct)))
      : null;

  const seasonalAchievements = (achievementsData?.achievements ?? []).filter(
    (a) => a.category.toLowerCase().includes('sezon') || a.rarity === 'glacial_relic',
  );
  const displayAchievements =
    seasonalAchievements.length > 0
      ? seasonalAchievements
      : (achievementsData?.achievements ?? []).slice(0, 4);

  const leaderboard = server?.leaderboard ?? [];
  const archives = Array.isArray(season?.archives)
    ? (season.archives as Array<{ name?: string; period?: string; winner?: string }>)
    : [];

  return (
    <div className="space-y-6 animate-panel-in">
      {seasonRes.integration.status !== 'connected' && (
        <IntegrationBanner
          status={seasonRes.integration.status}
          compact
          description="Datele live ale sezonului, progresul comunitar și clasamentele se actualizează automat prin IceLegendsCore."
        />
      )}

      {/* Season Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161D]">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(620px circle at 85% 20%, rgba(56, 189, 248, 0.18), transparent 62%), linear-gradient(135deg, rgba(16, 24, 36, 0.96) 0%, rgba(12, 14, 18, 0.98) 100%)',
          }}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#38BDF8]/40 to-transparent" />

        <div className="relative z-10 space-y-5 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-3 py-1 text-xs font-semibold text-[#7DD3FC]">
                <Crown className="h-3.5 w-3.5" />
                {seasonRes.active ? 'Sezon Activ' : 'Sezon Nesincronizat'}
              </span>
              <span className="rounded-full border border-white/[0.08] bg-[#0C0E12]/80 px-3 py-1 font-mono text-[11px] text-[#94A3B8]">
                Fus orar: Europe/Bucharest
              </span>
            </div>

            <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0C0E12]/80 px-3.5 py-2 text-xs">
              <CalendarClock className="h-4 w-4 text-[#38BDF8]" />
              <span className="text-[#94A3B8]">Timp rămas:</span>
              <strong className="font-mono text-[#F8FAFC]">{countdownText}</strong>
            </div>
          </div>

          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F8FAFC]">
              {seasonName}
            </h1>
            <p className="mt-1.5 text-sm text-[#CBD5E1]">{seasonTheme}</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 px-4 py-3">
              <span className="text-[11px] text-[#94A3B8]">Dată început</span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#F8FAFC]">
                {formatDateTimeRo(season?.startsAt)}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 px-4 py-3">
              <span className="text-[11px] text-[#94A3B8]">Dată final</span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#F8FAFC]">
                {formatDateTimeRo(season?.endsAt)}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 px-4 py-3">
              <span className="text-[11px] text-[#94A3B8]">Progres comunitate</span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[#7DD3FC]">
                {progressPct !== null ? `${progressPct}%` : '—'}
              </p>
            </div>
          </div>

          {/* Community Progression Bar */}
          <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/80 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F8FAFC]">Bară de progres comunitar</span>
              <span className="font-mono text-[#94A3B8]">
                {progressPct !== null
                  ? `${progressPct}% din obiectivele sezonului`
                  : 'Așteaptă sincronizarea sezonului'}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[#1A1E28]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#67E8F9] transition-all duration-300"
                style={{ width: `${progressPct ?? 0}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Seasonal Objectives & Achievements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Obiective de sezon
              </h2>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('quests')}
                className="text-xs font-medium text-[#7DD3FC] hover:underline"
              >
                Toate misiunile
              </button>
            )}
          </div>

          {seasonalQuests.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-[#94A3B8]">
              Obiectivele sezoniere vor apărea aici odată cu activarea sezonului.
            </p>
          ) : (
            <div className="space-y-3">
              {seasonalQuests.map((q) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[#F8FAFC]">{q.title}</h3>
                    <span className="font-mono text-[11px] text-[#7DD3FC]">
                      Niv. {q.recommendedLevel}+
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#94A3B8]">{q.objective}</p>
                  <p className="mt-2 text-[11px] text-[#FBBF24]">Recompensă: {q.rewardSummary}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[#FBBF24]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Realizări de sezon
              </h2>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('achievements')}
                className="text-xs font-medium text-[#7DD3FC] hover:underline"
              >
                Vezi toate
              </button>
            )}
          </div>

          {displayAchievements.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-[#94A3B8]">
              Nu există realizări sezoniere încărcate momentan.
            </p>
          ) : (
            <div className="space-y-2.5">
              {displayAchievements.map((ach) => {
                const rarity = getRarityMeta(ach.rarity);
                return (
                  <div
                    key={ach.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-display text-sm font-semibold text-[#F8FAFC]">
                          {ach.title}
                        </p>
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${rarity.badgeClass}`}
                        >
                          {rarity.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#94A3B8]">{ach.description}</p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-[#FBBF24]">
                      +{ach.points} pct
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Leaderboard & Archives */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#FBBF24]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Clasament sezonier
              </h2>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('leaderboards')}
                className="text-xs font-medium text-[#7DD3FC] hover:underline"
              >
                Clasamente complete
              </button>
            )}
          </div>

          {leaderboard.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-[#94A3B8]">
              Clasamentul sezonier va fi populat pe măsură ce jucătorii acumulează nivel și XP.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {leaderboard.slice(0, 8).map((entry) => (
                <div
                  key={`${entry.rank}-${entry.username}`}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/[0.06] font-mono text-xs font-bold text-[#F8FAFC]">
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
                  <div className="shrink-0 text-right font-mono text-xs">
                    <p className="font-semibold text-[#F8FAFC]">Nivel {entry.level}</p>
                    <p className="text-[11px] text-[#64748B]">{formatNumber(entry.xp)} XP</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-5 lg:col-span-5">
          {/* Previous Season Archives */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
            <div className="mb-3 flex items-center gap-2">
              <Archive className="h-4 w-4 text-[#94A3B8]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Arhivă sezoane anterioare
              </h2>
            </div>

            {archives.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.08] py-6 text-center text-xs text-[#94A3B8]">
                Nu există încă sezoane încheiate în arhivă. Rezultatele finale și câștigătorii
                fiecărui sezon vor fi păstrați permanent aici.
              </p>
            ) : (
              <div className="space-y-2">
                {archives.map((arc, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-3 text-xs"
                  >
                    <p className="font-semibold text-[#F8FAFC]">
                      {arc.name ?? `Sezonul #${idx + 1}`}
                    </p>
                    <p className="mt-0.5 text-[#94A3B8]">
                      {arc.period ?? '—'} · Top 1: {arc.winner ?? '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Seasonal Reset Policy */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
            <div className="mb-3 flex items-center gap-2">
              <Info className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Politica de resetare sezonieră
              </h2>
            </div>
            <div className="space-y-2.5 text-xs leading-relaxed text-[#CBD5E1]">
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.05] p-3">
                <p className="font-semibold text-emerald-200">Se păstrează permanent</p>
                <p className="mt-1 text-[#94A3B8]">
                  Contul asociat Minecraft, cosmeticele decorative, titlurile de sezon, realizările
                  deblocate și istoricul din arhivă.
                </p>
              </div>
              <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.05] p-3">
                <p className="font-semibold text-amber-200">Se resetează la noul sezon</p>
                <p className="mt-1 text-[#94A3B8]">
                  Harta de resurse, economia în Galbeni, nivelurile RPG, teritoriile și clasamentele
                  sezoniere, pentru un start echitabil pentru toți jucătorii.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. SETTINGS VIEW
// ═════════════════════════════════════════════════════════════════════════════

export interface SettingsViewProps {
  user: User;
  onUserUpdate: (user: User) => void;
  onLogout: () => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

interface PrivacyPreferences {
  showInLeaderboards: boolean;
  allowPrivateMessages: boolean;
  compactGraveSummary: boolean;
}

const PRIVACY_STORAGE_KEY = 'icelegends_privacy_prefs';

function loadPrivacyPrefs(): PrivacyPreferences {
  try {
    const raw = window.localStorage.getItem(PRIVACY_STORAGE_KEY);
    if (!raw) {
      return {
        showInLeaderboards: true,
        allowPrivateMessages: true,
        compactGraveSummary: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PrivacyPreferences>;
    return {
      showInLeaderboards: parsed.showInLeaderboards ?? true,
      allowPrivateMessages: parsed.allowPrivateMessages ?? true,
      compactGraveSummary: parsed.compactGraveSummary ?? false,
    };
  } catch {
    return {
      showInLeaderboards: true,
      allowPrivateMessages: true,
      compactGraveSummary: false,
    };
  }
}

export function SettingsView({ user, onUserUpdate, onLogout, onNotify }: SettingsViewProps) {
  const [linkPayload, setLinkPayload] = useState<MinecraftLinkStartResponse | null>(null);
  const [linkingBusy, setLinkingBusy] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [sessionBusy, setSessionBusy] = useState<'current' | 'all' | null>(null);
  const [prefs, setPrefs] = useState<PrivacyPreferences>(() => loadPrivacyPrefs());

  const roleMeta = getRoleMeta(user.role);

  function updatePref<K extends keyof PrivacyPreferences>(key: K, value: PrivacyPreferences[K]) {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        window.localStorage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage restrictions.
      }
      return next;
    });
    onNotify('Preferința de confidențialitate a fost salvată.');
  }

  async function handleStartLink() {
    if (linkingBusy) return;
    setLinkingBusy(true);
    try {
      const res = await api.startMinecraftLink();
      setLinkPayload(res);
      onNotify('Codul de asociere a fost generat. Introdu comanda pe serverul Minecraft.');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut genera codul de asociere.',
        'error',
      );
    } finally {
      setLinkingBusy(false);
    }
  }

  async function handleUnlink() {
    if (linkingBusy) return;
    setLinkingBusy(true);
    try {
      const res = await api.unlinkMinecraft();
      if (res.user) onUserUpdate(res.user);
      setLinkPayload(null);
      onNotify(res.message);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut elimina asocierea contului.',
        'error',
      );
    } finally {
      setLinkingBusy(false);
    }
  }

  async function handleCopyCommand() {
    if (!linkPayload) return;
    const ok = await copyToClipboard(linkPayload.command);
    if (ok) {
      setCopiedCmd(true);
      onNotify(`Comanda „${linkPayload.command}” a fost copiată.`);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    }
  }

  async function handleLogoutCurrent() {
    if (sessionBusy) return;
    setSessionBusy('current');
    try {
      await api.logout();
    } catch {
      // Clear local session regardless.
    } finally {
      setSessionBusy(null);
      onLogout();
    }
  }

  async function handleLogoutAll() {
    if (sessionBusy) return;
    setSessionBusy('all');
    try {
      const res = await api.logoutAll();
      onNotify(res.message || 'Toate sesiunile active au fost revocate.');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-au putut revoca toate sesiunile.',
        'error',
      );
    } finally {
      setSessionBusy(null);
      onLogout();
    }
  }

  return (
    <div className="space-y-6 animate-panel-in">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">Setări Cont</h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Administrează asocierea contului Minecraft (UUID), sesiunile active, fusul orar și
          confidențialitatea.
        </p>
      </div>

      {/* Account Overview */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
        <div className="flex items-center gap-3.5">
          <PlayerAvatar
            username={user.minecraftName ?? user.username}
            size={48}
            className="rounded-xl"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-[#F8FAFC]">{user.username}</h2>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.className}`}
              >
                {roleMeta.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Clasă RPG: <strong className="text-[#E2E8F0]">{getRpgClassLabel(user.rpgClass)}</strong>{' '}
              · Nivel <strong className="font-mono text-[#E2E8F0]">{user.level}</strong>
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
            user.minecraftLinked
              ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
              : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {user.minecraftLinked ? 'Cont Minecraft asociat' : 'Cont Minecraft neasociat'}
        </span>
      </section>

      {/* Minecraft Account Linking (UUID) */}
      <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Asociere Cont Minecraft (UUID)
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              Leagă-ți contul de pe serverul <code className="font-mono text-[#7DD3FC]">mc.ice4legends.com</code>{' '}
              pentru sincronizarea inventarului, Galbenilor, livrărilor și mormintelor private.
            </p>
          </div>

          {user.minecraftLinked ? (
            <button
              type="button"
              disabled={linkingBusy}
              onClick={() => void handleUnlink()}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
            >
              {linkingBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Unlink className="h-3.5 w-3.5" />
              )}
              Dezasociază contul
            </button>
          ) : (
            <button
              type="button"
              disabled={linkingBusy}
              onClick={() => void handleStartLink()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:opacity-50"
            >
              {linkingBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              Generează cod /link
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3.5">
            <span className="text-[11px] text-[#94A3B8]">Nume Minecraft</span>
            <p className="mt-1 font-mono text-sm font-semibold text-[#F8FAFC]">
              {user.minecraftName ?? '—'}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3.5">
            <span className="text-[11px] text-[#94A3B8]">UUID Minecraft</span>
            <p className="mt-1 truncate font-mono text-xs font-semibold text-[#CBD5E1]">
              {user.minecraftUuid ?? '—'}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3.5">
            <span className="text-[11px] text-[#94A3B8]">Ultima sincronizare</span>
            <p className="mt-1 font-mono text-xs font-semibold text-[#CBD5E1]">
              {formatDateTimeRo(user.lastSyncAt)}
            </p>
          </div>
        </div>

        {linkPayload && !user.minecraftLinked && (
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/[0.08] p-4 sm:flex-row sm:items-center">
            <div className="space-y-1 text-xs">
              <p className="font-display text-sm font-bold text-[#F8FAFC]">
                Rulează comanda în joc pentru finalizare
              </p>
              <p className="text-[#CBD5E1]">{linkPayload.instructions}</p>
              <p className="font-mono text-[11px] text-[#94A3B8]">
                Expiră la: {formatDateTimeRo(linkPayload.expiresAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCommand()}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#38BDF8]/40 bg-[#0C0E12] px-4 py-2.5 font-mono text-xs font-semibold text-[#7DD3FC] transition-colors hover:bg-[#13161D]"
            >
              {copiedCmd ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {linkPayload.command}
            </button>
          </div>
        )}
      </section>

      {/* Security & Sessions */}
      <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-6">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-300" />
          <h2 className="font-display text-base font-bold text-[#F8FAFC]">
            Securitate & Sesiuni
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-[#94A3B8]">
          Dacă suspectezi acces neautorizat sau te-ai conectat de pe un alt dispozitiv, poți revoca
          sesiunea curentă sau toate sesiunile active simultan.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={sessionBusy !== null}
            onClick={() => void handleLogoutCurrent()}
            className="inline-flex items-center gap-2 rounded-xl border border-white/[0.12] bg-[#1A1E28] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#38BDF8]/40 disabled:opacity-50"
          >
            {sessionBusy === 'current' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            Revocă sesiunea curentă
          </button>

          <button
            type="button"
            disabled={sessionBusy !== null}
            onClick={() => void handleLogoutAll()}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-2.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
          >
            {sessionBusy === 'all' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            Revocă toate sesiunile active
          </button>
        </div>
      </section>

      {/* Timezone & Privacy Preferences */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-6">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#38BDF8]" />
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">
              Fus orar & Formatare
            </h2>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#94A3B8]">Fus orar oficial portal</span>
              <span className="rounded-md border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2.5 py-0.5 font-mono font-semibold text-[#7DD3FC]">
                Europe/Bucharest
              </span>
            </div>
            <p className="mt-2 text-[#94A3B8]">
              Toate datele, evenimentele mondiale, licitațiile și sezoanele sunt afișate în ora
              României (format 24h):{' '}
              <strong className="font-mono text-[#E2E8F0]">
                {formatDateTimeRo(new Date().toISOString())}
              </strong>
            </p>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-6">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-400" />
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">
              Preferințe de confidențialitate
            </h2>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-4 py-3">
              <div>
                <p className="font-semibold text-[#F8FAFC]">Afișare în clasamente publice</p>
                <p className="text-[11px] text-[#94A3B8]">
                  Permite afișarea progresului tău în clasamentele de sezon și arenă.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.showInLeaderboards}
                onChange={(e) => updatePref('showInLeaderboards', e.target.checked)}
                className="h-4 w-4 accent-[#38BDF8]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-4 py-3">
              <div>
                <p className="font-semibold text-[#F8FAFC]">Acceptă mesaje private în chat</p>
                <p className="text-[11px] text-[#94A3B8]">
                  Permite jucătorilor să îți trimită mesaje directe prin canalul privat.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.allowPrivateMessages}
                onChange={(e) => updatePref('allowPrivateMessages', e.target.checked)}
                className="h-4 w-4 accent-[#38BDF8]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-4 py-3">
              <div>
                <p className="font-semibold text-[#F8FAFC]">
                  Ascunde coordonatele mormintelor de alți jucători
                </p>
                <p className="text-[11px] text-emerald-300">
                  Activat permanent la nivel de server (nu poate fi dezactivat).
                </p>
              </div>
              <input
                type="checkbox"
                checked
                disabled
                className="h-4 w-4 cursor-not-allowed accent-emerald-400"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
}
