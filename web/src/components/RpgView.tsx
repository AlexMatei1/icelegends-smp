import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Compass,
  Crosshair,
  Crown,
  Droplets,
  Flame,
  FlaskConical,
  Heart,
  Layers,
  Loader2,
  Package,
  Pickaxe,
  RefreshCw,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Sword,
  Swords,
  Timer,
  Trees,
  Wheat,
  Wind,
  X,
} from 'lucide-react';
import {
  api,
  ApiError,
  formatNumber,
  type RpgAbility,
  type RpgClassDef,
  type RpgClassId,
  type RpgCollection,
  type RpgDungeon,
  type RpgProfile,
  type RpgStats,
  type User,
} from '../api';
import { PlayerBust } from './PlayerAvatar';

type RpgSubTab = 'classes' | 'collections' | 'dungeons';

interface RpgViewProps {
  user: User;
  onUserUpdate: (user: User) => void;
  onOpenVault: () => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

interface RaidResult {
  dungeonName: string;
  bossName: string;
  rewardCoins: number;
  rewardXp: number;
  lootItem: string;
}

const MAX_COLLECTION_TIER = 5;

const SUB_TABS: { id: RpgSubTab; label: string; icon: typeof Swords }[] = [
  { id: 'classes', label: 'Clase & Abilități', icon: Swords },
  { id: 'collections', label: 'Colecții', icon: Layers },
  { id: 'dungeons', label: 'Dungeons & Bosses', icon: Skull },
];

function ClassIcon({ classId, className = 'h-4 w-4' }: { classId: RpgClassId; className?: string }) {
  switch (classId) {
    case 'warden':
      return <Shield className={className} />;
    case 'berserker':
      return <Flame className={className} />;
    case 'mage':
      return <Snowflake className={className} />;
    case 'ranger':
      return <Crosshair className={className} />;
    case 'alchemist':
      return <FlaskConical className={className} />;
  }
}

function CollectionIcon({ collection }: { collection: RpgCollection }) {
  const key = `${collection.id} ${collection.category} ${collection.name}`.toLowerCase();
  if (key.includes('mining') || key.includes('minerit') || key.includes('ore')) {
    return <Pickaxe className="h-4 w-4 text-[#38BDF8]" />;
  }
  if (key.includes('combat') || key.includes('slayer') || key.includes('boss') || key.includes('dungeon')) {
    return <Swords className="h-4 w-4 text-[#F87171]" />;
  }
  if (key.includes('farm') || key.includes('agricul') || key.includes('crop')) {
    return <Wheat className="h-4 w-4 text-[#FBBF24]" />;
  }
  if (key.includes('alchem') || key.includes('elixir') || key.includes('brew')) {
    return <FlaskConical className="h-4 w-4 text-[#A78BFA]" />;
  }
  if (key.includes('econom') || key.includes('market') || key.includes('negust')) {
    return <Coins className="h-4 w-4 text-[#FBBF24]" />;
  }
  if (key.includes('forag') || key.includes('forest') || key.includes('wood')) {
    return <Trees className="h-4 w-4 text-[#34D399]" />;
  }
  if (key.includes('explor') || key.includes('peak') || key.includes('vârf')) {
    return <Compass className="h-4 w-4 text-[#34D399]" />;
  }
  return <Snowflake className="h-4 w-4 text-[#7DD3FC]" />;
}

interface StatRowConfig {
  key: keyof RpgStats;
  label: string;
  cap: number;
  suffix?: string;
  barColor: string;
  iconColor: string;
  icon: typeof Heart;
}

const STAT_CONFIGS: StatRowConfig[] = [
  {
    key: 'hp',
    label: 'HP',
    cap: 360,
    barColor: '#F87171',
    iconColor: 'text-red-300/90',
    icon: Heart,
  },
  {
    key: 'defense',
    label: 'Defense',
    cap: 180,
    barColor: '#38BDF8',
    iconColor: 'text-[#7DD3FC]',
    icon: Shield,
  },
  {
    key: 'strength',
    label: 'Strength',
    cap: 180,
    barColor: '#FBBF24',
    iconColor: 'text-amber-300/90',
    icon: Sword,
  },
  {
    key: 'critChance',
    label: 'Crit %',
    cap: 100,
    suffix: '%',
    barColor: '#A78BFA',
    iconColor: 'text-violet-300/90',
    icon: Crosshair,
  },
  {
    key: 'mana',
    label: 'Mana',
    cap: 360,
    barColor: '#60A5FA',
    iconColor: 'text-blue-300/90',
    icon: Droplets,
  },
  {
    key: 'speed',
    label: 'Speed',
    cap: 200,
    barColor: '#34D399',
    iconColor: 'text-emerald-300/90',
    icon: Wind,
  },
];

function getDungeonDifficultyMeta(recommendedLevel: number, userLevel: number): {
  label: string;
  dotColor: string;
  textColor: string;
  meetsLevel: boolean;
} {
  const meetsLevel = userLevel >= recommendedLevel;
  if (recommendedLevel >= 15) {
    return { label: 'Legendary', dotColor: '#FBBF24', textColor: 'text-amber-300/90', meetsLevel };
  }
  if (recommendedLevel >= 10) {
    return { label: 'Epic', dotColor: '#A78BFA', textColor: 'text-violet-300/90', meetsLevel };
  }
  if (recommendedLevel >= 5) {
    return { label: 'Rare', dotColor: '#38BDF8', textColor: 'text-[#7DD3FC]', meetsLevel };
  }
  return { label: 'Normal', dotColor: '#94A3B8', textColor: 'text-[#94A3B8]', meetsLevel };
}

export function RpgView({ user, onUserUpdate, onOpenVault, onNotify }: RpgViewProps) {
  const [subTab, setSubTab] = useState<RpgSubTab>('classes');
  const [profile, setProfile] = useState<RpgProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inspectedClassId, setInspectedClassId] = useState<RpgClassId | null>(null);
  const [selectingClassId, setSelectingClassId] = useState<RpgClassId | null>(null);
  const [upgradingAbilityId, setUpgradingAbilityId] = useState<string | null>(null);
  const [enteringDungeonId, setEnteringDungeonId] = useState<string | null>(null);
  const [lastRaid, setLastRaid] = useState<RaidResult | null>(null);

