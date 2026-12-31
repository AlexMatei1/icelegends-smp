import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Droplets,
  Flame,
  FlaskConical,
  GitBranch,
  Heart,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Shield,
  Snowflake,
  Sparkles,
  Sword,
  Swords,
  Timer,
  Unlink,
  User as UserIcon,
  Wind,
  Zap,
} from 'lucide-react';
import {
  api,
  ApiError,
  copyToClipboard,
  getRpgClassLabel,
  type MinecraftLinkStartResponse,
  type RpgAbility,
  type RpgClassDef,
  type RpgClassId,
  type RpgProfile,
  type User,
} from '../api';
import { formatDurationRo, formatNumber } from '../utils/format';
import { PlayerBust } from './PlayerAvatar';
import { IntegrationBanner } from './shared/IntegrationBanner';
import { ItemCard, type ItemDefinition, type ItemIconKey } from './shared/ItemCard';
import {
  SkillTreeCanvas,
  type SkillBranch,
  type SkillIconKey,
  type SkillNodeDefinition,
  type SkillNodeType,
} from './shared/SkillTreeCanvas';

export type RpgViewMode = 'character' | 'classes' | 'skill-tree';

export interface RpgViewProps {
  user: User;
  mode?: RpgViewMode;
  onUserUpdate: (user: User) => void;
  onOpenVault?: () => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

const SUB_TABS: { id: RpgViewMode; label: string; icon: typeof UserIcon }[] = [
  { id: 'character', label: 'Personaj', icon: UserIcon },
  { id: 'classes', label: 'Clase și abilități', icon: Swords },
  { id: 'skill-tree', label: 'Arbore de abilități', icon: GitBranch },
];

interface EquipmentSlotMeta {
  key: string;
  label: string;
  icon: ItemIconKey;
}

const EQUIPMENT_SLOTS: EquipmentSlotMeta[] = [
  { key: 'helmet', label: 'Cască', icon: 'crown' },
  { key: 'chestplate', label: 'Platoșă', icon: 'shield' },
  { key: 'leggings', label: 'Jambiere', icon: 'shield' },
  { key: 'boots', label: 'Cizme', icon: 'spark' },
  { key: 'mainHand', label: 'Mână principală', icon: 'sword' },
  { key: 'offHand', label: 'Mână secundară', icon: 'shield' },
  { key: 'accessory1', label: 'Accesoriu I', icon: 'gem' },
  { key: 'accessory2', label: 'Accesoriu II', icon: 'gem' },
];

const CLASS_GEAR_PREVIEWS: Record<RpgClassId, ItemDefinition[]> = {
  warden: [
    {
      id: 'preview-warden-shield',
      name: 'Scutul Bastionului Glaciar',
      rarity: 'epic',
      category: 'Armură',
      slot: 'Mână secundară',
      icon: 'shield',
      requiredClass: 'Gardian Glaciar',
      description: 'Scut greu forjat din gheață runică, destinat absorbției daunelor în temnițe.',
      attributes: [
        { label: 'Apărare', value: '+32' },
        { label: 'Sănătate', value: '+45 HP' },
      ],
      passiveEffects: ['Reduce daunele primite din atacuri frontale cu 12%.'],
    },
    {
      id: 'preview-warden-plate',
      name: 'Platoșă de Permafrost',
      rarity: 'rare',
      category: 'Armură',
      slot: 'Platoșă',
      icon: 'shield',
      requiredClass: 'Gardian Glaciar',
      description: 'Armură nordică grea cu gravuri criogenice.',
      attributes: [
        { label: 'Apărare', value: '+28' },
        { label: 'Rezistență Gheață', value: '+18%' },
      ],
    },
  ],
  berserker: [
    {
      id: 'preview-berserker-axe',
      name: 'Securea Jarului Vulcanic',
      rarity: 'epic',
      category: 'Armă',
      slot: 'Mână principală',
      icon: 'axe',
      requiredClass: 'Berserker de Jar',
      description: 'Armă grea încinsă ce declanșează lovituri critice explozive.',
      attributes: [
        { label: 'Atac', value: '+42' },
        { label: 'Șansă Critică', value: '+12%' },
      ],
      passiveEffects: ['Loviturile critice aplică arsuri timp de 3 secunde.'],
    },
    {
      id: 'preview-berserker-helm',
      name: 'Coif de Cenușă Runică',
      rarity: 'rare',
      category: 'Armură',
      slot: 'Cască',
      icon: 'flame',
      requiredClass: 'Berserker de Jar',
      description: 'Coif ușor pentru mobilitate și atacuri rapide.',
      attributes: [
        { label: 'Forță', value: '+18' },
        { label: 'Viteză', value: '+8' },
      ],
    },
  ],
  mage: [
    {
      id: 'preview-mage-staff',
      name: 'Toiagul Furtunii Arctice',
      rarity: 'epic',
      category: 'Armă magică',
      slot: 'Mână principală',
      icon: 'wand',
      requiredClass: 'Mag al Gheții',
      description: 'Canalizează mana în sulițe de gheață cu penetrare de armură.',
      attributes: [
        { label: 'Mană', value: '+65' },
        { label: 'Putere Magică', value: '+38' },
      ],
      passiveEffects: ['Regenerează +4 Mană pe secundă în luptă.'],
    },
    {
      id: 'preview-mage-relic',
      name: 'Cristal Arcanic Pur',
      rarity: 'rare',
      category: 'Accesoriu',
      slot: 'Mână secundară',
      icon: 'gem',
      requiredClass: 'Mag al Gheții',
      description: 'Focalizator de energie glacială pentru vrăji de zonă.',
      attributes: [
        { label: 'Mană', value: '+40' },
        { label: 'Șansă Critică', value: '+8%' },
      ],
    },
  ],
  ranger: [
    {
      id: 'preview-ranger-bow',
      name: 'Arcul Umbrelor Boreale',
      rarity: 'epic',
      category: 'Armă la distanță',
      slot: 'Mână principală',
      icon: 'sword',
      requiredClass: 'Vânător din Umbre',
      description: 'Arc din lemn de molid runic pentru lovituri precise la distanță.',
      attributes: [
        { label: 'Atac', value: '+34' },
        { label: 'Șansă Critică', value: '+16%' },
      ],
      passiveEffects: ['Săgețile lansate de la distanță mare au +15% penetrare.'],
    },
    {
      id: 'preview-ranger-boots',
      name: 'Cizmele Pasului Ușor',
      rarity: 'rare',
      category: 'Armură',
      slot: 'Cizme',
      icon: 'spark',
      requiredClass: 'Vânător din Umbre',
      description: 'Oferă agilitate superioară pe teren înghețat.',
      attributes: [
        { label: 'Viteză', value: '+18' },
        { label: 'Apărare', value: '+14' },
      ],
    },
  ],
  alchemist: [
    {
      id: 'preview-alchemist-vial',
      name: 'Catalizatorul Elixirelor Nordice',
      rarity: 'epic',
      category: 'Accesoriu',
      slot: 'Mână secundară',
      icon: 'flask',
      requiredClass: 'Alchimist Nordic',
      description: 'Amplifică puterea poțiunilor de vindecare și durata efectelor benefice.',
      attributes: [
        { label: 'Mană', value: '+45' },
        { label: 'Vindecare', value: '+22%' },
      ],
      passiveEffects: ['Poțiunile aruncate afectează și aliații pe o rază mai mare.'],
    },
    {
      id: 'preview-alchemist-robe',
      name: 'Mantia Tămăduitorului Runic',
      rarity: 'rare',
      category: 'Armură',
      slot: 'Platoșă',
      icon: 'scroll',
      requiredClass: 'Alchimist Nordic',
      description: 'Țesătură tratată alchimic pentru rezistență la efecte negative.',
      attributes: [
        { label: 'Apărare', value: '+20' },
        { label: 'Mană', value: '+30' },
      ],
    },
  ],
};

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

function getAbilityTypeBadge(type: RpgAbility['type']) {
  if (type === 'ultimate') {
    return {
      label: 'ULTIMĂ',
      className: 'border-amber-400/35 bg-amber-500/12 text-amber-200',
    };
  }
  if (type === 'active') {
    return {
      label: 'ACTIVĂ',
      className: 'border-[#38BDF8]/30 bg-[#38BDF8]/12 text-[#7DD3FC]',
    };
  }
  return {
    label: 'PASIVĂ',
    className: 'border-white/[0.12] bg-white/[0.05] text-[#CBD5E1]',
  };
}

function parseEquipmentSlot(
  equipment: Record<string, unknown> | null | undefined,
  slot: EquipmentSlotMeta,
): ItemDefinition | null {
  if (!equipment) return null;
  const raw = equipment[slot.key];
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name : null;
  if (!name) return null;

  return {
    id: typeof obj.id === 'string' ? obj.id : `${slot.key}-${name}`,
    customItemId: typeof obj.customItemId === 'string' ? obj.customItemId : undefined,
    name,
    rarity: typeof obj.rarity === 'string' ? obj.rarity : 'common',
    category: typeof obj.category === 'string' ? obj.category : 'Echipament',
    slot: slot.label,
    icon: slot.icon,
    textureUrl: typeof obj.textureUrl === 'string' ? obj.textureUrl : null,
    description: typeof obj.description === 'string' ? obj.description : undefined,
    requiredLevel: typeof obj.requiredLevel === 'number' ? obj.requiredLevel : undefined,
    attributes: Array.isArray(obj.attributes)
      ? (obj.attributes as ItemDefinition['attributes'])
      : undefined,
    enchantments: Array.isArray(obj.enchantments)
      ? (obj.enchantments as ItemDefinition['enchantments'])
      : undefined,
    durability:
      obj.durability &&
      typeof obj.durability === 'object' &&
      typeof (obj.durability as { current?: unknown }).current === 'number' &&
      typeof (obj.durability as { max?: unknown }).max === 'number'
        ? (obj.durability as { current: number; max: number })
        : null,
  };
}

function getNumericStat(source: Record<string, unknown> | null | undefined, key: string): number | null {
  if (!source) return null;
  const value = source[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function resolveSkillIcon(classId: RpgClassId, branch: string, tier: number): SkillIconKey {
  if (tier >= 4 || branch === 'ultimate') return 'crown';
  if (classId === 'warden') return 'shield';
  if (classId === 'berserker') return 'flame';
  if (classId === 'mage') return 'snowflake';
  if (classId === 'ranger') return 'zap';
  return 'heart';
}

function resolveSkillType(branch: string, tier: number, cooldownSec: number): SkillNodeType {
  if (tier === 1 || branch === 'core') return 'root';
  if (tier >= 4 || branch === 'ultimate') return 'ultimate';
  if (cooldownSec > 0) return 'active';
  return 'passive';
}

export function RpgView({
  user,
  mode = 'character',
  onUserUpdate,
  onNotify,
}: RpgViewProps) {
  const [subTab, setSubTab] = useState<RpgViewMode>(mode);
  const [profile, setProfile] = useState<RpgProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inspectedClassId, setInspectedClassId] = useState<RpgClassId | null>(null);
  const [selectingClassId, setSelectingClassId] = useState<RpgClassId | null>(null);
  const [upgradingAbilityId, setUpgradingAbilityId] = useState<string | null>(null);

  const [linkPayload, setLinkPayload] = useState<MinecraftLinkStartResponse | null>(null);
  const [linkingBusy, setLinkingBusy] = useState(false);
  const [copiedLinkCmd, setCopiedLinkCmd] = useState(false);

  useEffect(() => {
    setSubTab(mode);
  }, [mode]);

  const loadProfile = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const data = await api.getRpgProfile();
      setProfile(data);
      setInspectedClassId((prev) => prev ?? data.rpgClass ?? 'warden');
    } catch (err) {
      if (showSpinner) {
        setError(err instanceof ApiError ? err.message : 'Nu s-a putut încărca profilul RPG.');
      }
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile(true);
  }, [loadProfile]);

