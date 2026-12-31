import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Award,
  Check,
  Clock,
  Coins,
  Compass,
  Crown,
  Flame,
  FlaskConical,
  Gift,
  Hammer,
  History,
  Leaf,
  Loader2,
  Lock,
  Pickaxe,
  RefreshCw,
  ScrollText,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Store,
  Swords,
  Timer,
  Trees,
  Trophy,
  Users,
  Utensils,
} from 'lucide-react';
import {
  api,
  ApiError,
  type AchievementsResponse,
  type BestiaryResponse,
  type CosmeticsResponse,
  type DungeonsResponse,
  type ProfessionId,
  type ProfessionsResponse,
  type QuestCategory,
  type QuestsResponse,
  type RpgCollection,
  type RpgDungeon,
  type SeasonInfo,
  type User,
} from '../api';
import {
  formatDateRo,
  formatDateTimeRo,
  formatGalbeni,
  formatNumber,
  formatRelativeTimeRo,
  getRarityMeta,
} from '../utils/format';
import { IntegrationBanner } from './shared/IntegrationBanner';
import { ItemCard, type ItemDefinition } from './shared/ItemCard';

export interface AdventureViewProps {
  user?: User | null;
  onUserUpdate?: (user: User) => void;
  onNotify?: (message: string, tone?: 'info' | 'error') => void;
  onNavigate?: (page: string) => void;
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center py-20 text-sm text-[#94A3B8]">
      <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#38BDF8]" />
      {label}
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-10 text-center">
      <p className="text-sm text-rose-300">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-4 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#38BDF8]/40"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Reîncearcă
      </button>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. PROFESSIONS VIEW
// ═════════════════════════════════════════════════════════════════════════════

function ProfessionIcon({ id, className = 'h-4 w-4' }: { id: ProfessionId; className?: string }) {
  switch (id) {
    case 'miner':
      return <Pickaxe className={className} />;
    case 'fierar':
      return <Hammer className={className} />;
    case 'herbalist':
      return <Leaf className={className} />;
    case 'alchimist':
      return <FlaskConical className={className} />;
    case 'tamplar':
      return <Trees className={className} />;
    case 'bucatar':
      return <Utensils className={className} />;
  }
}

export function ProfessionsView({ onNavigate }: AdventureViewProps) {
  const [data, setData] = useState<ProfessionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<ProfessionId>('miner');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.professions();
      setData(res);
      if (res.activeProfessions[0]?.id) {
        setSelectedId(res.activeProfessions[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-au putut încărca profesiile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) return <LoadingState label="Se încarcă profesiile..." />;
  if (error || !data) return <ErrorState message={error ?? 'Date indisponibile.'} onRetry={load} />;

  const activeMap = new Map(data.activeProfessions.map((p) => [p.id, p]));
  const selectedProf = data.professions.find((p) => p.id === selectedId) ?? data.professions[0];
  const selectedActive = selectedProf ? activeMap.get(selectedProf.id) : undefined;
  const activeLevel = selectedActive?.level ?? 0;

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">Profesii & Meșteșuguri</h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Poți avea maximum <strong className="text-[#F8FAFC]">{data.maxActive} profesii active</strong>{' '}
            simultan. Progresul profesiilor anterioare se păstrează în arhivă.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1 font-medium text-[#7DD3FC]">
            Active: <strong className="font-mono">{data.activeProfessions.length}/{data.maxActive}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#13161D] px-3 py-1 text-[#94A3B8]">
            <Clock className="h-3.5 w-3.5" />
            {data.switchCooldownEndsAt
              ? `Schimbare disponibilă ${formatRelativeTimeRo(data.switchCooldownEndsAt)}`
              : 'Fără cooldown de schimbare'}
          </span>
        </div>
      </div>

      {!data.integration.professionsEnabled && (
        <IntegrationBanner
          status={data.integration.status}
          compact
          description="Catalogul complet de profesii și rețete este disponibil pentru consultare. Activarea și progresul în timp real se sincronizează prin IceLegendsCore."
        />
      )}

      {/* Active Professions Overview */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {Array.from({ length: data.maxActive }, (_, slotIdx) => {
          const entry = data.activeProfessions[slotIdx];
          const def = entry ? data.professions.find((p) => p.id === entry.id) : null;
          if (!entry || !def) {
            return (
              <div
                key={`slot-${slotIdx}`}
                className="flex items-center gap-4 rounded-2xl border border-dashed border-white/[0.1] bg-[#13161D]/60 p-5"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0C0E12] text-[#64748B]">
                  <Pickaxe className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-sm font-semibold text-[#CBD5E1]">
                    Slot profesie activă #{slotIdx + 1} — Liber
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Alege o profesie în joc pentru a acumula nivel, rețete și bonusuri.
                  </p>
                </div>
              </div>
            );
          }

          const nextXp = entry.nextLevelXp ?? Math.max(250, entry.level * 250);
          const pct = Math.min(100, Math.round((entry.xp / nextXp) * 100));

          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => setSelectedId(entry.id)}
              className="rounded-2xl border border-[#38BDF8]/35 bg-[#13161D] p-5 text-left transition-colors hover:bg-[#171B24]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#38BDF8]">
                    <ProfessionIcon id={def.id} className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-[#F8FAFC]">{def.name}</h2>
                    <p className="text-xs text-[#94A3B8]">{def.role}</p>
                  </div>
                </div>
                <span className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-2.5 py-0.5 font-mono text-xs font-bold text-[#7DD3FC]">
                  Niv. {entry.level}
                </span>
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-[#94A3B8]">Progres XP</span>
                  <span className="font-mono text-[#CBD5E1]">
                    {formatNumber(entry.xp)} / {formatNumber(nextXp)} XP ({pct}%)
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#0C0E12]">
                  <div
                    className="h-full rounded-full bg-[#38BDF8]"
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* 6 Professions Selector */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {data.professions.map((prof) => {
          const isActive = activeMap.has(prof.id);
          const isSelected = selectedProf?.id === prof.id;
          return (
            <button
              key={prof.id}
              type="button"
              onClick={() => setSelectedId(prof.id)}
              className={`flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-colors ${
                isSelected
                  ? 'border-[#38BDF8]/50 bg-[#141C27]'
                  : 'border-white/[0.08] bg-[#13161D] hover:border-white/[0.18]'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                    isActive
                      ? 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#38BDF8]'
                      : 'border-white/[0.08] bg-[#0C0E12] text-[#CBD5E1]'
                  }`}
                >
                  <ProfessionIcon id={prof.id} />
                </span>
                {isActive && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Activă
                  </span>
                )}
              </div>
              <div>
                <p className="font-display text-sm font-bold text-[#F8FAFC]">{prof.name}</p>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">{prof.role}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Profession Details */}
      {selectedProf && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#13161D] p-6 lg:col-span-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#38BDF8]">
                <ProfessionIcon id={selectedProf.id} className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                  {selectedProf.name}
                </h3>
                <p className="text-xs text-[#7DD3FC]">{selectedProf.role}</p>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[#CBD5E1]">{selectedProf.description}</p>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                Bonusuri pasive
              </h4>
              <ul className="space-y-1.5 text-xs text-[#E2E8F0]">
                {selectedProf.bonuses.map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-white/[0.07] pt-4 sm:grid-cols-2">
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Materiale cheie
                </h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedProf.materials.map((mat) => (
                    <span
                      key={mat}
                      className="rounded-lg border border-white/[0.08] bg-[#0C0E12] px-2.5 py-1 text-[11px] text-[#CBD5E1]"
                    >
                      {mat}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Produse exclusive
                </h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedProf.exclusiveProducts.map((prod) => (
                    <span
                      key={prod}
                      className="rounded-lg border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-2.5 py-1 text-[11px] text-[#7DD3FC]"
                    >
                      {prod}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Commercial opportunities */}
            <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                  <Store className="h-3.5 w-3.5" />
                  Oportunități comerciale
                </span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('market')}
                    className="text-[11px] font-semibold text-[#38BDF8] hover:underline"
                  >
                    Deschide Piața
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">
                Produsele exclusive ale profesiei <strong className="text-[#F8FAFC]">{selectedProf.name}</strong>{' '}
                pot fi valorificate pe Piața Jucătorilor pentru Galbeni și sunt cerute frecvent de
                bresle.
              </p>
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#13161D] p-6 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                Rețete ({selectedProf.recipes.length})
              </h3>
              <span className="text-xs text-[#94A3B8]">
                {selectedActive ? `Nivelul tău: ${activeLevel}` : 'Profesie inactivă'}
              </span>
            </div>

            <div className="space-y-3">
              {selectedProf.recipes.map((recipe) => {
                const unlocked = Boolean(selectedActive && activeLevel >= recipe.requiredLevel);
                const rarity = getRarityMeta(recipe.output.rarity);
                return (
                  <div
                    key={recipe.id}
                    className={`rounded-xl border p-4 ${
                      unlocked
                        ? 'border-emerald-400/25 bg-[#0C0E12]/80'
                        : 'border-white/[0.07] bg-[#0C0E12]/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {unlocked ? (
                          <Check className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Lock className="h-4 w-4 text-[#64748B]" />
                        )}
                        <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                          {recipe.name}
                        </h4>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${rarity.badgeClass}`}
                        >
                          {rarity.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#94A3B8]">
                          Niv. {recipe.requiredLevel}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[#94A3B8]">Materiale:</span>
                        {recipe.materials.map((m) => (
                          <span
                            key={m.item}
                            className="rounded-md border border-white/[0.07] bg-[#13161D] px-2 py-0.5 font-mono text-[11px] text-[#E2E8F0]"
                          >
                            {m.quantity}× {m.item}
                          </span>
                        ))}
                      </div>
                      <span className="font-medium text-[#7DD3FC]">
                        Rezultat: {recipe.output.quantity}× {recipe.output.item}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Archived progression history */}
            <div className="border-t border-white/[0.07] pt-5">
              <div className="mb-3 flex items-center gap-2">
                <Archive className="h-4 w-4 text-[#94A3B8]" />
                <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Istoric profesii arhivate
                </h4>
              </div>
              {data.archivedProfessions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/[0.08] py-5 text-center text-xs text-[#64748B]">
                  Nu ai încă profesii arhivate. Dacă schimbi o profesie în joc, progresul ei va fi
                  păstrat aici.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {data.archivedProfessions.map((arch) => {
                    const def = data.professions.find((p) => p.id === arch.id);
                    return (
                      <div
                        key={arch.id}
                        className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-2.5 text-xs"
                      >
                        <span className="font-semibold text-[#E2E8F0]">
                          {def?.name ?? arch.id}
                        </span>
                        <span className="font-mono text-[#94A3B8]">Nivel {arch.level}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. QUESTS VIEW
// ═════════════════════════════════════════════════════════════════════════════

export function QuestsView() {
  const [data, setData] = useState<QuestsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | QuestCategory>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.quests());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-au putut încărca misiunile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) return <LoadingState label="Se încarcă misiunile..." />;
  if (error || !data) return <ErrorState message={error ?? 'Date indisponibile.'} onRetry={load} />;

  const filtered =
    filter === 'all' ? data.quests : data.quests.filter((q) => q.category === filter);

  return (
    <div className="space-y-6 animate-panel-in">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">Misiuni</h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Urmărește obiectivele principale, zilnice, săptămânale, de profesie, breaslă și sezon.
        </p>
      </div>

      {!data.integration.questsEnabled && (
        <IntegrationBanner
          status={data.integration.status}
          compact
          description="Misiunile afișate provin din catalogul oficial. Progresul live din joc se actualizează odată cu conectarea IceLegendsCore."
        />
      )}

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
            filter === 'all'
              ? 'border-[#F8FAFC] bg-[#F8FAFC] text-[#0C0E12]'
              : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          Toate ({data.quests.length})
        </button>
        {data.categories.map((cat) => {
          const count = data.quests.filter((q) => q.category === cat.id).length;
          const active = filter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'border-[#F8FAFC] bg-[#F8FAFC] text-[#0C0E12]'
                  : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Quests Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#13161D] py-14 text-center text-sm text-[#94A3B8]">
          Nu există misiuni în această categorie momentan.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((quest) => {
            const progress = quest.progress ?? 0;
            const goal = quest.goal ?? 1;
            const pct = quest.completed ? 100 : Math.min(100, Math.round((progress / goal) * 100));

            return (
              <article
                key={quest.id}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#13161D] p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#7DD3FC]">
                      <ScrollText className="h-3 w-3" />
                      {quest.categoryLabel}
                    </span>
                    <span className="font-mono text-[11px] text-[#94A3B8]">
                      Nivel recomandat: {quest.recommendedLevel}+
                    </span>
                  </div>

                  <h2 className="mt-3 font-display text-base font-bold text-[#F8FAFC]">
                    {quest.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                    {quest.description}
                  </p>

                  <div className="mt-3.5 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 px-3.5 py-2.5 text-xs text-[#E2E8F0]">
                    <span className="font-semibold text-[#94A3B8]">Obiectiv: </span>
                    {quest.objective}
                  </div>
                </div>

                <div className="mt-4 space-y-3 border-t border-white/[0.07] pt-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-[#94A3B8]">Progres</span>
                      <span className="font-mono text-[#CBD5E1]">
                        {quest.completed
                          ? 'Finalizată'
                          : data.integration.questsEnabled
                            ? `${formatNumber(progress)} / ${formatNumber(goal)}`
                            : 'Sincronizare din joc'}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#0C0E12]">
                      <div
                        className={`h-full rounded-full ${
                          quest.completed ? 'bg-emerald-400' : 'bg-[#38BDF8]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <Gift className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
                    <span className="text-[#94A3B8]">Recompense:</span>
                    <span className="font-medium text-[#F8FAFC]">{quest.rewardSummary}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. DUNGEONS VIEW
// ═════════════════════════════════════════════════════════════════════════════

function getDungeonBannerStyle(dungeonId: string): { gradient: string; badge: string } {
  if (dungeonId.includes('ember')) {
    return {
      gradient:
        'radial-gradient(circle at 85% 20%, rgba(251, 113, 133, 0.25), transparent 60%), linear-gradient(135deg, #1E1318 0%, #11131A 100%)',
      badge: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
    };
  }
  if (dungeonId.includes('obsidian')) {
    return {
      gradient:
        'radial-gradient(circle at 85% 20%, rgba(192, 132, 252, 0.22), transparent 60%), linear-gradient(135deg, #1A1424 0%, #11131A 100%)',
      badge: 'border-violet-400/35 bg-violet-500/15 text-violet-200',
    };
  }
  if (dungeonId.includes('citadel')) {
    return {
      gradient:
        'radial-gradient(circle at 85% 20%, rgba(103, 232, 249, 0.22), transparent 60%), linear-gradient(135deg, #101E28 0%, #11131A 100%)',
      badge: 'border-[#67E8F9]/35 bg-[#67E8F9]/15 text-[#A5F3FC]',
    };
  }
  return {
    gradient:
      'radial-gradient(circle at 85% 20%, rgba(56, 189, 248, 0.22), transparent 60%), linear-gradient(135deg, #111A24 0%, #11131A 100%)',
    badge: 'border-[#38BDF8]/35 bg-[#38BDF8]/15 text-[#7DD3FC]',
  };
}

function getDifficultyLabel(difficulty: RpgDungeon['difficulty']): string {
  if (difficulty === 'mitic') return 'Mitic';
  if (difficulty === 'eroic') return 'Eroic';
  return 'Normal';
}

export function DungeonsView({ user, onNotify }: AdventureViewProps) {
  const [data, setData] = useState<DungeonsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enteringId, setEnteringId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.dungeons());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-au putut încărca temnițele.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleEnterDungeon(dungeon: RpgDungeon) {
    if (!data?.integration.dungeonsEnabled || enteringId) return;
    setEnteringId(dungeon.id);
    try {
      const res = await api.enterDungeon(dungeon.id);
      onNotify?.(res.message);
    } catch (err) {
      onNotify?.(
        err instanceof ApiError ? err.message : 'Nu s-a putut trimite cererea de intrare.',
        'error',
      );
    } finally {
      setEnteringId(null);
    }
  }

  if (loading && !data) return <LoadingState label="Se încarcă temnițele..." />;
  if (error || !data) return <ErrorState message={error ?? 'Date indisponibile.'} onRetry={load} />;

  const dungeonsEnabled = data.integration.dungeonsEnabled;
  const userLevel = user?.level ?? 1;

  return (
    <div className="space-y-6 animate-panel-in">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">Temnițe & Expediții</h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Înfruntă boși nordici în grup sau solo pentru pradă rară, XP și Galbeni.
        </p>
      </div>

      {!dungeonsEnabled && (
        <IntegrationBanner
          status={data.integration.status}
          compact
          description="Poți inspecta mecanicile și prada disponibilă în fiecare temniță. Intrarea în expediții și istoricul personal de timp se sincronizează cu IceLegendsCore."
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {data.dungeons.map((dungeon) => {
          const style = getDungeonBannerStyle(dungeon.id);
          const meetsLevel = userLevel >= dungeon.recommendedLevel;
          const lootItems: ItemDefinition[] = (dungeon.lootPool ?? []).map((entry, idx) => ({
            id: `${dungeon.id}-loot-${idx}`,
            customItemId: entry.mcItem,
            name: entry.name,
            rarity: entry.rarity,
            category: 'Pradă temniță',
          }));

          return (
            <article
              key={dungeon.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13161D]"
            >
              {/* Artwork / Banner Header */}
              <div
                className="relative border-b border-white/[0.07] p-5"
                style={{ background: style.gradient }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.badge}`}
                  >
                    <Skull className="h-3 w-3" />
                    Dificultate: {getDifficultyLabel(dungeon.difficulty)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#0C0E12]/70 px-2.5 py-0.5 font-mono text-[11px] text-[#E2E8F0]">
                    <Users className="h-3 w-3 text-[#38BDF8]" />
                    {dungeon.partySize}
                  </span>
                </div>

                <h2 className="mt-3 font-display text-xl font-bold text-[#F8FAFC]">
                  {dungeon.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#CBD5E1]">
                  Boss final: <strong className="text-[#F8FAFC]">{dungeon.bossName}</strong>
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
                      meetsLevel
                        ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
                        : 'border-amber-400/25 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    Nivel recomandat: {dungeon.recommendedLevel}+
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0C0E12]/70 px-2.5 py-1 font-mono text-[11px] text-[#FBBF24]">
                    <Coins className="h-3 w-3" />
                    {formatGalbeni(dungeon.rewardGalbeni)}
                  </span>
                  <span className="rounded-lg border border-white/[0.08] bg-[#0C0E12]/70 px-2.5 py-1 font-mono text-[11px] text-[#7DD3FC]">
                    +{formatNumber(dungeon.rewardXp)} XP
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between space-y-5 p-5">
                <div className="space-y-4">
                  {/* Mechanics */}
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                      Mecanici & Cerințe de intrare
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs text-[#CBD5E1]">
                      {dungeon.mechanics.map((m, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Flame className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Available Rewards (ItemCard) */}
                  {lootItems.length > 0 && (
                    <div>
                      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Recompense posibile
                      </h3>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {lootItems.map((item) => (
                          <ItemCard key={item.id} item={item} variant="compact" />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Personal Best & Completion History */}
                  <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/[0.07] bg-[#0C0E12]/70 p-3 text-xs">
                    <div>
                      <span className="flex items-center gap-1 text-[11px] text-[#94A3B8]">
                        <Timer className="h-3 w-3" />
                        Cel mai bun timp
                      </span>
                      <p className="mt-0.5 font-mono font-semibold text-[#F8FAFC]">—</p>
                    </div>
                    <div>
                      <span className="flex items-center gap-1 text-[11px] text-[#94A3B8]">
                        <History className="h-3 w-3" />
                        Finalizări
                      </span>
                      <p className="mt-0.5 font-mono font-semibold text-[#F8FAFC]">0</p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!dungeonsEnabled || enteringId !== null}
                  onClick={() => void handleEnterDungeon(dungeon)}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
                    dungeonsEnabled
                      ? 'bg-[#38BDF8] text-[#071018] hover:bg-[#7DD3FC]'
                      : 'cursor-not-allowed border border-white/[0.08] bg-white/[0.04] text-[#64748B]'
                  }`}
                >
                  {enteringId === dungeon.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Swords className="h-3.5 w-3.5" />
                  )}
                  {dungeonsEnabled
                    ? 'Solicită intrare în temniță'
                    : 'Intrare indisponibilă (server offline)'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. BESTIARY VIEW
// ═════════════════════════════════════════════════════════════════════════════

export function BestiaryView() {
  const [data, setData] = useState<BestiaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.bestiary());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-a putut încărca bestiarul.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) return <LoadingState label="Se încarcă bestiarul boșilor..." />;
  if (error || !data) return <ErrorState message={error ?? 'Date indisponibile.'} onRetry={load} />;

  return (
    <div className="space-y-6 animate-panel-in">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">Bestiar & Boși</h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Descoperă slăbiciunile, fazele de luptă și prada fiecărui boss major de pe IceLegends SMP.
        </p>
      </div>

      {data.integration.status !== 'connected' && (
        <IntegrationBanner
          status={data.integration.status}
          compact
          description="Înregistrările de eliminări și prima victorie se sincronizează automat când serverul Minecraft transmite evenimentele de luptă."
        />
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {data.bosses.map((boss) => {
          const rarity = getRarityMeta(boss.rarity);
          const discovered = boss.discovered ?? (boss.killCount ?? 0) > 0;

          return (
            <article
              key={boss.id}
              className={`rounded-2xl border bg-[#13161D] p-5 ${rarity.borderClass}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${rarity.badgeClass}`}
                    >
                      {rarity.label}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                        discovered
                          ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
                          : 'border-white/[0.1] bg-white/[0.04] text-[#94A3B8]'
                      }`}
                    >
                      {discovered ? 'Descoperit' : 'Nedescoperit în joc'}
                    </span>
                  </div>
                  <h2 className="mt-2 font-display text-lg font-bold text-[#F8FAFC]">
                    {boss.name}
                  </h2>
                  <p className="text-xs text-[#7DD3FC]">
                    {boss.title} · {boss.location}
                  </p>
                </div>

                <div className="text-right font-mono text-xs">
                  <p className="text-[#F8FAFC]">Niv. {boss.recommendedLevel}+</p>
                  <p className="text-[11px] text-[#94A3B8]">
                    HP: {boss.hp ? formatNumber(boss.hp) : '—'}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[#CBD5E1]">{boss.lore}</p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Slăbiciuni
                  </h3>
                  <ul className="mt-1.5 space-y-1 text-xs text-[#E2E8F0]">
                    {boss.weaknesses.map((w, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Faze & Abilități
                  </h3>
                  <ul className="mt-1.5 space-y-1 text-xs text-[#E2E8F0]">
                    {boss.phases.map((p, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Drop Table */}
              <div className="mt-4">
                <h3 className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Tabel de pradă (Drops)
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {boss.drops.map((drop) => {
                    const dRarity = getRarityMeta(drop.rarity);
                    return (
                      <span
                        key={drop.name}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${dRarity.badgeClass}`}
                      >
                        <Sparkles className="h-3 w-3" />
                        {drop.name}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Kill Count & First Completion */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-xs text-[#94A3B8]">
                <span>
                  Eliminări:{' '}
                  <strong className="font-mono text-[#F8FAFC]">
                    {formatNumber(boss.killCount ?? 0)}
                  </strong>
                </span>
                <span>
                  Prima victorie:{' '}
                  <strong className="font-mono text-[#CBD5E1]">
                    {boss.firstKillAt ? formatDateTimeRo(boss.firstKillAt) : '—'}
                  </strong>
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. ACHIEVEMENTS VIEW
// ═════════════════════════════════════════════════════════════════════════════

export function AchievementsView() {
  const [data, setData] = useState<AchievementsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('Toate');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.achievements());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Nu s-au putut încărca realizările.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(() => {
    if (!data) return ['Toate'];
    const unique = Array.from(new Set(data.achievements.map((a) => a.category)));
    return ['Toate', ...unique];
  }, [data]);

  if (loading && !data) return <LoadingState label="Se încarcă realizările..." />;
  if (error || !data) return <ErrorState message={error ?? 'Date indisponibile.'} onRetry={load} />;

  const unlockedCount = data.achievements.filter((a) => a.unlocked).length;
  const earnedPoints = data.achievements
    .filter((a) => a.unlocked)
    .reduce((sum, a) => sum + a.points, 0);
  const totalPoints = data.achievements.reduce((sum, a) => sum + a.points, 0);

  const visible =
    category === 'Toate'
      ? data.achievements
      : data.achievements.filter((a) => a.category === category);

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">Realizări</h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Realizări generale și de sezon pentru progresul tău pe IceLegends SMP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 font-medium text-emerald-200">
            <Trophy className="h-3.5 w-3.5" />
            Deblocate: <strong className="font-mono">{unlockedCount}/{data.achievements.length}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1 font-medium text-[#7DD3FC]">
            Puncte: <strong className="font-mono">{earnedPoints}/{totalPoints}</strong>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
              category === cat
                ? 'border-[#F8FAFC] bg-[#F8FAFC] text-[#0C0E12]'
                : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {visible.map((ach) => {
          const rarity = getRarityMeta(ach.rarity);
          const pct = ach.unlocked
            ? 100
            : ach.goal && ach.progress !== undefined
              ? Math.min(100, Math.round((ach.progress / ach.goal) * 100))
              : 0;

          return (
            <article
              key={ach.id}
              className={`flex flex-col justify-between rounded-2xl border bg-[#13161D] p-5 ${
                ach.unlocked ? 'border-emerald-400/35' : 'border-white/[0.08]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        ach.unlocked
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/[0.08] bg-[#0C0E12] text-[#64748B]'
                      }`}
                    >
                      {ach.unlocked ? <Award className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                    </div>
                    <div>
                      <h2 className="font-display text-sm font-bold text-[#F8FAFC]">{ach.title}</h2>
                      <p className="text-[11px] text-[#94A3B8]">{ach.category}</p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${rarity.badgeClass}`}
                    >
                      {rarity.label}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#FBBF24]">
                      +{ach.points} pct
                    </span>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#CBD5E1]">{ach.description}</p>
              </div>

              <div className="mt-4 space-y-1.5 border-t border-white/[0.07] pt-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className={ach.unlocked ? 'font-semibold text-emerald-300' : 'text-[#94A3B8]'}>
                    {ach.unlocked ? 'Realizare deblocată' : 'În progres'}
                  </span>
                  <span className="font-mono text-[#94A3B8]">{pct}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#0C0E12]">
                  <div
                    className={`h-full rounded-full ${ach.unlocked ? 'bg-emerald-400' : 'bg-[#38BDF8]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 6. REWARDS & COSMETICS VIEW (ZERO P2W, NO PAYMENT UI)
// ═════════════════════════════════════════════════════════════════════════════

export function RewardsCosmeticsView({ user, onUserUpdate, onNotify }: AdventureViewProps) {
  const [cosmeticsData, setCosmeticsData] = useState<CosmeticsResponse | null>(null);
  const [season, setSeason] = useState<SeasonInfo | null>(null);
  const [collections, setCollections] = useState<RpgCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slotFilter, setSlotFilter] = useState<string>('all');
  const [claimingDaily, setClaimingDaily] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, sRes, rRes] = await Promise.all([
        api.cosmetics(),
        api.season(),
        api.rpg(),
      ]);
      setCosmeticsData(cRes);
      setSeason(sRes.season);
      setCollections(rRes.collections ?? []);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Nu s-au putut încărca recompensele și cosmeticele.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleClaimDaily() {
    if (claimingDaily || user?.dailyClaimed) return;
    setClaimingDaily(true);
    try {
      const res = await api.claimDaily();
      if (res.user) onUserUpdate?.(res.user);
      onNotify?.(
        res.message ?? 'Cererea pentru recompensa zilnică a fost trimisă către IceLegendsCore.',
      );
    } catch (err) {
      onNotify?.(
        err instanceof ApiError ? err.message : 'Nu s-a putut revendica recompensa zilnică.',
        'error',
      );
    } finally {
      setClaimingDaily(false);
    }
  }

  if (loading && !cosmeticsData) {
    return <LoadingState label="Se încarcă recompensele și cosmeticele..." />;
  }
  if (error || !cosmeticsData) {
    return <ErrorState message={error ?? 'Date indisponibile.'} onRetry={load} />;
  }

  const integrationConnected = cosmeticsData.integrationStatus === 'connected';
  const slots = Array.from(
    new Map(cosmeticsData.cosmetics.map((c) => [c.slot, c.slotLabel])).entries(),
  );
  const filteredCosmetics =
    slotFilter === 'all'
      ? cosmeticsData.cosmetics
      : cosmeticsData.cosmetics.filter((c) => c.slot === slotFilter);

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
            Recompense & Cosmetice
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Recompense zilnice, progres de sezon, colecții și cosmetice decorative — obținute
            exclusiv prin joc.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-200">
          <Shield className="h-3.5 w-3.5" />
          100% Decorativ · Zero Pay-to-Win
        </span>
      </div>

      {!integrationConnected && (
        <IntegrationBanner
          status={cosmeticsData.integrationStatus}
          compact
          description="Toate cosmeticele, animalele decorative și titlurile sunt exclusiv vizuale și nu oferă avantaje în luptă. Echiparea și revendicarea zilnică necesită conexiunea IceLegendsCore."
        />
      )}

      {/* Daily & Season Rewards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#7DD3FC]">
              <Gift className="h-4 w-4 text-[#38BDF8]" />
              Recompensă zilnică
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-[#F8FAFC]">
              Bonus zilnic de conectare
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              Revendică recompensa zilnică în Galbeni și bonusuri de progres. Livrarea se face
              direct pe server prin IceLegendsCore.
            </p>
          </div>

          <button
            type="button"
            disabled={!integrationConnected || Boolean(user?.dailyClaimed) || claimingDaily}
            onClick={() => void handleClaimDaily()}
            className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
              integrationConnected && !user?.dailyClaimed
                ? 'bg-[#38BDF8] text-[#071018] hover:bg-[#7DD3FC]'
                : 'cursor-not-allowed border border-white/[0.08] bg-white/[0.04] text-[#64748B]'
            }`}
          >
            {claimingDaily ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : user?.dailyClaimed ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Gift className="h-3.5 w-3.5" />
            )}
            {user?.dailyClaimed
              ? 'Recompensă zilnică revendicată'
              : integrationConnected
                ? 'Revendică recompensa zilnică'
                : 'Disponibil când serverul este conectat'}
          </button>
        </section>

        <section className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#13161D] p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Crown className="h-4 w-4" />
              Recompense de sezon
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-[#F8FAFC]">
              {season && typeof season.name === 'string' ? season.name : 'Sezonul activ'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              {season
                ? `Progres sezon: ${typeof season.progressPct === 'number' ? `${season.progressPct}%` : 'Activ'} · Final: ${formatDateRo(season.endsAt)}`
                : 'Datele sezonului și pragurile de recompense vor apărea automat după sincronizarea IceLegendsCore.'}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 text-[11px]">
            <span className="rounded-lg border border-white/[0.08] bg-[#0C0E12] px-2.5 py-1 text-[#CBD5E1]">
              Titluri exclusive de sezon
            </span>
            <span className="rounded-lg border border-white/[0.08] bg-[#0C0E12] px-2.5 py-1 text-[#CBD5E1]">
              Rame de profil & Particule
            </span>
          </div>
        </section>
      </div>

      {/* Cosmetics & Decorative Pets Catalog */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">
              Cosmetice, Titluri & Animale decorative
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Titluri, efecte vizuale, mantii, rame de profil, emote-uri și însoțitori decorativi.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSlotFilter('all')}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                slotFilter === 'all'
                  ? 'border-[#F8FAFC] bg-[#F8FAFC] text-[#0C0E12]'
                  : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Toate
            </button>
            {slots.map(([slotKey, slotLabel]) => (
              <button
                key={slotKey}
                type="button"
                onClick={() => setSlotFilter(slotKey)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  slotFilter === slotKey
                    ? 'border-[#F8FAFC] bg-[#F8FAFC] text-[#0C0E12]'
                    : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {slotLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredCosmetics.map((cosmetic) => {
            const rarity = getRarityMeta(cosmetic.rarity);
            return (
              <article
                key={cosmetic.id}
                className={`flex flex-col justify-between rounded-2xl border bg-[#13161D] p-5 ${rarity.borderClass}`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${rarity.badgeClass}`}
                    >
                      {rarity.label}
                    </span>
                    <span className="rounded-md border border-white/[0.08] bg-[#0C0E12] px-2 py-0.5 text-[10px] text-[#94A3B8]">
                      {cosmetic.slotLabel}
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-sm font-bold text-[#F8FAFC]">
                    {cosmetic.name}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                    {cosmetic.description}
                  </p>
                </div>

                <div className="mt-4 space-y-2 border-t border-white/[0.07] pt-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#94A3B8]">Mod de obținere</span>
                    <span className="font-medium text-[#E2E8F0]">{cosmetic.obtainMethod}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#94A3B8]">Stare</span>
                    <span
                      className={`font-semibold ${
                        cosmetic.equipped
                          ? 'text-[#38BDF8]'
                          : cosmetic.unlocked
                            ? 'text-emerald-300'
                            : 'text-[#64748B]'
                      }`}
                    >
                      {cosmetic.equipped
                        ? 'Echipat'
                        : cosmetic.unlocked
                          ? 'Deblocat'
                          : 'Nedeblocat'}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Collections Progress */}
      {collections.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#38BDF8]" />
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">Colecții de progres</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {collections.map((col) => {
              const pct =
                col.goal > 0 ? Math.min(100, Math.round((col.current / col.goal) * 100)) : 100;
              return (
                <div
                  key={col.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#F8FAFC]">{col.name}</h3>
                      <p className="text-[11px] text-[#94A3B8]">{col.category}</p>
                    </div>
                    <span className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#7DD3FC]">
                      Rang {col.tier}/5
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex justify-between font-mono text-[11px] text-[#94A3B8]">
                      <span>
                        {formatNumber(col.current)} / {formatNumber(col.goal)}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#0C0E12]">
                      <div
                        className="h-full rounded-full bg-[#38BDF8]"
                        style={{ width: `${Math.max(pct > 0 ? 3 : 0, pct)}%` }}
                      />
                    </div>
                  </div>

                  <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[#CBD5E1]">
                    <Snowflake className="h-3 w-3 shrink-0 text-[#38BDF8]" />
                    <span className="truncate">{col.rewardText}</span>
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