  const loadProfile = useCallback(async (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await api.getRpgProfile();
      setProfile(data);
      setInspectedClassId((prev) => prev ?? data.rpgClass);
    } catch (err) {
      if (showSpinner) {
        setError(err instanceof ApiError ? err.message : 'Nu s-a putut încărca profilul RPG.');
      }
    } finally {
      if (showSpinner) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadProfile(true);
  }, [loadProfile]);

  const equippedClass: RpgClassDef | undefined = useMemo(() => {
    if (!profile) return undefined;
    return profile.classes.find((cls) => cls.id === profile.rpgClass) ?? profile.classes[0];
  }, [profile]);

  const inspectedClass: RpgClassDef | undefined = useMemo(() => {
    if (!profile) return undefined;
    return (
      profile.classes.find((cls) => cls.id === inspectedClassId) ??
      equippedClass ??
      profile.classes[0]
    );
  }, [profile, inspectedClassId, equippedClass]);

  const collectionSummary = useMemo(() => {
    const list = profile?.collections ?? [];
    const totalTiers = list.reduce((sum, item) => sum + item.tier, 0);
    const maxTiers = list.length * MAX_COLLECTION_TIER;
    const completed = list.filter((item) => item.tier >= MAX_COLLECTION_TIER).length;
    return { totalTiers, maxTiers, completed, count: list.length };
  }, [profile]);