  const rpgEnabled = profile?.integration?.rpgEnabled ?? false;
  const integrationStatus = profile?.integration?.status ?? 'unconfigured';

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

  const skillTreeData = useMemo(() => {
    const cls = inspectedClass ?? equippedClass;
    if (!cls) return { branches: [] as SkillBranch[], nodes: [] as SkillNodeDefinition[] };

    const branches: SkillBranch[] = [
      {
        id: cls.specializations[0].id,
        name: cls.specializations[0].name,
        description: cls.specializations[0].description,
        accentHex: '#38BDF8',
        side: 'left',
      },
      {
        id: cls.specializations[1].id,
        name: cls.specializations[1].name,
        description: cls.specializations[1].description,
        accentHex: '#C084FC',
        side: 'right',
      },
    ];

    const abilityRankMap = new Map<string, number>();
    for (const ab of cls.abilities) {
      abilityRankMap.set(ab.id, ab.rank);
    }

    const nodes: SkillNodeDefinition[] = cls.skillTree.map((node) => {
      const rankFromAbilities = abilityRankMap.get(node.id);
      const currentRank =
        rankFromAbilities !== undefined
          ? rankFromAbilities
          : node.tier === 1 && cls.id === profile?.rpgClass
            ? 1
            : 0;

      return {
        id: node.id,
        name: node.name,
        description: node.description,
        branchId:
          node.branch === cls.specializations[0].id || node.branch === cls.specializations[1].id
            ? node.branch
            : undefined,
        type: resolveSkillType(node.branch, node.tier, node.cooldownSec),
        x: 110 + node.x * 165,
        y: 95 + node.y * 125,
        prerequisites: node.parentIds,
        currentRank,
        maxRank: node.maxRank,
        costPerRank: 1,
        requiredLevel: node.unlockLevel,
        cooldownSeconds: node.cooldownSec,
        manaCost: node.manaCost,
        icon: resolveSkillIcon(cls.id, node.branch, node.tier),
      };
    });

    return { branches, nodes };
  }, [inspectedClass, equippedClass, profile?.rpgClass]);

