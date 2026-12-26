import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  Coins,
  Compass,
  Crown,
  Flame,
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
  { key: 'ice', name: 'Gheață', color: '#64DFDF', icon: Snowflake, bonus: 1.0 },
  { key: 'aurora', name: 'Auroră', color: '#64FFDA', icon: Sparkles, bonus: 0.92 },
  { key: 'crystal', name: 'Cristal', color: '#FFD580', icon: Crown, bonus: 0.85 },
  { key: 'storm', name: 'Furtună', color: '#818CF8', icon: Zap, bonus: 0.78 },
  { key: 'abyss', name: 'Abis', color: '#D946EF', icon: Flame, bonus: 0.7 },
] as const;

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
      onToast('Profil Actualizat', 'Modificările au fost salvate.', 'success');
    } catch (err) {
      onToast('Profil', getErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Hero HUD */}
      <section className="glass-card p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#64DFDF]/40 bg-gradient-to-br from-[#64DFDF]/20 to-[#818CF8]/20 font-display text-2xl font-extrabold text-[#64DFDF]">
              {user.displayName.slice(0, 2).toUpperCase()}
              <span
                className={`absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-[#071426] ${
                  user.online ? 'bg-[#64FFDA]' : 'bg-slate-500'
                }`}
                title={user.online ? 'Online în Minecraft' : 'Offline în Minecraft'}
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-bold text-white">{user.displayName}</h2>
                {user.clanTag && (
                  <span className="rounded-md border border-[#FFD580]/40 bg-[#FFD580]/10 px-2 py-0.5 text-xs font-bold text-[#FFD580]">
                    [{user.clanTag}]
                  </span>
                )}
                <span className="rounded-full border border-[#64DFDF]/35 bg-[#64DFDF]/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#64DFDF]">
                  {user.role}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                @{user.username} · {user.title || 'Explorator al Nordului'} ·{' '}
                {user.mcUuid ? 'Cont MC Conectat' : 'MC Neconectat'}
              </p>
              <div className="mt-3 max-w-sm">
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#94A3B8] num">
                  <span>Nivel {user.level}</span>
                  <span>
                    {formatGlaci(user.xp)} / {formatGlaci(user.xpNext)} XP ({xpPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#020810]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#64DFDF] via-[#64FFDA] to-[#818CF8]"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleClaimDaily}
              disabled={claimingDaily}
              className="btn-gold"
            >
              <Gift className="h-4 w-4" />
              {claimingDaily ? 'Se revendică...' : `Curierul Nordului (${user.streakDays}z)`}
            </button>

            <button
              type="button"
              onClick={() => setEditOpen((v) => !v)}
              className="btn-ghost"
            >
              <UserPen className="h-4 w-4 text-[#64DFDF]" />
              Profil
            </button>

            <button
              type="button"
              onClick={onNavigateVault}
              className="btn-ghost relative"
            >
              <Package className="h-4 w-4 text-[#64FFDA]" />
              Seif (/claim)
              {readyVaultCount > 0 && (
                <span className="ml-1 rounded-full bg-[#64FFDA] px-1.5 py-0.5 text-[10px] font-bold text-[#020810] num">
                  {readyVaultCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {dailyNextAt && (
          <p className="mt-3 text-xs text-[#64FFDA]">
            Următorul pachet de la Curierul Nordului disponibil în {formatTimeLeft(dailyNextAt)}.
          </p>
        )}

        {editOpen && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-5 grid gap-3 rounded-xl border border-[#64DFDF]/20 bg-[#020810]/60 p-4 sm:grid-cols-3"
          >
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Nume afișat</label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                minLength={2}
                maxLength={24}
                required
                className="input-aurora"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Titlu RPG</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={32}
                placeholder="Vânător de Auroră"
                className="input-aurora"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Biografie</label>
              <input
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={200}
                placeholder="Despre tine..."
                className="input-aurora"
              />
            </div>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setEditOpen(false)} className="btn-ghost">
                Anulează
              </button>
              <button type="submit" disabled={savingProfile} className="btn-aurora">
                {savingProfile ? 'Se salvează...' : 'Salvează Profilul'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="glass-panel p-4">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Putere Legendă</span>
            <Shield className="h-4 w-4 text-[#D946EF]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-white num">
            {formatGlaci(legendPower)}
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Rep: {user.reputation} · Niv. {user.level}</p>
        </div>

        <div className="glass-panel p-4">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Avere Totală</span>
            <Crown className="h-4 w-4 text-[#FFD580]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#FFD580] num">
            {formatGlaci(networth)} G
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Pungă + Banca Nordului</p>
        </div>

        <div className="glass-panel p-4">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Glaci (Pungă)</span>
            <Coins className="h-4 w-4 text-[#64DFDF]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#64DFDF] num">
            {formatGlaci(user.glaci)} G
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Disponibili instant</p>
        </div>

        <div className="glass-panel p-4">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Shards (Evenimente)</span>
            <Sparkles className="h-4 w-4 text-[#64FFDA]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#64FFDA] num">
            {formatGlaci(user.shards)}
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">Jetoane speciale</p>
        </div>

        <div className="glass-panel p-4">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Banca Nordului</span>
            <Landmark className="h-4 w-4 text-[#818CF8]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-white num">
            {loading ? '...' : `${formatGlaci(bank?.balance ?? 0)} G`}
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">
            {bank ? `${bank.tierName} (Tier ${bank.tier})` : 'Se încarcă...'}
          </p>
        </div>
      </section>

      {/* 5-Element Mastery + Quick Actions */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="glass-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Măiestria celor 5 Elemente
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Progresie elementală derivată din nivelul, extractoarele și reputația ta
              </p>
            </div>
            <span className="rounded-full border border-[#64DFDF]/25 bg-[#64DFDF]/10 px-2.5 py-1 text-xs font-semibold text-[#64DFDF] num">
              {extractors.length} Extractoare Active
            </span>
          </div>

          <div className="space-y-3.5">
            {ELEMENTS.map((el, idx) => {
              const Icon = el.icon;
              const masteryLvl = Math.max(
                1,
                Math.min(100, Math.round((user.level * 1.4 + user.reputation * 0.4 + idx * 3) * el.bonus)),
              );
              return (
                <div key={el.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-white">
                      <Icon className="h-4 w-4" style={{ color: el.color }} />
                      {el.name}
                    </span>
                    <span className="num text-[#94A3B8]">
                      Nivel <strong className="text-white">{masteryLvl}</strong> / 100
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#020810]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${masteryLvl}%`, backgroundColor: el.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Minecraft Link & Quick Vault */}
        <div className="space-y-4">
          <div className="glass-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Conectare Minecraft</h3>
              <Link2 className="h-4 w-4 text-[#64DFDF]" />
            </div>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Generează un cod unic valabil 10 minute pentru comanda{' '}
              <span className="font-mono text-[#64DFDF]">/linkweb</span> pe server.
            </p>
            {linkCode ? (
              <div className="mt-3 rounded-xl border border-[#64FFDA]/35 bg-[#64FFDA]/10 p-3 text-center">
                <p className="font-mono text-2xl font-bold tracking-[0.25em] text-[#64FFDA]">
                  {linkCode.code}
                </p>
                <p className="mt-1 text-[11px] text-[#94A3B8]">
                  Expiră în {formatTimeLeft(linkCode.expiresAt)}
                </p>
              </div>
            ) : null}
            <button
              type="button"
              onClick={handleGenerateLinkCode}
              disabled={generatingLink}
              className="btn-ghost mt-3 w-full"
            >
              {generatingLink ? 'Se generează...' : 'Generează Cod /linkweb'}
            </button>
          </div>

          <div className="glass-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Seif Personal</h3>
              <Package className="h-4 w-4 text-[#64FFDA]" />
            </div>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Ai <strong className="text-white num">{readyVaultCount}</strong> pachete gata de
              transfer în inventarul Minecraft.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleClaimVault}
                disabled={claimingVault || readyVaultCount === 0}
                className="btn-aurora flex-1"
              >
                {claimingVault ? 'Se trimite...' : 'Trimite /claim'}
              </button>
              <button type="button" onClick={onNavigateVault} className="btn-ghost">
                Deschide
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Codex Lookup + Notifications + Ledger */}
      <section className="grid gap-6 lg:grid-cols-3">
        {/* Codex */}
        <div className="glass-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#64DFDF]" />
            <h3 className="font-display text-base font-bold text-white">Codex Jucători</h3>
          </div>
          <form onSubmit={handleCodexSearch} className="flex gap-2">
            <input
              value={codexQuery}
              onChange={(e) => setCodexQuery(e.target.value)}
              placeholder="Caută username..."
              className="input-aurora"
            />
            <button type="submit" disabled={codexLoading} className="btn-aurora px-3">
              <Search className="h-4 w-4" />
            </button>
          </form>

          {codexProfile && (
            <div className="mt-4 rounded-xl border border-[#64DFDF]/20 bg-[#020810]/60 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-display text-sm font-bold text-white">
                    {codexProfile.user.displayName}
                    {codexProfile.user.clanTag ? ` [${codexProfile.user.clanTag}]` : ''}
                  </p>
                  <p className="text-[#94A3B8]">
                    @{codexProfile.user.username} · Niv. {codexProfile.user.level} · Rang #
                    {codexProfile.stats.rank}
                  </p>
                </div>
                <span className="rounded-full bg-[#FFD580]/15 px-2 py-0.5 font-mono font-bold text-[#FFD580]">
                  {codexProfile.user.reputation} Rep
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-[#94A3B8]">
                <div>Vânători câștigate: <strong className="text-white num">{codexProfile.stats.huntsWon}</strong></div>
                <div>Licitații câștigate: <strong className="text-white num">{codexProfile.stats.auctionsWon}</strong></div>
                <div>Niv. Extractoare: <strong className="text-white num">{codexProfile.stats.extractorsLevelSum}</strong></div>
                <div>Volum Piață: <strong className="text-white num">{formatGlaci(codexProfile.stats.tradeVolume)} G</strong></div>
              </div>

              {codexProfile.canGiveRep && (
                <div className="mt-3 flex gap-2">
                  <input
                    value={repNote}
                    onChange={(e) => setRepNote(e.target.value)}
                    maxLength={80}
                    placeholder="Mesaj +Rep (opțional)"
                    className="input-aurora py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleGiveRep}
                    disabled={givingRep}
                    className="btn-gold shrink-0 px-3 py-1.5 text-xs"
                  >
                    <HeartHandshake className="h-3.5 w-3.5" />
                    +Rep
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Notifications */}
        <div className="glass-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#FFD580]" />
              <h3 className="font-display text-base font-bold text-white">Notificări</h3>
            </div>
            {unreadCount > 0 && (
              <span className="rounded-full bg-[#FF5E7E]/20 px-2 py-0.5 text-[11px] font-semibold text-[#FF5E7E] num">
                {unreadCount} noi
              </span>
            )}
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {notifications.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">Nu ai notificări recente.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-2.5 text-xs ${
                    n.read
                      ? 'border-white/5 bg-[#020810]/40 text-[#94A3B8]'
                      : 'border-[#64DFDF]/25 bg-[#64DFDF]/5 text-[#F1F5F9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{n.title}</span>
                    <span className="text-[10px] text-[#94A3B8]">{formatShortDate(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#94A3B8]">{n.body}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Ledger */}
        <div className="glass-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-[#64FFDA]" />
            <h3 className="font-display text-base font-bold text-white">Registru Tranzacții</h3>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {ledger.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">Nicio tranzacție înregistrată încă.</p>
            ) : (
              ledger.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-xl border border-white/5 bg-[#020810]/45 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-medium text-white">{entry.note || entry.kind}</p>
                    <p className="text-[10px] text-[#94A3B8]">{formatShortDate(entry.createdAt)}</p>
                  </div>
                  <div className="text-right num shrink-0">
                    {entry.deltaGlaci !== 0 && (
                      <p
                        className={`font-semibold ${
                          entry.deltaGlaci > 0 ? 'text-[#64FFDA]' : 'text-[#FF5E7E]'
                        }`}
                      >
                        {entry.deltaGlaci > 0 ? '+' : ''}
                        {formatGlaci(entry.deltaGlaci)} G
                      </p>
                    )}
                    {entry.deltaShards !== 0 && (
                      <p className="text-[11px] text-[#FFD580]">
                        {entry.deltaShards > 0 ? '+' : ''}
                        {entry.deltaShards} Shards
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
