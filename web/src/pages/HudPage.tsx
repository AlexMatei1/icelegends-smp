import { useEffect, useState, type FormEvent } from 'react';
import { Bell, HeartHandshake, Link2, ScrollText, Search, UserPen } from 'lucide-react';
import {
  McBankChestIcon,
  McBookIcon,
  McChestIcon,
  McCoinIcon,
  McCommandBlockIcon,
  McCrownIcon,
  McCrystalIcon,
  McDiamondIcon,
  McGiftChestIcon,
  McPlayerHead,
  McPotionIcon,
  McShieldIcon,
  McSwordIcon,
} from '../components/McIcons';
import { McDivider, McWindow } from '../components/RpgFrame';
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
    color: '#55FFFF',
    bonus: 1.0,
    icon: McCrystalIcon,
  },
  {
    key: 'aurora',
    name: 'Auroră',
    color: '#55FF55',
    bonus: 0.92,
    icon: McPotionIcon,
  },
  {
    key: 'crystal',
    name: 'Cristal',
    color: '#FFAA00',
    bonus: 0.85,
    icon: McCrownIcon,
  },
  {
    key: 'storm',
    name: 'Furtună',
    color: '#818CF8',
    bonus: 0.78,
    icon: McDiamondIcon,
  },
  {
    key: 'abyss',
    name: 'Abis',
    color: '#FF55FF',
    bonus: 0.7,
    icon: McSwordIcon,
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
        `+${formatGlaci(res.rewardGlaci)} Glaci și +${res.rewardShards} Shards (Serie: ${res.streakDays}z)!`,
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
        `${res.queuedCount} pachete trimise în Minecraft. Tastează /claim în joc!`,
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
      onToast('Profil Actualizat', 'Modificările au fost salvate în Codex.', 'success');
    } catch (err) {
      onToast('Profil', getErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* AUTHENTIC MINECRAFT PLAYER INVENTORY CHARACTER GUI */}
      <McWindow as="section" className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <McBookIcon className="h-5 w-5" />
            <h1 className="font-pixel text-base font-bold text-white mc-text-shadow sm:text-lg">
              Turnul Codexului · Inventar Erou
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEditOpen((v) => !v)}
              className="mc-btn px-3 py-1.5 text-[10px]"
            >
              <UserPen className="h-3.5 w-3.5 text-[#55FFFF]" />
              Editează Foaia
            </button>
            <button
              type="button"
              onClick={onNavigateVault}
              className="mc-btn-gold px-3 py-1.5 text-[10px]"
            >
              <McChestIcon className="h-4 w-4" />
              Seif (/claim)
              {readyVaultCount > 0 && (
                <span className="border border-[#090B10] bg-[#1F1202] px-1.5 py-0.5 text-[9px] text-[#FFFF55]">
                  {readyVaultCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <McDivider className="mb-5" />

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Authentic Armor-Slot Equipment Frame + Player Portrait */}
          <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5">
            {/* 4 Vertical Equipment Slots */}
            <div className="flex flex-row gap-2 sm:flex-col">
              {[
                { label: 'Coroană', icon: <McCrownIcon className="h-6 w-6" />, tip: ROLE_LABELS[user.role] },
                { label: 'Armă', icon: <McSwordIcon className="h-6 w-6" />, tip: `Niv. ${user.level}` },
                { label: 'Scut', icon: <McShieldIcon className="h-6 w-6" />, tip: user.clanTag ? `[${user.clanTag}]` : 'Solo' },
                { label: 'Relicvă', icon: <McCrystalIcon className="h-6 w-6" />, tip: `${user.reputation} Rep` },
              ].map((eq) => (
                <div
                  key={eq.label}
                  className="mc-slot flex h-12 w-12 items-center justify-center sm:h-14 sm:w-14"
                  title={`${eq.label}: ${eq.tip}`}
                >
                  {eq.icon}
                </div>
              ))}
            </div>

            {/* Player Character Preview Box */}
            <div className="mc-panel-inset flex flex-1 flex-col items-center justify-center bg-[#090B10] p-4 text-center">
              <div className="relative">
                <McPlayerHead username={user.username} avatarUrl={user.avatarUrl} size={96} />
                <span
                  className={`absolute -right-1 -top-1 h-4 w-4 border-2 border-[#090B10] ${
                    user.online ? 'bg-[#55FF55]' : 'bg-[#64748B]'
                  }`}
                  title={user.online ? 'Online în Minecraft' : 'Offline în Minecraft'}
                />
                <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap border-2 border-[#090B10] bg-[#15803D] px-2 py-0.5 font-pixel text-[10px] font-bold text-[#BBF7D0]">
                  Lv.{user.level}
                </span>
              </div>

              <h2 className="mt-4 font-pixel text-base font-bold text-white mc-text-shadow">
                {user.displayName}
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                <span className="font-mono text-[#55FFFF]">@{user.username}</span>
                {user.clanTag && (
                  <span className="ml-1.5 font-pixel text-[10px] text-[#FFAA00]">[{user.clanTag}]</span>
                )}
              </p>
              <p className="mt-1 font-pixel text-[10px] uppercase text-[#FFFF55]">
                {user.title || 'Explorator al Nordului'}
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                {ROLE_LABELS[user.role]} ·{' '}
                <span className={user.mcUuid ? 'text-[#55FF55]' : 'text-[#94A3B8]'}>
                  {user.mcUuid ? 'MC Conectat' : 'MC Neconectat'}
                </span>
              </p>
              {user.bio && (
                <p className="mt-2 max-w-[240px] text-xs italic text-[#CBD5E1]">„{user.bio}”</p>
              )}
            </div>
          </div>

          {/* Right: 4 Recessed Stat Plaques + XP Bar + 5 Elemental Mastery Slots */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-7">
            {/* Stat Slot Strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="mc-slot p-3">
                <div className="flex items-center gap-1.5">
                  <McBankChestIcon className="h-4 w-4" />
                  <span className="font-pixel text-[9px] uppercase text-[#94A3B8]">Avere</span>
                </div>
                <p className="mt-1.5 font-mono text-base font-bold text-[#FFFF55] num">
                  {formatGlaci(networth)}
                </p>
                <p className="text-[10px] text-[#94A3B8] num">
                  Banca: {loading ? '...' : formatGlaci(bank?.balance ?? 0)}
                </p>
              </div>

              <div className="mc-slot p-3">
                <div className="flex items-center gap-1.5">
                  <McCoinIcon className="h-4 w-4" />
                  <span className="font-pixel text-[9px] uppercase text-[#94A3B8]">Glaci</span>
                </div>
                <p className="mt-1.5 font-mono text-base font-bold text-[#FFAA00] num">
                  {formatGlaci(user.glaci)}
                </p>
                <p className="text-[10px] text-[#94A3B8]">În pungă</p>
              </div>

              <div className="mc-slot p-3">
                <div className="flex items-center gap-1.5">
                  <McCrystalIcon className="h-4 w-4" />
                  <span className="font-pixel text-[9px] uppercase text-[#94A3B8]">Shards</span>
                </div>
                <p className="mt-1.5 font-mono text-base font-bold text-[#55FFFF] num">
                  {formatGlaci(user.shards)}
                </p>
                <p className="text-[10px] text-[#94A3B8]">Eveniment</p>
              </div>

              <div className="mc-slot p-3">
                <div className="flex items-center gap-1.5">
                  <McShieldIcon className="h-4 w-4" />
                  <span className="font-pixel text-[9px] uppercase text-[#94A3B8]">Putere</span>
                </div>
                <p className="mt-1.5 font-mono text-base font-bold text-[#D8B4FE] num">
                  {formatGlaci(legendPower)}
                </p>
                <p className="text-[10px] text-[#94A3B8] num">
                  {user.reputation} Rep · {extractors.length} ext
                </p>
              </div>
            </div>

            {/* XP Bar */}
            <div className="mc-panel-inset p-3.5">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-pixel text-[10px] font-bold uppercase text-[#7FFF00] mc-text-shadow-sm">
                  Experiență (Lv.{user.level})
                </span>
                <span className="font-mono text-[#CBD5E1] num">
                  <strong className="text-white">{formatGlaci(user.xp)}</strong> /{' '}
                  {formatGlaci(user.xpNext)} XP ({xpPct}%)
                </span>
              </div>
              <div className="mc-xp-track h-3.5">
                <div className="mc-xp-fill" style={{ width: `${xpPct}%` }} />
              </div>
            </div>

            {/* 5 Elemental Slots (Authentic Inventory Row) */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-pixel text-[10px] font-bold uppercase text-[#55FFFF] mc-text-shadow-sm">
                  Sloturi Elementale (5)
                </span>
                <span className="font-pixel text-[9px] text-[#94A3B8] num">
                  {extractors.length} extractoare active
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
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
                    <div key={el.key} className="mc-slot flex flex-col items-center p-2.5 text-center">
                      <Icon className="h-7 w-7" />
                      <p
                        className="mt-1.5 font-pixel text-[10px] font-bold mc-text-shadow-sm"
                        style={{ color: el.color }}
                      >
                        {el.name}
                      </p>
                      <p className="font-mono text-[10px] text-[#CBD5E1] num">{masteryLvl}/100</p>
                      <div className="mc-bar-track mt-1.5 w-full">
                        <div
                          className="h-full"
                          style={{ width: `${masteryLvl}%`, backgroundColor: el.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Profile Edit Drawer */}
        {editOpen && (
          <form onSubmit={handleSaveProfile} className="mc-panel-inset mt-5 grid gap-3 p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-pixel text-[9px] uppercase text-[#55FFFF]">
                Nume Afișat
              </label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                minLength={2}
                maxLength={24}
                required
                className="mc-input"
              />
            </div>
            <div>
              <label className="mb-1 block font-pixel text-[9px] uppercase text-[#55FFFF]">
                Titlu RPG
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={32}
                placeholder="Vânător de Auroră"
                className="mc-input"
              />
            </div>
            <div>
              <label className="mb-1 block font-pixel text-[9px] uppercase text-[#55FFFF]">
                Biografie
              </label>
              <input
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={200}
                placeholder="Cronica ta..."
                className="mc-input"
              />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-3">
              <button type="button" onClick={() => setEditOpen(false)} className="mc-btn text-[10px]">
                Anulează
              </button>
              <button type="submit" disabled={savingProfile} className="mc-btn-green text-[10px]">
                {savingProfile ? 'Se salvează...' : 'Salvează Foaia'}
              </button>
            </div>
          </form>
        )}
      </McWindow>

      {/* COURIER CHEST, MINECRAFT /linkweb & QUICK VAULT */}
      <section className="grid gap-4 lg:grid-cols-3">
        {/* Daily Courier Wood Chest */}
        <McWindow tone="wood" className="flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-pixel text-[9px] uppercase text-[#FFFF55]">Tain Zilnic</p>
                <h3 className="font-pixel text-sm font-bold text-white mc-text-shadow-sm">
                  Cufărul Curierului
                </h3>
              </div>
              <div className="mc-slot flex h-11 w-11 items-center justify-center">
                <McGiftChestIcon className="h-7 w-7" />
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#FDE68A]/90">
              Revendică zilnic recompensa în <strong className="text-[#FFFF55]">Glaci</strong> și{' '}
              <strong className="text-[#55FFFF]">Shards</strong>.
            </p>
            <div className="mc-panel-inset mt-3 flex items-center justify-between px-3 py-2 text-xs">
              <span className="font-pixel text-[9px] uppercase text-[#CBD5E1]">Serie activă</span>
              <span className="font-pixel text-xs font-bold text-[#FFFF55]">
                {user.streakDays} {user.streakDays === 1 ? 'zi' : 'zile'}
              </span>
            </div>
            {dailyNextAt && (
              <p className="mt-2 text-[11px] text-[#55FF55]">
                Următorul tain: <span className="font-mono">{formatTimeLeft(dailyNextAt)}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClaimDaily}
            disabled={claimingDaily}
            className="mc-btn-gold mt-4 w-full py-2.5 text-[11px]"
          >
            <McGiftChestIcon className="h-4 w-4" />
            {claimingDaily ? 'Se deschide...' : 'Revendică Acum'}
          </button>
        </McWindow>

        {/* Command Block /linkweb */}
        <McWindow tone="frost" className="flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-pixel text-[9px] uppercase text-[#55FFFF]">Sincronizare MC</p>
                <h3 className="font-pixel text-sm font-bold text-white mc-text-shadow-sm">
                  Podul /linkweb
                </h3>
              </div>
              <div className="mc-slot flex h-11 w-11 items-center justify-center">
                <McCommandBlockIcon className="h-7 w-7" />
              </div>
            </div>
            <p className="mt-2 text-xs text-[#CBD5E1]">
              Generează codul valabil 10 minute și scrie{' '}
              <span className="font-mono text-[#55FFFF]">/linkweb</span> pe server.
            </p>
            {linkCode && (
              <div className="mc-tooltip mt-3 p-2.5 text-center">
                <p className="font-pixel text-lg font-bold tracking-[0.25em] text-[#55FFFF]">
                  {linkCode.code}
                </p>
                <p className="mt-0.5 text-[10px] text-[#CBD5E1]">
                  Expiră în {formatTimeLeft(linkCode.expiresAt)}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleGenerateLinkCode}
            disabled={generatingLink}
            className="mc-btn-ice mt-4 w-full py-2.5 text-[11px]"
          >
            <Link2 className="h-4 w-4" />
            {generatingLink ? 'Se generează...' : 'Generează Cod /linkweb'}
          </button>
        </McWindow>

        {/* Quick Vault /claim Chest */}
        <McWindow tone="gold" className="flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-pixel text-[9px] uppercase text-[#FFAA00]">Livrare în Joc</p>
                <h3 className="font-pixel text-sm font-bold text-white mc-text-shadow-sm">
                  Seiful (/claim)
                </h3>
              </div>
              <div className="mc-slot flex h-11 w-11 items-center justify-center">
                <McChestIcon className="h-7 w-7" />
                {readyVaultCount > 0 && (
                  <span className="mc-stack-count absolute bottom-0.5 right-1 text-[#FFFF55]">
                    {readyVaultCount}
                  </span>
                )}
              </div>
            </div>
            <p className="mt-2 text-xs text-[#CBD5E1]">
              Ai <strong className="font-mono text-[#FFFF55]">{readyVaultCount}</strong> pachete gata
              pentru livrare direct în inventarul Minecraft.
            </p>
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={handleClaimVault}
              disabled={claimingVault || readyVaultCount === 0}
              className="mc-btn-gold flex-1 py-2.5 text-[10px]"
            >
              {claimingVault ? '...' : 'Trimite în Joc'}
            </button>
            <button type="button" onClick={onNavigateVault} className="mc-btn py-2.5 text-[10px]">
              Deschide Cufăr
            </button>
          </div>
        </McWindow>
      </section>

      {/* CODEX LOOKUP, NOTIFICATIONS & LEDGER */}
      <section className="grid gap-4 lg:grid-cols-3">
        {/* Codex Search */}
        <McWindow className="p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <McBookIcon className="h-5 w-5" />
            <h3 className="font-pixel text-xs font-bold uppercase text-white mc-text-shadow-sm">
              Codex Jucători
            </h3>
          </div>
          <form onSubmit={handleCodexSearch} className="flex gap-2">
            <input
              value={codexQuery}
              onChange={(e) => setCodexQuery(e.target.value)}
              placeholder="Caută erou..."
              className="mc-input py-1.5 text-xs"
            />
            <button type="submit" disabled={codexLoading} className="mc-btn-ice px-3 py-1.5">
              <Search className="h-4 w-4" />
            </button>
          </form>

          {codexProfile && (
            <div className="mc-tooltip mt-4 p-3 text-xs">
              <div className="flex items-start gap-2.5">
                <McPlayerHead
                  username={codexProfile.user.username}
                  avatarUrl={codexProfile.user.avatarUrl}
                  size={36}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-pixel text-xs font-bold text-[#55FFFF]">
                    {codexProfile.user.displayName}
                    {codexProfile.user.clanTag && (
                      <span className="ml-1 text-[#FFAA00]">[{codexProfile.user.clanTag}]</span>
                    )}
                  </p>
                  <p className="text-[11px] text-[#CBD5E1]">
                    @{codexProfile.user.username} · Lv.{codexProfile.user.level} · #{codexProfile.stats.rank}
                  </p>
                </div>
                <span className="font-pixel text-[10px] text-[#FFFF55]">
                  {codexProfile.user.reputation} Rep
                </span>
              </div>
              <div className="my-2 h-[1px] bg-[#5000FF]/50" />
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#CBD5E1]">
                <div>Vânători: <strong className="text-white num">{codexProfile.stats.huntsWon}</strong></div>
                <div>Licitații: <strong className="text-white num">{codexProfile.stats.auctionsWon}</strong></div>
                <div>Extractoare: <strong className="text-white num">{codexProfile.stats.extractorsLevelSum}</strong></div>
                <div>Volum: <strong className="text-[#FFFF55] num">{formatGlaci(codexProfile.stats.tradeVolume)}G</strong></div>
              </div>
              {codexProfile.canGiveRep && (
                <div className="mt-3 flex gap-2">
                  <input
                    value={repNote}
                    onChange={(e) => setRepNote(e.target.value)}
                    maxLength={80}
                    placeholder="Notă +Rep..."
                    className="mc-input py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleGiveRep}
                    disabled={givingRep}
                    className="mc-btn-green shrink-0 px-2.5 py-1 text-[10px]"
                  >
                    <HeartHandshake className="h-3.5 w-3.5" />
                    +Rep
                  </button>
                </div>
              )}
            </div>
          )}
        </McWindow>

        {/* Notifications */}
        <McWindow className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#FFAA00]" />
              <h3 className="font-pixel text-xs font-bold uppercase text-white mc-text-shadow-sm">
                Notificări
              </h3>
            </div>
            {unreadCount > 0 && (
              <span className="border border-[#FF5555] bg-[#361318] px-1.5 py-0.5 font-pixel text-[9px] text-[#FF5555]">
                {unreadCount} noi
              </span>
            )}
          </div>
          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {notifications.length === 0 ? (
              <p className="mc-panel-inset py-6 text-center text-xs text-[#64748B]">
                Nicio notificare nouă.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`mc-slot p-2.5 text-xs ${!n.read ? 'border-l-2 border-l-[#55FFFF]' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{n.title}</span>
                    <span className="text-[10px] text-[#64748B]">{formatShortDate(n.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#94A3B8]">{n.body}</p>
                </div>
              ))
            )}
          </div>
        </McWindow>

        {/* Ledger */}
        <McWindow className="p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-[#55FFFF]" />
            <h3 className="font-pixel text-xs font-bold uppercase text-white mc-text-shadow-sm">
              Registru Glaci
            </h3>
          </div>
          <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
            {ledger.length === 0 ? (
              <p className="mc-panel-inset py-6 text-center text-xs text-[#64748B]">
                Nicio tranzacție înregistrată.
              </p>
            ) : (
              ledger.map((entry) => (
                <div key={entry.id} className="mc-slot flex items-center justify-between px-2.5 py-2 text-xs">
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-medium text-[#F1F5F9]">{entry.note || entry.kind}</p>
                    <p className="text-[10px] text-[#64748B]">{formatShortDate(entry.createdAt)}</p>
                  </div>
                  <div className="shrink-0 text-right num">
                    {entry.deltaGlaci !== 0 && (
                      <p
                        className={`font-bold ${
                          entry.deltaGlaci > 0 ? 'text-[#55FF55]' : 'text-[#FF5555]'
                        }`}
                      >
                        {entry.deltaGlaci > 0 ? '+' : ''}
                        {formatGlaci(entry.deltaGlaci)} G
                      </p>
                    )}
                    {entry.deltaShards !== 0 && (
                      <p className="text-[10px] text-[#55FFFF]">
                        {entry.deltaShards > 0 ? '+' : ''}
                        {entry.deltaShards} Shards
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </McWindow>
      </section>
    </div>
  );
}