  async function handleSelectClass(classDef: RpgClassDef) {
    if (!profile || selectingClassId !== null || classDef.id === profile.rpgClass) return;
    setSelectingClassId(classDef.id);
    try {
      const response = await api.selectRpgClass(classDef.id);
      onUserUpdate(response.user);
      setInspectedClassId(response.rpgClass);
      const refreshed = await api.getRpgProfile();
      setProfile(refreshed);
      onNotify(`Ai activat clasa ${classDef.name}.`);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut schimba clasa RPG.',
        'error',
      );
    } finally {
      setSelectingClassId(null);
    }
  }

  async function handleUpgradeAbility(ability: RpgAbility) {
    if (!profile || upgradingAbilityId !== null) return;
    if (ability.rank >= ability.maxRank) return;
    if (profile.skillPoints < 1) {
      onNotify('Nu ai puncte de abilitate (SP) disponibile.', 'error');
      return;
    }

    setUpgradingAbilityId(ability.id);
    try {
      const response = await api.upgradeAbility(ability.id);
      onUserUpdate(response.user);
      const refreshed = await api.getRpgProfile();
      setProfile(refreshed);
      onNotify(`${ability.name} a fost upgradată la Rank ${response.newRank}.`);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Upgrade-ul abilității a eșuat.',
        'error',
      );
    } finally {
      setUpgradingAbilityId(null);
    }
  }

  async function handleEnterDungeon(dungeon: RpgDungeon) {
    if (enteringDungeonId !== null) return;
    setEnteringDungeonId(dungeon.id);
    try {
      const response = await api.enterDungeon(dungeon.id);
      onUserUpdate(response.user);
      setLastRaid({
        dungeonName: dungeon.name,
        bossName: dungeon.bossName,
        rewardCoins: response.rewardCoins,
        rewardXp: response.rewardXp,
        lootItem: response.lootItem,
      });
      const refreshed = await api.getRpgProfile();
      setProfile(refreshed);
      onNotify(
        `${dungeon.name}: +${formatNumber(response.rewardCoins)} coins · ${response.lootItem} trimis în Seif /claim.`,
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut iniția raid-ul.',
        'error',
      );
    } finally {
      setEnteringDungeonId(null);
    }
  }

  if (loading && !profile) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-[#94A3B8]">
        <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#38BDF8]" />
        Se încarcă profilul RPG...
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="surface-panel animate-panel-in rounded-2xl p-10 text-center">
        <Swords className="mx-auto mb-3 h-6 w-6 text-[#64748B]" />
        <p className="text-sm text-red-300">{error ?? 'Profilul RPG nu este disponibil momentan.'}</p>
        <button
          type="button"
          onClick={() => void loadProfile(true)}
          className="mt-5 inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-4 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-white/[0.2]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reîncearcă
        </button>
      </div>
    );
  }

  const skillPoints = profile.skillPoints;
  const activeStats = profile.stats;
  const isInspectingEquipped = inspectedClass?.id === profile.rpgClass;

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div
          role="tablist"
          aria-label="Secțiuni RPG"
          className="inline-flex w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#13161D] p-1 sm:w-auto"
        >
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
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

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#13161D] px-3 py-1.5 text-xs text-[#CBD5E1]">
            <span className="text-[#64748B]">Nivel</span>
            <span className="font-mono font-semibold tabular-nums text-[#F8FAFC]">{user.level}</span>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
              skillPoints > 0
                ? 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#7DD3FC]'
                : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="font-mono font-semibold tabular-nums">{skillPoints}</span>
            <span>SP</span>
          </div>
        </div>
      </div>

      {subTab === 'classes' && (
        <div className="space-y-6">
          <section className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0F131A]">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(540px circle at 16% 50%, rgba(56, 189, 248, 0.085), transparent 62%), linear-gradient(135deg, rgba(19, 22, 29, 0.96) 0%, rgba(12, 15, 21, 0.98) 100%)',
              }}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.12] to-transparent" />

            <div className="relative z-10 grid grid-cols-1 gap-8 p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
              <div className="flex flex-col items-center text-center lg:col-span-4 lg:border-r lg:border-white/[0.06] lg:pr-8">
                <div className="relative mb-4 flex items-end justify-center">
                  <div className="pointer-events-none absolute -bottom-1 h-5 w-24 rounded-full bg-[#38BDF8]/12 blur-xl" />
                  <PlayerBust username={user.username} className="h-[192px]" />
                </div>

                <h2 className="font-display text-xl font-bold tracking-tight text-[#F8FAFC]">
                  {user.username}
                </h2>

                {equippedClass && (
                  <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-3.5 py-1 text-xs font-medium text-[#7DD3FC]">
                    <ClassIcon classId={equippedClass.id} className="h-3.5 w-3.5" />
                    <span>{equippedClass.name}</span>
                  </div>
                )}

                <p className="mt-2 text-xs text-[#64748B]">
                  {equippedClass?.role ?? 'Alege o clasă RPG'}
                </p>

                <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0C0E12]/70 px-3.5 py-2 text-xs">
                  <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" />
                  <span className="text-[#94A3B8]">Skill Points:</span>
                  <span className="font-mono font-semibold tabular-nums text-[#F8FAFC]">
                    {skillPoints} SP
                  </span>
                </div>
              </div>

              <div className="lg:col-span-8">
                <div className="mb-4">
                  <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                    Statistici Personaj
                  </h3>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    Calculate dinamic din nivelul tău, clasa activă și rank-ul abilităților.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {STAT_CONFIGS.map((stat) => {
                    const Icon = stat.icon;
                    const value = activeStats[stat.key];
                    const effectiveCap = Math.max(stat.cap, value);
                    const pct = Math.min(100, Math.max(6, Math.round((value / effectiveCap) * 100)));

                    return (
                      <div
                        key={stat.key}
                        className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/65 p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
                            <Icon className={`h-3.5 w-3.5 ${stat.iconColor}`} />
                            {stat.label}
                          </span>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[#F8FAFC]">
                            {formatNumber(value)}
                            {stat.suffix ?? ''}
                          </span>
                        </div>
                        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#1A1E28]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, backgroundColor: stat.barColor }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                Alege Clasa RPG
              </h3>
              <span className="text-xs text-[#64748B]">
                Click pe un card pentru a vedea abilitățile
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {profile.classes.map((cls) => {
                const isEquipped = cls.id === profile.rpgClass;
                const isInspected = cls.id === inspectedClass?.id;
                const isSelecting = selectingClassId === cls.id;

                return (
                  <div
                    key={cls.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setInspectedClassId(cls.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setInspectedClassId(cls.id);
                      }
                    }}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]/50 ${
                      isEquipped
                        ? 'border-[#38BDF8]/40 bg-[#141A24]'
                        : isInspected
                          ? 'border-white/[0.2] bg-[#1A1E28]'
                          : 'border-white/[0.07] bg-[#13161D] hover:border-white/[0.14] hover:bg-[#1A1E28]'
                    }`}
                  >
                    <div>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                            isEquipped
                              ? 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#38BDF8]'
                              : 'border-white/[0.08] bg-[#0C0E12] text-[#CBD5E1]'
                          }`}
                        >
                          <ClassIcon classId={cls.id} className="h-4 w-4" />
                        </div>

                        {isEquipped && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-2 py-0.5 text-[10px] font-medium text-[#7DD3FC]">
                            <Check className="h-3 w-3" />
                            Activă
                          </span>
                        )}
                      </div>

                      <h4 className="font-display text-sm font-semibold text-[#F8FAFC]">
                        {cls.name}
                      </h4>
                      <p className="mt-0.5 text-[11px] font-medium text-[#7DD3FC]/80">{cls.role}</p>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#94A3B8]">
                        {cls.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isEquipped || selectingClassId !== null}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSelectClass(cls);
                      }}
                      className={`mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                        isEquipped
                          ? 'cursor-default border border-white/[0.08] bg-white/[0.04] text-[#64748B]'
                          : 'bg-[#F8FAFC] text-[#0C0E12] hover:bg-[#E2E8F0] disabled:opacity-60'
                      }`}
                    >
                      {isSelecting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isEquipped ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : null}
                      {isEquipped ? 'Selectată' : 'Alege Clasa'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {inspectedClass && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                    Abilități · {inspectedClass.name}
                  </h3>
                  {!isInspectingEquipped && (
                    <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-[#94A3B8]">
                      Previzualizare
                    </span>
                  )}
                </div>

                {!isInspectingEquipped && (
                  <button
                    type="button"
                    disabled={selectingClassId !== null}
                    onClick={() => void handleSelectClass(inspectedClass)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#38BDF8] px-3.5 py-1.5 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:opacity-60"
                  >
                    {selectingClassId === inspectedClass.id && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Alege Clasa
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {inspectedClass.abilities.map((ability) => {
                  const isActive = ability.type === 'active';
                  const isMaxed = ability.rank >= ability.maxRank;
                  const canUpgrade = !isMaxed && skillPoints > 0;
                  const isUpgrading = upgradingAbilityId === ability.id;

                  return (
                    <article
                      key={ability.id}
                      className="surface-panel flex flex-col justify-between rounded-2xl p-5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className="font-display text-base font-semibold text-[#F8FAFC]">
                              {ability.name}
                            </h4>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                              {ability.description}
                            </p>
                          </div>

                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${
                              isActive
                                ? 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#7DD3FC]'
                                : 'border-white/[0.12] bg-white/[0.05] text-[#CBD5E1]'
                            }`}
                          >
                            {isActive ? 'ACTIVE' : 'PASSIVE'}
                          </span>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#0C0E12] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#CBD5E1]">
                            <Droplets className="h-3 w-3 text-[#60A5FA]" />
                            {ability.manaCost > 0 ? `${ability.manaCost} Mana` : '0 Mana'}
                          </span>

                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#0C0E12] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#CBD5E1]">
                            <Timer className="h-3 w-3 text-[#94A3B8]" />
                            {ability.cooldownSec > 0 ? `${ability.cooldownSec}s CD` : 'Permanentă'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-medium tabular-nums text-[#CBD5E1]">
                            Rank {ability.rank}/{ability.maxRank}
                          </span>
                          <div
                            className="flex items-center gap-1"
                            aria-label={`Rank ${ability.rank} din ${ability.maxRank}`}
                          >
                            {Array.from({ length: ability.maxRank }, (_, index) => (
                              <span
                                key={index}
                                className={`h-1.5 w-4 rounded-full transition-colors ${
                                  index < ability.rank ? 'bg-[#38BDF8]' : 'bg-white/[0.1]'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!canUpgrade || upgradingAbilityId !== null}
                          onClick={() => void handleUpgradeAbility(ability)}
                          title={
                            !isMaxed && skillPoints < 1
                              ? 'Nu ai puncte de abilitate (SP) disponibile'
                              : undefined
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                            canUpgrade
                              ? 'bg-[#38BDF8] text-[#071018] hover:bg-[#7DD3FC] disabled:opacity-60'
                              : 'cursor-not-allowed border border-white/[0.07] bg-white/[0.04] text-[#64748B]'
                          }`}
                        >
                          {isUpgrading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {isMaxed ? 'Rank Maxim' : 'Upgrade (1 SP)'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {subTab === 'collections' && (
        <div className="space-y-6">
          <section className="surface-panel grid grid-cols-1 divide-y divide-white/[0.06] rounded-2xl sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-6 py-5">
              <p className="text-xs font-medium text-[#94A3B8]">Ramuri active</p>
              <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#F8FAFC]">
                {collectionSummary.count}
              </p>
            </div>
            <div className="px-6 py-5">
              <p className="text-xs font-medium text-[#94A3B8]">Tier-uri deblocate</p>
              <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#F8FAFC]">
                {collectionSummary.totalTiers}
                <span className="ml-1.5 font-mono text-xs font-normal text-[#64748B]">
                  / {collectionSummary.maxTiers}
                </span>
              </p>
            </div>
            <div className="px-6 py-5">
              <p className="text-xs font-medium text-[#94A3B8]">Colecții maxime</p>
              <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#F8FAFC]">
                {collectionSummary.completed}
              </p>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {profile.collections.map((collection) => {
              const pct =
                collection.goal > 0
                  ? Math.min(100, Math.round((collection.current / collection.goal) * 100))
                  : 100;
              const isMaxed = collection.tier >= MAX_COLLECTION_TIER;

              return (
                <article key={collection.id} className="surface-panel rounded-2xl p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0C0E12]">
                        <CollectionIcon collection={collection} />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                          {collection.name}
                        </h3>
                        <p className="text-xs text-[#64748B]">{collection.category}</p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                        isMaxed
                          ? 'border-emerald-400/30 bg-emerald-400/12 text-emerald-300'
                          : 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#7DD3FC]'
                      }`}
                    >
                      Tier {collection.tier}/{MAX_COLLECTION_TIER}
                    </span>
                  </div>

                  <div className="mt-5">
                    <div className="mb-2 flex items-baseline justify-between text-xs">
                      <span className="font-mono tabular-nums text-[#CBD5E1]">
                        {formatNumber(collection.current)} / {formatNumber(collection.goal)}
                      </span>
                      <span className="font-mono tabular-nums text-[#94A3B8]">{pct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#0C0E12]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isMaxed ? 'bg-[#22C55E]' : 'bg-[#38BDF8]'
                        }`}
                        style={{ width: `${Math.max(pct > 0 ? 3 : 0, pct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3.5 text-xs">
                    <Award className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                    <span className="text-[#94A3B8]">Recompensă:</span>
                    <span className="truncate font-medium text-[#E2E8F0]">
                      {collection.rewardText}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'dungeons' && (
        <div className="space-y-6">
          <div
            className={`flex flex-col justify-between gap-4 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:px-6 ${
              user.vaultCount > 0
                ? 'border-[#38BDF8]/25 bg-[#38BDF8]/[0.07]'
                : 'border-white/[0.07] bg-[#13161D]'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  user.vaultCount > 0
                    ? 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#38BDF8]'
                    : 'border-white/[0.08] bg-[#1A1E28] text-[#94A3B8]'
                }`}
              >
                <Package className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-sm font-semibold text-[#F8FAFC]">
                  Loot direct în Seif <span className="font-mono text-xs text-[#7DD3FC]">/claim</span>
                </p>
                <p className="text-xs text-[#94A3B8]">
                  Drop-urile câștigate la boss-uri intră instant în seiful tău pentru livrare în joc.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenVault}
              className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                user.vaultCount > 0
                  ? 'bg-[#F8FAFC] text-[#0C0E12] hover:bg-[#E2E8F0]'
                  : 'border border-white/[0.1] bg-[#1A1E28] text-[#F8FAFC] hover:border-white/[0.18]'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Deschide Seiful{user.vaultCount > 0 ? ` (${user.vaultCount})` : ''}
            </button>
          </div>

          {lastRaid && (
            <section className="surface-panel animate-panel-in flex flex-col justify-between gap-4 rounded-2xl border-[#38BDF8]/25 bg-[#121923] p-5 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/15 text-[#7DD3FC]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-display text-sm font-semibold text-[#F8FAFC]">
                    Raid inițiat · {lastRaid.dungeonName}
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    {lastRaid.bossName}: +{formatNumber(lastRaid.rewardCoins)} coins · +
                    {formatNumber(lastRaid.rewardXp)} XP ·{' '}
                    <span className="font-medium text-[#E2E8F0]">{lastRaid.lootItem}</span> adăugat
                    în Seif /claim
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenVault}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#38BDF8] px-3.5 py-2 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC]"
                >
                  <Package className="h-3.5 w-3.5" />
                  Vezi în Seif
                </button>
                <button
                  type="button"
                  onClick={() => setLastRaid(null)}
                  className="rounded-lg p-1.5 text-[#94A3B8] transition-colors hover:bg-[#1A1E28] hover:text-[#F8FAFC]"
                  aria-label="Ascunde rezultatul raid-ului"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {profile.dungeons.map((dungeon, index) => {
              const meta = getDungeonDifficultyMeta(dungeon.recommendedLevel, user.level);
              const isEntering = enteringDungeonId === dungeon.id;

              return (
                <article
                  key={dungeon.id}
                  className="surface-interactive flex flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md border border-white/[0.1] bg-[#0C0E12] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#CBD5E1]">
                          Tier {index + 1}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${meta.textColor}`}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: meta.dotColor }}
                          />
                          {meta.label}
                        </span>
                      </div>

                      {dungeon.activeRun && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/30 bg-[#22C55E]/10 px-2.5 py-0.5 text-[10px] font-medium text-emerald-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                          Raid activ
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                      {dungeon.name}
                    </h3>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#94A3B8]">
                      <Crown className="h-3.5 w-3.5 text-[#FBBF24]/80" />
                      <span>Boss:</span>
                      <span className="font-medium text-[#E2E8F0]">{dungeon.bossName}</span>
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] tabular-nums ${
                          meta.meetsLevel
                            ? 'border-white/[0.08] bg-[#0C0E12] text-[#CBD5E1]'
                            : 'border-amber-400/25 bg-amber-400/10 text-amber-200'
                        }`}
                      >
                        Lv. rec. {dungeon.recommendedLevel}+
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0C0E12] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#CBD5E1]">
                        <Coins className="h-3 w-3 text-[#38BDF8]" />
                        +{formatNumber(dungeon.rewardCoins)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0C0E12] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#CBD5E1]">
                        +{formatNumber(dungeon.rewardXp)} XP
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                    <span className="text-[11px] text-[#64748B]">
                      {meta.meetsLevel ? 'Pregătit pentru raid' : 'Dificultate ridicată'}
                    </span>
                    <button
                      type="button"
                      disabled={enteringDungeonId !== null}
                      onClick={() => void handleEnterDungeon(dungeon)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0C0E12] transition-colors hover:bg-[#E2E8F0] disabled:opacity-60"
                    >
                      {isEntering ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Swords className="h-3.5 w-3.5" />
                      )}
                      Intră în Raid
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
