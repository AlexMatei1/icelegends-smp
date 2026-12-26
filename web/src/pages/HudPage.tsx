import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  Coins,
  Compass,
  Crown,
  Flame,
  Gem,
  Gift,
  HeartHandshake,
  Landmark,
  Link2,
  Package,
  ScrollText,
  Search,
  Shield,
  Snowflake,
  Sparkles,
  UserPen,
  Zap,
} from 'lucide-react';
import { RpgDivider, RpgFrame, WaxSeal } from '../components/RpgFrame';
import { api, formatGlaci, formatShortDate, formatTimeLeft, getErrorMessage } from '../lib/api';
import type {
  BankStatus,
  CodexProfile,
  Extractor,
  LedgerEntry,
  NotificationItem,
  UserSummary,
} from '../types';

interface HudPageProps {
  user: UserSummary;
  onUserUpdated: (user: UserSummary) => void;
  onNavigateVault: () => void;
  onToast: (title: string, body: string, tone?: 'info' | 'success' | 'error') => void;
}

const ELEMENTS = [
  {
    key: 'ice',
    name: 'Gheață',
    rune: 'ᛁ',
    color: '#7CC6FE',
    barClass: 'rpg-bar-frost',
    icon: Snowflake,
    bonus: 1.0,
  },
  {
    key: 'aurora',
    name: 'Auroră',
    rune: 'ᚨ',
    color: '#3FA37A',
    barClass: 'rpg-bar-emerald',
    icon: Sparkles,
    bonus: 0.92,
  },
  {
    key: 'crystal',
    name: 'Cristal',
    rune: 'ᚲ',
    color: '#D4AF37',
    barClass: 'rpg-bar-gold',
    icon: Crown,
    bonus: 0.85,
  },
  {
    key: 'storm',
    name: 'Furtună',
    rune: 'ᚦ',
    color: '#8DA2D6',
    barClass: 'rpg-bar-frost',
    icon: Zap,
    bonus: 0.78,
  },
  {
    key: 'abyss',
    name: 'Abis',
    rune: 'ᛉ',
    color: '#9B6BCE',
    barClass: 'rpg-bar-crimson',
    icon: Flame,
    bonus: 0.7,
  },
] as const;

const ROLE_LABELS: Record<UserSummary['role'], string> = {
  player: 'Călător',
  helper: 'Străjer',
  moderator: 'Judecător',
  admin: 'Vornic',
  owner: 'Archon',
};