  async function handleStartMinecraftLink() {
    if (linkingBusy) return;
    setLinkingBusy(true);
    try {
      const res = await api.startMinecraftLink();
      setLinkPayload(res);
      onNotify('Codul de asociere a fost generat. Rulează comanda pe serverul Minecraft.');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut genera codul de asociere.',
        'error',
      );
    } finally {
      setLinkingBusy(false);
    }
  }

  async function handleUnlinkMinecraft() {
    if (linkingBusy) return;
    setLinkingBusy(true);
    try {
      const res = await api.unlinkMinecraft();
      if (res.user) {
        onUserUpdate(res.user);
      }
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

  async function handleCopyLinkCommand() {
    if (!linkPayload) return;
    const ok = await copyToClipboard(linkPayload.command);
    if (ok) {
      setCopiedLinkCmd(true);
      onNotify(`Comanda „${linkPayload.command}” a fost copiată.`);
      window.setTimeout(() => setCopiedLinkCmd(false), 2000);
    }
  }

  async function handleSelectClass(classDef: RpgClassDef) {
    if (!profile || selectingClassId !== null || classDef.id === profile.rpgClass) return;
    if (!rpgEnabled) {
      onNotify(
        'Schimbarea clasei necesită conexiunea activă cu pluginul IceLegendsCore.',
        'error',
      );
      return;
    }
    setSelectingClassId(classDef.id);
    try {
      const response = await api.selectClass(classDef.id);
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

  async function handleUpgradeAbility(abilityId: string, label?: string) {
    if (!profile || upgradingAbilityId !== null) return;
    if (!rpgEnabled) {
      onNotify(
        'Îmbunătățirea abilităților necesită conexiunea activă cu pluginul IceLegendsCore.',
        'error',
      );
      return;
    }
    if (profile.skillPoints < 1) {
      onNotify('Nu ai puncte de abilitate disponibile.', 'error');
      return;
    }

    setUpgradingAbilityId(abilityId);
    try {
      const response = await api.upgradeAbility(abilityId);
      onUserUpdate(response.user);
      const refreshed = await api.getRpgProfile();
      setProfile(refreshed);
      onNotify(`${label ?? abilityId} a fost îmbunătățită la rangul ${response.newRank}.`);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Îmbunătățirea abilității a eșuat.',
        'error',
      );
    } finally {
      setUpgradingAbilityId(null);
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
      <div className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-10 text-center animate-panel-in">
        <Swords className="mx-auto mb-3 h-6 w-6 text-[#64748B]" />
        <p className="text-sm text-rose-300">{error ?? 'Profilul RPG nu este disponibil momentan.'}</p>
        <button
          type="button"
          onClick={() => void loadProfile(true)}
          className="mt-5 inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#1A1E28] px-4 py-2 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-[#38BDF8]/40"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reîncearcă
        </button>
      </div>
    );
  }

  const skillPoints = profile.skillPoints;
  const stats = profile.stats;
  const rawStats = user.stats;

  const staminaVal = getNumericStat(rawStats, 'stamina');
  const critDamageVal = getNumericStat(rawStats, 'critDamage');
  const frostResVal = getNumericStat(rawStats, 'frostResistance');
  const fireResVal = getNumericStat(rawStats, 'fireResistance');
  const arcaneResVal = getNumericStat(rawStats, 'arcaneResistance');

  const coreStats = [
    {
      label: 'Sănătate (HP)',
      value: stats ? formatNumber(stats.hp) : '—',
      icon: Heart,
      color: 'text-rose-400',
    },
    {
      label: 'Mană',
      value: stats ? formatNumber(stats.mana) : '—',
      icon: Droplets,
      color: 'text-[#38BDF8]',
    },
    {
      label: 'Stamină',
      value: staminaVal !== null ? formatNumber(staminaVal) : '—',
      icon: Zap,
      color: 'text-amber-300',
    },
    {
      label: 'Atac',
      value: stats ? formatNumber(stats.strength) : '—',
      icon: Sword,
      color: 'text-orange-300',
    },
    {
      label: 'Apărare',
      value: stats ? formatNumber(stats.defense) : '—',
      icon: Shield,
      color: 'text-sky-300',
    },
    {
      label: 'Șansă Critică',
      value: stats ? `${formatNumber(stats.critChance)}%` : '—',
      icon: Crosshair,
      color: 'text-violet-300',
    },
    {
      label: 'Daune Critice',
      value: critDamageVal !== null ? `${formatNumber(critDamageVal)}%` : '—',
      icon: Flame,
      color: 'text-rose-300',
    },
    {
      label: 'Viteză',
      value: stats ? formatNumber(stats.speed) : '—',
      icon: Wind,
      color: 'text-emerald-300',
    },
  ];

  const isInspectingEquipped = inspectedClass?.id === profile.rpgClass;

  return (
    <div className="space-y-6 animate-panel-in">
      {/* Sub-navigation + summary pills */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div
          role="tablist"
          aria-label="Secțiuni RPG"
          className="inline-flex w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#13161D] p-1 sm:w-auto"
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#13161D] px-3 py-1.5 text-xs text-[#CBD5E1]">
            <span className="text-[#94A3B8]">Nivel</span>
            <span className="font-mono font-bold text-[#F8FAFC]">{user.level}</span>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
              skillPoints > 0
                ? 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#7DD3FC]'
                : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="font-mono font-bold">{skillPoints}</span>
            <span>puncte abilitate</span>
          </div>
        </div>
      </div>

      {!rpgEnabled && (
        <IntegrationBanner
          status={integrationStatus}
          compact
          description="Poți explora clasele, abilitățile și arborele de talente. Modificările live (schimbare clasă, upgrade-uri) devin active odată cu conectarea IceLegendsCore."
        />
      )}

      {/* ── CHARACTER TAB ─────────────────────────────────────────────────── */}
      {subTab === 'character' && (
        <div className="space-y-6">
          {/* Minecraft Account Link Status */}
          <div className="space-y-3">
            <IntegrationBanner
              status={user.minecraftLinked ? 'connected' : 'unlinked'}
              title={
                user.minecraftLinked
                  ? `Cont Minecraft asociat: ${user.minecraftName ?? user.minecraftUuid}`
                  : 'Cont Minecraft neasociat'
              }
              description={
                user.minecraftLinked
                  ? 'Statisticile, echipamentul și progresul RPG se sincronizează automat de pe serverul mc.ice4legends.com.'
                  : 'Generează un cod unic și rulează /link <COD> pe serverul IceLegends SMP pentru a-ți sincroniza personajul.'
              }
              lastSyncedAt={user.lastSyncAt}
              actionLabel={
                linkingBusy
                  ? 'Se procesează...'
                  : user.minecraftLinked
                    ? 'Dezasociază contul'
                    : 'Generează cod /link'
              }
              actionDisabled={linkingBusy}
              onAction={() =>
                void (user.minecraftLinked ? handleUnlinkMinecraft() : handleStartMinecraftLink())
              }
            />

            {linkPayload && !user.minecraftLinked && (
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/[0.07] p-4 sm:flex-row sm:items-center">
                <div className="space-y-1 text-xs">
                  <p className="flex items-center gap-1.5 font-display text-sm font-semibold text-[#F8FAFC]">
                    <Link2 className="h-4 w-4 text-[#38BDF8]" />
                    Cod de asociere generat
                  </p>
                  <p className="text-[#CBD5E1]">{linkPayload.instructions}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyLinkCommand()}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#38BDF8]/40 bg-[#0C0E12] px-4 py-2 font-mono text-xs font-semibold text-[#7DD3FC] transition-colors hover:bg-[#13161D]"
                >
                  {copiedLinkCmd ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {linkPayload.command}
                </button>
              </div>
            )}
          </div>

          {/* Character Bust + Full Stats */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="flex flex-col items-center justify-between rounded-2xl border border-white/[0.08] bg-[#13161D] p-6 text-center lg:col-span-4">
              <div className="w-full">
                <div className="relative mx-auto mb-4 flex h-[215px] items-end justify-center">
                  <div className="pointer-events-none absolute bottom-1 h-7 w-28 rounded-full bg-[#38BDF8]/15 blur-xl" />
                  <PlayerBust
                    username={user.minecraftName ?? user.username}
                    className="h-[205px]"
                  />
                </div>
                <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
                  {user.minecraftName ?? user.username}
                </h2>
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-3.5 py-1 text-xs font-semibold text-[#7DD3FC]">
                  {equippedClass && <ClassIcon classId={equippedClass.id} className="h-3.5 w-3.5" />}
                  <span>{getRpgClassLabel(profile.rpgClass)}</span>
                </div>
                {equippedClass && (
                  <p className="mt-2 text-xs text-[#94A3B8]">{equippedClass.role}</p>
                )}
              </div>

              <div className="mt-5 grid w-full grid-cols-2 gap-2 border-t border-white/[0.07] pt-4 text-xs">
                <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12] p-2.5">
                  <span className="text-[#94A3B8]">Breaslă</span>
                  <p className="mt-0.5 truncate font-semibold text-[#F8FAFC]">
                    {user.clanName ?? 'Fără breaslă'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12] p-2.5">
                  <span className="text-[#94A3B8]">Timp jucat</span>
                  <p className="mt-0.5 font-mono font-semibold text-[#F8FAFC]">
                    {formatNumber(user.playtimeHours)} ore
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#13161D] p-6 lg:col-span-8">
              <div>
                <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                  Statistici complete ale personajului
                </h3>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Atributele de bază sunt calculate din clasă, nivel și abilități; valorile
                  elementale și stamina se completează automat din IceLegendsCore.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {coreStats.map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-3.5"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                        <Icon className={`h-3.5 w-3.5 ${stat.color}`} />
                        <span className="truncate">{stat.label}</span>
                      </div>
                      <p className="mt-1.5 font-mono text-lg font-bold tabular-nums text-[#F8FAFC]">
                        {stat.value}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Elemental Resistances */}
              <div className="rounded-xl border border-white/[0.07] bg-[#0C0E12]/75 p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Rezistențe Elementale
                </h4>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#13161D] px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
                      <Snowflake className="h-3.5 w-3.5 text-[#67E8F9]" />
                      Gheață
                    </span>
                    <span className="font-mono font-semibold text-[#F8FAFC]">
                      {frostResVal !== null ? `${formatNumber(frostResVal)}%` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#13161D] px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
                      <Flame className="h-3.5 w-3.5 text-orange-400" />
                      Foc
                    </span>
                    <span className="font-mono font-semibold text-[#F8FAFC]">
                      {fireResVal !== null ? `${formatNumber(fireResVal)}%` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#13161D] px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
                      <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                      Arcan
                    </span>
                    <span className="font-mono font-semibold text-[#F8FAFC]">
                      {arcaneResVal !== null ? `${formatNumber(arcaneResVal)}%` : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Equipment Paperdoll */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                  Echipament activ (Paperdoll)
                </h3>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Treci cu mouse-ul sau apasă pe un obiect echipat pentru a inspecta atributele,
                  vrăjile și durabilitatea.
                </p>
              </div>
              {!user.minecraftLinked && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/10 px-3 py-1 text-[11px] text-amber-200">
                  <Unlink className="h-3 w-3" />
                  Asociază contul pentru sincronizare
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {EQUIPMENT_SLOTS.map((slot) => {
                const equippedItem = parseEquipmentSlot(profile.equipment, slot);
                if (equippedItem) {
                  return <ItemCard key={slot.key} item={equippedItem} variant="compact" />;
                }
                return (
                  <div
                    key={slot.key}
                    className="flex items-center gap-3 rounded-xl border border-dashed border-white/[0.1] bg-[#0C0E12]/60 p-2.5"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-[#13161D] text-[#475569]">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#CBD5E1]">{slot.label}</p>
                      <p className="truncate text-[11px] text-[#64748B]">Slot neechipat</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ── CLASSES & ABILITIES TAB ───────────────────────────────────────── */}
      {subTab === 'classes' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                Cele 5 Clase Nordice
              </h2>
              <span className="text-xs text-[#94A3B8]">
                Selectează o clasă pentru a-i explora specializările, abilitățile și echipamentul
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
                        ? 'border-[#38BDF8]/45 bg-[#141C27]'
                        : isInspected
                          ? 'border-white/[0.22] bg-[#1A1E28]'
                          : 'border-white/[0.08] bg-[#13161D] hover:border-white/[0.16] hover:bg-[#171B24]'
                    }`}
                  >
                    <div>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                            isEquipped
                              ? 'border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#38BDF8]'
                              : 'border-white/[0.08] bg-[#0C0E12] text-[#CBD5E1]'
                          }`}
                        >
                          <ClassIcon classId={cls.id} className="h-4 w-4" />
                        </div>
                        {isEquipped && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-2 py-0.5 text-[10px] font-semibold text-[#7DD3FC]">
                            <Check className="h-3 w-3" />
                            Activă
                          </span>
                        )}
                      </div>

                      <h3 className="font-display text-sm font-bold text-[#F8FAFC]">{cls.name}</h3>
                      <p className="mt-0.5 text-[11px] font-medium text-[#7DD3FC]">{cls.role}</p>
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#94A3B8]">
                        {cls.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isEquipped || selectingClassId !== null || !rpgEnabled}
                      title={
                        !rpgEnabled && !isEquipped
                          ? 'Necesită integrarea activă IceLegendsCore.'
                          : undefined
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSelectClass(cls);
                      }}
                      className={`mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                        isEquipped
                          ? 'cursor-default border border-white/[0.08] bg-white/[0.04] text-[#64748B]'
                          : rpgEnabled
                            ? 'bg-[#F8FAFC] text-[#0C0E12] hover:bg-[#E2E8F0] disabled:opacity-60'
                            : 'cursor-not-allowed border border-white/[0.08] bg-[#0C0E12] text-[#64748B]'
                      }`}
                    >
                      {isSelecting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isEquipped ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : null}
                      {isEquipped ? 'Clasă activă' : 'Activează clasa'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {inspectedClass && (
            <>
              {/* 2 Specialization Branches */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                      Ramuri de specializare · {inspectedClass.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#94A3B8]">
                      Fiecare clasă dispune de 2 direcții distincte în arborele de abilități.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubTab('skill-tree')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3 py-1.5 text-xs font-semibold text-[#7DD3FC] hover:bg-[#38BDF8]/18"
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    Deschide arborele
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {inspectedClass.specializations.map((spec, idx) => (
                    <div
                      key={spec.id}
                      className="rounded-xl border border-white/[0.08] bg-[#0C0E12]/75 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[#F8FAFC]">
                          {spec.name}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                            idx === 0
                              ? 'border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#7DD3FC]'
                              : 'border-violet-400/30 bg-violet-500/10 text-violet-200'
                          }`}
                        >
                          {spec.focus}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                        {spec.description}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Abilities list */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                      Abilități · {inspectedClass.name}
                    </h3>
                    {!isInspectingEquipped && (
                      <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-[#94A3B8]">
                        Previzualizare
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {inspectedClass.abilities.map((ability) => {
                    const badge = getAbilityTypeBadge(ability.type);
                    const isMaxed = ability.rank >= ability.maxRank;
                    const canUpgrade =
                      rpgEnabled && isInspectingEquipped && !isMaxed && skillPoints > 0;
                    const isUpgrading = upgradingAbilityId === ability.id;

                    return (
                      <article
                        key={ability.id}
                        className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#13161D] p-5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h4 className="font-display text-base font-bold text-[#F8FAFC]">
                                {ability.name}
                              </h4>
                              <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                                {ability.description}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#0C0E12] px-2.5 py-1 font-mono text-[#CBD5E1]">
                              <Droplets className="h-3 w-3 text-[#38BDF8]" />
                              {ability.manaCost > 0 ? `${ability.manaCost} Mană` : 'Fără mană'}
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#0C0E12] px-2.5 py-1 font-mono text-[#CBD5E1]">
                              <Timer className="h-3 w-3 text-[#94A3B8]" />
                              {ability.cooldownSec > 0
                                ? `Recărcare ${formatDurationRo(ability.cooldownSec)}`
                                : 'Permanentă'}
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#0C0E12] px-2.5 py-1 font-mono text-[#94A3B8]">
                              Deblocare: Niv. {ability.unlockLevel}
                            </span>
                          </div>
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-xs font-semibold text-[#CBD5E1]">
                              Rang {ability.rank}/{ability.maxRank}
                            </span>
                            <div className="flex items-center gap-1">
                              {Array.from({ length: ability.maxRank }, (_, index) => (
                                <span
                                  key={index}
                                  className={`h-1.5 w-4 rounded-full ${
                                    index < ability.rank ? 'bg-[#38BDF8]' : 'bg-white/[0.1]'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!canUpgrade || upgradingAbilityId !== null}
                            onClick={() => void handleUpgradeAbility(ability.id, ability.name)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                              canUpgrade
                                ? 'bg-[#38BDF8] text-[#071018] hover:bg-[#7DD3FC]'
                                : 'cursor-not-allowed border border-white/[0.08] bg-white/[0.04] text-[#64748B]'
                            }`}
                          >
                            {isUpgrading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {isMaxed
                              ? 'Rang maxim'
                              : !rpgEnabled
                                ? 'Necesită server'
                                : 'Îmbunătățește (1 punct)'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>

              {/* Class-specific equipment preview */}
              <section className="rounded-2xl border border-white/[0.08] bg-[#13161D] p-6">
                <div className="mb-4">
                  <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                    Previzualizare echipament specific · {inspectedClass.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    Exemple de arme și armuri dedicate acestei clase ce pot fi obținute în temnițe
                    sau prin profesii.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {CLASS_GEAR_PREVIEWS[inspectedClass.id].map((item) => (
                    <ItemCard key={item.id} item={item} variant="full" />
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* ── SKILL TREE TAB ────────────────────────────────────────────────── */}
      {subTab === 'skill-tree' && inspectedClass && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {profile.classes.map((cls) => {
                const active = cls.id === inspectedClass.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setInspectedClassId(cls.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#7DD3FC]'
                        : 'border-white/[0.08] bg-[#13161D] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    <ClassIcon classId={cls.id} className="h-3.5 w-3.5" />
                    <span>{cls.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <SkillTreeCanvas
            classNameTitle={`Arbore de abilități · ${inspectedClass.name}`}
            branches={skillTreeData.branches}
            nodes={skillTreeData.nodes}
            availablePoints={skillPoints}
            playerLevel={user.level}
            integrationAvailable={rpgEnabled && inspectedClass.id === profile.rpgClass}
            integrationUnavailableReason={
              inspectedClass.id !== profile.rpgClass
                ? 'Activează mai întâi această clasă pentru a investi puncte în arborele ei.'
                : 'Integrarea cu IceLegendsCore este indisponibilă momentan. Îmbunătățirile necesită conexiune activă cu serverul.'
            }
            onUpgradeNode={async (nodeId) => {
              const node = skillTreeData.nodes.find((n) => n.id === nodeId);
              await handleUpgradeAbility(nodeId, node?.name);
            }}
          />
        </div>
      )}
    </div>
  );
}