export function HudPage({ user, onUserUpdated, onNavigateVault, onToast }: HudPageProps) {
  const [bank, setBank] = useState<BankStatus | null>(null);
  const [extractors, setExtractors] = useState<Extractor[]>([]);
  const [readyVaultCount, setReadyVaultCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [claimingDaily, setClaimingDaily] = useState(false);
  const [dailyNextAt, setDailyNextAt] = useState<string | null>(null);
  const [claimingVault, setClaimingVault] = useState(false);

  const [linkCode, setLinkCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [generatingLink, setGeneratingLink] = useState(false);

  // Codex search
  const [codexQuery, setCodexQuery] = useState('');
  const [codexProfile, setCodexProfile] = useState<CodexProfile | null>(null);
  const [codexLoading, setCodexLoading] = useState(false);
  const [repNote, setRepNote] = useState('');
  const [givingRep, setGivingRep] = useState(false);

  // Profile edit
  const [editOpen, setEditOpen] = useState(false);
  const [displayName, setDisplayName] = useState(user.displayName);
  const [title, setTitle] = useState(user.title);
  const [bio, setBio] = useState(user.bio);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setDisplayName(user.displayName);
    setTitle(user.title);
    setBio(user.bio);
  }, [user]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user.avatarUrl, user.username]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [bankRes, extRes, vaultRes, notifRes, ledgerRes] = await Promise.all([
          api.getBank().catch(() => null),
          api.getExtractors().catch(() => ({ extractors: [] })),
          api.getVault('ready').catch(() => ({ items: [], readyCount: 0 })),
          api.getNotifications(false, 20).catch(() => ({ notifications: [], unreadCount: 0 })),
          api.getLedger(12).catch(() => ({ entries: [], nextCursor: null })),
        ]);
        if (!active) return;
        setBank(bankRes);
        setExtractors(extRes.extractors);
        setReadyVaultCount(vaultRes.readyCount);
        setNotifications(notifRes.notifications);
        setUnreadCount(notifRes.unreadCount);
        setLedger(ledgerRes.entries);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const networth = user.glaci + (bank?.balance ?? 0);
  const extractorPower = extractors.reduce((acc, ex) => acc + ex.level * 120, 0);
  const legendPower =
    user.level * 250 + user.reputation * 35 + (bank?.tier ?? 1) * 400 + extractorPower;
  const xpPct = Math.min(100, Math.round((user.xp / Math.max(1, user.xpNext)) * 100));
  const mcAvatarSrc =
    user.avatarUrl || `https://mc-heads.net/avatar/${encodeURIComponent(user.username)}/96`;

  async function handleClaimDaily() {
    setClaimingDaily(true);
    try {
      const res = await api.claimDailyCourier();
      setDailyNextAt(res.nextClaimAt);
      onUserUpdated({
        ...user,
        glaci: res.purseGlaci,
        shards: user.shards + res.rewardShards,
        streakDays: res.streakDays,
        lastDailyAt: new Date().toISOString(),
      });
      onToast(
        'Curierul Nordului',
        `Ai primit +${formatGlaci(res.rewardGlaci)} Glaci și +${res.rewardShards} Shards (Serie: ${res.streakDays} zile)!`,
        'success',
      );
    } catch (err) {
      onToast('Curierul Nordului', getErrorMessage(err), 'error');
    } finally {
      setClaimingDaily(false);
    }
  }

  async function handleClaimVault() {
    setClaimingVault(true);
    try {
      const res = await api.claimAllVault();
      setReadyVaultCount(0);
      onToast(
        'Seiful Personal',
        `${res.queuedCount} pachete au fost trimise în coada Minecraft. Folosește /claim în joc!`,
        'success',
      );
    } catch (err) {
      onToast('Seiful Personal', getErrorMessage(err), 'error');
    } finally {
      setClaimingVault(false);
    }
  }

  async function handleGenerateLinkCode() {
    setGeneratingLink(true);
    try {
      const res = await api.createLinkCode();
      setLinkCode(res);
      onToast('Cod MC Generat', `Tastează /linkweb ${res.code} pe serverul Minecraft.`, 'info');
    } catch (err) {
      onToast('Eroare Conectare MC', getErrorMessage(err), 'error');
    } finally {
      setGeneratingLink(false);
    }
  }

  async function handleCodexSearch(e: FormEvent) {
    e.preventDefault();
    const target = codexQuery.trim();
    if (!target) return;
    setCodexLoading(true);
    try {
      const profile = await api.getCodex(target);
      setCodexProfile(profile);
    } catch (err) {
      setCodexProfile(null);
      onToast('Codex', getErrorMessage(err), 'error');
    } finally {
      setCodexLoading(false);
    }
  }

  async function handleGiveRep() {
    if (!codexProfile) return;
    setGivingRep(true);
    try {
      const res = await api.giveRep(codexProfile.user.username, repNote.trim() || undefined);
      setCodexProfile({
        ...codexProfile,
        user: { ...codexProfile.user, reputation: res.reputation },
        canGiveRep: false,
      });
      setRepNote('');
      onToast(
        'Reputație Acordată',
        `${res.targetUsername} are acum ${res.reputation} reputație.`,
        'success',
      );
    } catch (err) {
      onToast('Reputație', getErrorMessage(err), 'error');
    } finally {
      setGivingRep(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.patchProfile({
        displayName: displayName.trim(),
        title: title.trim(),
        bio: bio.trim(),
      });
      onUserUpdated(res.user);
      setEditOpen(false);
      onToast('Profil Actualizat', 'Modificările au fost gravate în Cronică.', 'success');
    } catch (err) {
      onToast('Profil', getErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* RPG CHARACTER SHEET — HERO BANNER */}
      <RpgFrame as="section" ornate tone="gold" className="p-5 sm:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            {/* Golden-Framed Minecraft Avatar Portrait */}
            <div className="relative h-24 w-24 shrink-0">
              <div className="h-full w-full rounded-[3px] border-2 border-[#D4AF37] bg-gradient-to-b from-[#2A2210] to-[#0B0F17] p-1 shadow-[0_0_0_1px_#4D3A10,0_10px_24px_rgba(0,0,0,0.85)]">
                <div className="flex h-full w-full items-center justify-center overflow-hidden border border-[#F3D58D]/40 bg-[#0A0E16]">
                  {!avatarFailed ? (
                    <img
                      src={mcAvatarSrc}
                      alt={`Avatar Minecraft pentru ${user.username}`}
                      onError={() => setAvatarFailed(true)}
                      className="h-full w-full object-cover"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  ) : (
                    <span className="font-display text-2xl font-extrabold tracking-wider text-[#F3D58D]">
                      {user.displayName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
              </div>
              {/* Level medallion */}
              <span
                className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[2px] border border-[#F3D58D] bg-gradient-to-b from-[#D4AF37] to-[#7A5E1A] px-2 py-0.5 font-display text-[10px] font-extrabold tracking-wider text-[#191205] shadow-[0_2px_6px_rgba(0,0,0,0.85)] num"
                title={`Nivel ${user.level}`}
              >
                NIV {user.level}
              </span>
              {/* Presence diamond */}
              <span
                className={`absolute -right-1 -top-1 h-3.5 w-3.5 rotate-45 border border-[#0B0F17] ${
                  user.online ? 'bg-[#3FA37A] shadow-[0_0_8px_rgba(63,163,122,0.75)]' : 'bg-[#525E73]'
                }`}
                title={user.online ? 'Online în Minecraft' : 'Offline în Minecraft'}
              />
            </div>

            {/* Identity & XP Bar */}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-extrabold tracking-wide text-[#EAE6DC] sm:text-3xl">
                  {user.displayName}
                </h1>
                {user.clanTag && (
                  <span className="inline-flex items-center rounded-[2px] border border-[#D4AF37]/60 bg-[#2A2210] px-2 py-0.5 font-display text-[11px] font-bold tracking-wider text-[#F3D58D]">
                    [{user.clanTag}]
                  </span>
                )}
                {/* Carved Rank Crest */}
                <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#7CC6FE]/45 bg-[#132539] px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-[0.14em] text-[#CBE8FF]">
                  <Crown className="h-3 w-3 text-[#D4AF37]" />
                  {ROLE_LABELS[user.role]} · {user.role}
                </span>
              </div>

              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9EA8B8]">
                <span className="font-mono text-[#EAE6DC]/80">@{user.username}</span>
                <span className="text-[#7A5E1A]">◆</span>
                <span className="italic text-[#F3D58D]/90">
                  {user.title || 'Explorator al Nordului'}
                </span>
                <span className="text-[#7A5E1A]">◆</span>
                <span className={user.mcUuid ? 'text-[#7BD9B2]' : 'text-[#9EA8B8]'}>
                  {user.mcUuid ? 'Cont Minecraft Legat' : 'MC Neconectat'}
                </span>
              </p>

              {user.bio && (
                <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#9EA8B8]">
                  „{user.bio}”
                </p>
              )}

              {/* RPG Experience Bar */}
              <div className="mt-4 max-w-md">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-display font-bold uppercase tracking-[0.14em] text-[#D4AF37]">
                    Experiență Eroică
                  </span>
                  <span className="text-[#9EA8B8] num">
                    <strong className="text-[#EAE6DC]">{formatGlaci(user.xp)}</strong> /{' '}
                    {formatGlaci(user.xpNext)} XP ({xpPct}%)
                  </span>
                </div>
                <div className="rpg-bar-track h-3">
                  <div
                    className="rpg-bar-gold h-full transition-all duration-500"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 lg:flex-col lg:items-stretch">
            <button
              type="button"
              onClick={() => setEditOpen((v) => !v)}
              className="rpg-btn-iron px-4 py-2.5"
            >
              <UserPen className="h-3.5 w-3.5 text-[#D4AF37]" />
              Editează Foaia
            </button>

            <button
              type="button"
              onClick={onNavigateVault}
              className="rpg-btn-frost px-4 py-2.5"
            >
              <Package className="h-3.5 w-3.5 text-[#7CC6FE]" />
              Seif (/claim)
              {readyVaultCount > 0 && (
                <span className="ml-0.5 rounded-[2px] border border-[#F3D58D] bg-[#D4AF37] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#191205] num">
                  {readyVaultCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {editOpen && (
          <form
            onSubmit={handleSaveProfile}
            className="rpg-panel-recessed mt-6 grid gap-3.5 p-4 sm:grid-cols-3"
          >
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Nume Afișat
              </label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                minLength={2}
                maxLength={24}
                required
                className="rpg-input"
              />
            </div>
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Titlu RPG
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={32}
                placeholder="Vânător de Auroră"
                className="rpg-input"
              />
            </div>
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Biografie
              </label>
              <input
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={200}
                placeholder="Cronica ta..."
                className="rpg-input"
              />
            </div>
            <div className="sm:col-span-3 flex justify-end gap-2.5 pt-1">
              <button type="button" onClick={() => setEditOpen(false)} className="rpg-btn-iron">
                Anulează
              </button>
              <button type="submit" disabled={savingProfile} className="rpg-btn-gold text-xs">
                {savingProfile ? 'Se gravează...' : 'Salvează Modificările'}
              </button>
            </div>
          </form>
        )}
      </RpgFrame>

      {/* CLEAN 4-STAT LEDGER STRIP */}
      <RpgFrame as="section" className="grid grid-cols-1 divide-y divide-[#D4AF37]/15 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-[#9EA8B8]">
              Avere Totală
            </span>
            <Landmark className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight text-[#F3D58D] num">
            {formatGlaci(networth)} <span className="font-display text-sm text-[#D4AF37]/80">G</span>
          </p>
          <p className="mt-1.5 text-[11px] text-[#9EA8B8]">
            Banca Nordului:{' '}
            <span className="font-mono text-[#EAE6DC]">
              {loading ? '...' : `${formatGlaci(bank?.balance ?? 0)} G`}
            </span>
            {bank ? ` · Tier ${bank.tier}` : ''}
          </p>
        </div>

        <div className="flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-[#9EA8B8]">
              Glaci (Pungă)
            </span>
            <Coins className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight text-[#EAE6DC] num">
            {formatGlaci(user.glaci)} <span className="font-display text-sm text-[#D4AF37]/80">G</span>
          </p>
          <p className="mt-1.5 text-[11px] text-[#9EA8B8]">Monedă disponibilă instant</p>
        </div>

        <div className="flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-[#9EA8B8]">
              Shards Nordice
            </span>
            <Gem className="h-4 w-4 text-[#7CC6FE]" />
          </div>
          <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight text-[#CBE8FF] num">
            {formatGlaci(user.shards)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#9EA8B8]">Jetoane rare de eveniment</p>
        </div>

        <div className="flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-[#9EA8B8]">
              Putere Legendă
            </span>
            <Shield className="h-4 w-4 text-[#9B6BCE]" />
          </div>
          <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight text-[#DFC4FA] num">
            {formatGlaci(legendPower)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#9EA8B8]">
            Reputație: <span className="font-mono text-[#EAE6DC]">{user.reputation}</span> ·{' '}
            {extractors.length} extractoare
          </p>
        </div>
      </RpgFrame>

      {/* 5-ELEMENT RUNESTONES + NORTH COURIER DECREE SCROLL */}
      <section className="grid gap-6 lg:grid-cols-3">
        <RpgFrame className="p-5 sm:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-display text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]/80">
                Pietrele Runice ale Nordului
              </p>
              <h2 className="mt-0.5 font-display text-lg font-bold tracking-wide text-[#EAE6DC]">
                Măiestria celor 5 Elemente
              </h2>
            </div>
            <span className="rounded-[2px] border border-[#7CC6FE]/35 bg-[#142538] px-2.5 py-1 font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#CBE8FF] num">
              {extractors.length} Extractoare Active
            </span>
          </div>

          <RpgDivider className="my-4" />

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {ELEMENTS.map((el, idx) => {
              const Icon = el.icon;
              const masteryLvl = Math.max(
                1,
                Math.min(
                  100,
                  Math.round((user.level * 1.4 + user.reputation * 0.4 + idx * 3) * el.bonus),
                ),
              );
              return (
                <div
                  key={el.key}
                  className="rpg-panel-elevated flex flex-col items-center p-3.5 text-center transition duration-150 hover:border-[#D4AF37]/50"
                >
                  {/* Carved octagonal runestone medallion */}
                  <div
                    className="relative flex h-12 w-12 items-center justify-center rounded-[2px] border bg-[#0A0E16]"
                    style={{
                      borderColor: `${el.color}66`,
                      boxShadow: `inset 0 0 14px ${el.color}1F`,
                      clipPath: 'polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%)',
                    }}
                  >
                    <Icon className="h-5 w-5" style={{ color: el.color }} />
                  </div>

                  <p className="mt-2.5 font-display text-xs font-bold uppercase tracking-[0.12em] text-[#EAE6DC]">
                    {el.name}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#9EA8B8] num">
                    <span className="mr-1 font-serif text-xs" style={{ color: el.color }}>
                      {el.rune}
                    </span>
                    <strong className="text-[#EAE6DC]">{masteryLvl}</strong> / 100
                  </p>

                  <div className="rpg-bar-track mt-3">
                    <div
                      className={`${el.barClass} h-full transition-all duration-500`}
                      style={{ width: `${masteryLvl}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </RpgFrame>

        {/* NORTH COURIER DECREE SCROLL */}
        <RpgFrame ornate tone="parchment" className="flex flex-col justify-between p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-[10px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
                  Decret Zilnic
                </p>
                <h2 className="mt-0.5 font-display text-lg font-bold tracking-wide text-[#F3D58D]">
                  Curierul Nordului
                </h2>
              </div>
              <WaxSeal label={`${user.streakDays}z`} />
            </div>

            <RpgDivider className="my-3.5" />

            <p className="text-xs leading-relaxed text-[#E6D5B8]">
              Prin porunca Archonului Citadelei, fiecare oștean care se înfățișează zilnic primește
              tainul său în <strong className="text-[#F3D58D]">Glaci</strong> și{' '}
              <strong className="text-[#CBE8FF]">Shards Nordice</strong>.
            </p>

            <div className="mt-4 flex items-center justify-between rounded-[2px] border border-[#D4AF37]/25 bg-[#140F0A]/75 px-3 py-2 text-xs">
              <span className="font-display text-[10px] uppercase tracking-[0.14em] text-[#BFA36F]">
                Serie Consecutivă
              </span>
              <span className="font-mono font-bold text-[#F3D58D] num">
                {user.streakDays} {user.streakDays === 1 ? 'zi' : 'zile'}
              </span>
            </div>

            {dailyNextAt && (
              <p className="mt-3 text-[11px] text-[#7BD9B2]">
                Următorul sol sosește în{' '}
                <strong className="font-mono">{formatTimeLeft(dailyNextAt)}</strong>.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleClaimDaily}
            disabled={claimingDaily}
            className="rpg-btn-gold mt-5 w-full py-2.5 text-xs tracking-[0.14em]"
          >
            <Gift className="h-4 w-4" />
            {claimingDaily ? 'Se desigilează...' : 'Revendică Tainul Zilnic'}
          </button>
        </RpgFrame>
      </section>

      {/* MINECRAFT LINK & QUICK VAULT */}
      <section className="grid gap-6 md:grid-cols-2">
        <RpgFrame tone="frost" className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.12em] text-[#CBE8FF]">
              <Link2 className="h-4 w-4 text-[#7CC6FE]" />
              Conectare Minecraft (/linkweb)
            </h3>
            <span className="text-[10px] font-display uppercase tracking-widest text-[#7CC6FE]/75">
              10 min
            </span>
          </div>
          <p className="mt-2 text-xs text-[#9EA8B8]">
            Generează sigiliul unic și rostește comanda{' '}
            <span className="font-mono text-[#CBE8FF]">/linkweb</span> pe serverul Minecraft pentru
            a-ți lega contul.
          </p>
          {linkCode && (
            <div className="rpg-panel-recessed mt-3 border-[#7CC6FE]/40 p-3 text-center">
              <p className="font-mono text-2xl font-bold tracking-[0.3em] text-[#CBE8FF]">
                {linkCode.code}
              </p>
              <p className="mt-1 text-[11px] text-[#9EA8B8]">
                Expiră în {formatTimeLeft(linkCode.expiresAt)}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={handleGenerateLinkCode}
            disabled={generatingLink}
            className="rpg-btn-frost mt-4 w-full"
          >
            {generatingLink ? 'Se forjează sigiliul...' : 'Generează Cod /linkweb'}
          </button>
        </RpgFrame>

        <RpgFrame className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.12em] text-[#EAE6DC]">
              <Package className="h-4 w-4 text-[#D4AF37]" />
              Seif Personal (/claim)
            </h3>
            <span className="font-mono text-xs font-bold text-[#F3D58D] num">
              {readyVaultCount} gata
            </span>
          </div>
          <p className="mt-2 text-xs text-[#9EA8B8]">
            Ai <strong className="font-mono text-[#EAE6DC]">{readyVaultCount}</strong> cufere pregătite
            pentru livrare direct în inventarul tău Minecraft.
          </p>
          <div className="mt-4 flex gap-2.5">
            <button
              type="button"
              onClick={handleClaimVault}
              disabled={claimingVault || readyVaultCount === 0}
              className="rpg-btn-gold flex-1 text-xs"
            >
              {claimingVault ? 'Se trimite...' : 'Trimite în Joc (/claim)'}
            </button>
            <button type="button" onClick={onNavigateVault} className="rpg-btn-iron">
              Deschide Seiful
            </button>
          </div>
        </RpgFrame>
      </section>

      {/* CODEX, NOTIFICATIONS & LEDGER */}
      <section className="grid gap-6 lg:grid-cols-3">
        {/* Codex */}
        <RpgFrame className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#D4AF37]" />
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#EAE6DC]">
              Codex Jucători
            </h3>
          </div>
          <RpgDivider className="mb-3.5" />

          <form onSubmit={handleCodexSearch} className="flex gap-2">
            <input
              value={codexQuery}
              onChange={(e) => setCodexQuery(e.target.value)}
              placeholder="Caută erou după nume..."
              className="rpg-input"
            />
            <button type="submit" disabled={codexLoading} className="rpg-btn-iron px-3.5">
              <Search className="h-4 w-4" />
            </button>
          </form>

          {codexProfile && (
            <div className="rpg-panel-recessed mt-4 p-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-sm font-bold text-[#EAE6DC]">
                    {codexProfile.user.displayName}
                    {codexProfile.user.clanTag && (
                      <span className="ml-1.5 text-[#D4AF37]">[{codexProfile.user.clanTag}]</span>
                    )}
                  </p>
                  <p className="text-[#9EA8B8]">
                    @{codexProfile.user.username} · Niv. {codexProfile.user.level} · Rang #
                    {codexProfile.stats.rank}
                  </p>
                </div>
                <span className="rounded-[2px] border border-[#D4AF37]/45 bg-[#2A2210] px-2 py-0.5 font-mono font-bold text-[#F3D58D] num">
                  {codexProfile.user.reputation} Rep
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-y-1.5 gap-x-3 border-t border-[#D4AF37]/15 pt-2.5 text-[11px] text-[#9EA8B8]">
                <div>
                  Vânători: <strong className="text-[#EAE6DC] num">{codexProfile.stats.huntsWon}</strong>
                </div>
                <div>
                  Licitații: <strong className="text-[#EAE6DC] num">{codexProfile.stats.auctionsWon}</strong>
                </div>
                <div>
                  Extractoare:{' '}
                  <strong className="text-[#EAE6DC] num">{codexProfile.stats.extractorsLevelSum}</strong>
                </div>
                <div>
                  Volum:{' '}
                  <strong className="text-[#F3D58D] num">
                    {formatGlaci(codexProfile.stats.tradeVolume)} G
                  </strong>
                </div>
              </div>

              {codexProfile.canGiveRep && (
                <div className="mt-3 flex gap-2">
                  <input
                    value={repNote}
                    onChange={(e) => setRepNote(e.target.value)}
                    maxLength={80}
                    placeholder="Mesaj +Rep (opțional)"
                    className="rpg-input py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleGiveRep}
                    disabled={givingRep}
                    className="rpg-btn-gold shrink-0 px-3 py-1.5 text-[11px]"
                  >
                    <HeartHandshake className="h-3.5 w-3.5" />
                    +Rep
                  </button>
                </div>
              )}
            </div>
          )}
        </RpgFrame>

        {/* Notifications */}
        <RpgFrame className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#EAE6DC]">
                Știri &amp; Solii
              </h3>
            </div>
            {unreadCount > 0 && (
              <span className="rounded-[2px] border border-[#C83E4D]/60 bg-[#291418] px-2 py-0.5 font-mono text-[10px] font-bold text-[#E36875] num">
                {unreadCount} noi
              </span>
            )}
          </div>
          <RpgDivider className="mb-3.5" />

          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6B7689]">Nu ai solii noi.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-[2px] border p-2.5 text-xs ${
                    n.read
                      ? 'border-[#2A3447]/60 bg-[#0A0E16]/55 text-[#9EA8B8]'
                      : 'border-[#D4AF37]/38 bg-[#1E1C14]/70 text-[#EAE6DC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#EAE6DC]">{n.title}</span>
                    <span className="text-[10px] text-[#6B7689]">{formatShortDate(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#9EA8B8]">{n.body}</p>
                </div>
              ))
            )}
          </div>
        </RpgFrame>

        {/* Ledger */}
        <RpgFrame className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-[#D4AF37]" />
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#EAE6DC]">
              Registru Tranzacții
            </h3>
          </div>
          <RpgDivider className="mb-3.5" />

          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {ledger.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6B7689]">
                Nicio însemnare în registru încă.
              </p>
            ) : (
              ledger.map((entry) => (
                <div
                  key={entry.id}
                  className="rpg-panel-recessed flex items-center justify-between px-3 py-2 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-medium text-[#EAE6DC]">{entry.note || entry.kind}</p>
                    <p className="text-[10px] text-[#6B7689]">{formatShortDate(entry.createdAt)}</p>
                  </div>
                  <div className="shrink-0 text-right num">
                    {entry.deltaGlaci !== 0 && (
                      <p
                        className={`font-semibold ${
                          entry.deltaGlaci > 0 ? 'text-[#62C79D]' : 'text-[#E36875]'
                        }`}
                      >
                        {entry.deltaGlaci > 0 ? '+' : ''}
                        {formatGlaci(entry.deltaGlaci)} G
                      </p>
                    )}
                    {entry.deltaShards !== 0 && (
                      <p className="text-[11px] text-[#7CC6FE]">
                        {entry.deltaShards > 0 ? '+' : ''}
                        {entry.deltaShards} Shards
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </RpgFrame>
      </section>
    </div>
  );
}
