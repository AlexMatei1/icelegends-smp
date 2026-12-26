import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Cpu,
  Crown,
  Flame,
  Fuel,
  PackageCheck,
  Sparkles,
  Swords,
  Users,
  Vote,
} from 'lucide-react';
import { RarityBadge } from '../components/RarityBadge';
import { RpgDivider, RpgFrame, RpgSectionHeader } from '../components/RpgFrame';
import {
  api,
  formatGlaci,
  formatShortDate,
  formatTimeLeft,
  getErrorMessage,
  liveSocket,
} from '../lib/api';
import type { ArchonCandidate, Extractor, FrostHunt, HuntParty, ServerEvent } from '../types';

type RpgSubTab = 'extractors' | 'hunts' | 'archon' | 'events';

interface RpgPageProps {
  onPurseUpdated: (purseGlaci: number) => void;
  onToast: (title: string, body: string, tone?: 'info' | 'success' | 'error') => void;
}

export function RpgPage({ onPurseUpdated, onToast }: RpgPageProps) {
  const [subTab, setSubTab] = useState<RpgSubTab>('extractors');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Extractors
  const [extractors, setExtractors] = useState<Extractor[]>([]);
  const [extBusyId, setExtBusyId] = useState<string | null>(null);

  // Hunts
  const [hunts, setHunts] = useState<FrostHunt[]>([]);
  const [parties, setParties] = useState<HuntParty[]>([]);
  const [selectedPartyId, setSelectedPartyId] = useState<string>('');
  const [huntBusyCode, setHuntBusyCode] = useState<string | null>(null);

  // Archon
  const [archonCycle, setArchonCycle] = useState<{
    cycleId: string;
    endsAt: string;
    totalVotes: number;
    currentArchon: string;
    candidates: ArchonCandidate[];
  } | null>(null);
  const [votingId, setVotingId] = useState<string | null>(null);

  // Events
  const [events, setEvents] = useState<ServerEvent[]>([]);
  const [rsvpBusyId, setRsvpBusyId] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    if (subTab === 'extractors') {
      void api
        .getExtractors()
        .then((res) => {
          if (active) setExtractors(res.extractors);
        })
        .catch((err) => onToast('Extractoare', getErrorMessage(err), 'error'));
    } else if (subTab === 'hunts') {
      void Promise.all([api.getHunts(), api.getHuntParties()])
        .then(([hRes, pRes]) => {
          if (!active) return;
          setHunts(hRes.hunts);
          setParties(pRes.parties);
        })
        .catch((err) => onToast('Vânătoare', getErrorMessage(err), 'error'));
    } else if (subTab === 'archon') {
      void api
        .getArchon()
        .then((res) => {
          if (active) setArchonCycle(res);
        })
        .catch((err) => onToast('Consiliul de Gheață', getErrorMessage(err), 'error'));
    } else if (subTab === 'events') {
      void api
        .getEvents()
        .then((res) => {
          if (active) setEvents(res.events);
        })
        .catch((err) => onToast('Calendar Sezon', getErrorMessage(err), 'error'));
    }
    return () => {
      active = false;
    };
  }, [subTab, onToast]);

  useEffect(() => {
    return liveSocket.on('event_launched', ({ event }) => {
      setEvents((prev) => [event, ...prev.filter((e) => e.id !== event.id)]);
    });
  }, []);

  async function handleExtractorAction(
    ext: Extractor,
    action: 'collect' | 'collect_sell' | 'refuel' | 'upgrade',
  ) {
    setExtBusyId(ext.id);
    try {
      if (action === 'collect') {
        const res = await api.collectExtractor(ext.id);
        setExtractors((prev) => prev.map((e) => (e.id === ext.id ? res.extractor : e)));
        onToast(
          'Extractor Colectat',
          `+${res.collectedQty}x ${ext.itemName} adăugate în Seiful Personal.`,
          'success',
        );
      } else if (action === 'collect_sell') {
        const col = await api.collectExtractor(ext.id);
        setExtractors((prev) => prev.map((e) => (e.id === ext.id ? col.extractor : e)));
        if (col.collectedQty > 0) {
          const sold = await api.instantSell({
            itemId: ext.itemId,
            quantity: col.collectedQty,
          });
          onPurseUpdated(sold.purseGlaci);
          onToast(
            'Colectat & Vândut Instant',
            `Ai vândut ${col.collectedQty}x ${ext.itemName} pentru +${formatGlaci(sold.earnedGlaci)} G!`,
            'success',
          );
        }
      } else if (action === 'refuel') {
        const res = await api.refuelExtractor(ext.id);
        setExtractors((prev) => prev.map((e) => (e.id === ext.id ? res.extractor : e)));
        onPurseUpdated(res.purseGlaci);
        onToast(
          'Realimentare Reușită',
          `${ext.name} realimentat (-${formatGlaci(res.costGlaci)} G).`,
          'success',
        );
      } else {
        const res = await api.upgradeExtractor(ext.id);
        setExtractors((prev) => prev.map((e) => (e.id === ext.id ? res.extractor : e)));
        onPurseUpdated(res.purseGlaci);
        onToast(
          'Upgrade Extractor',
          `${ext.name} a ajuns la Nivel ${res.extractor.level}!`,
          'success',
        );
      }
    } catch (err) {
      onToast('Extractor', getErrorMessage(err), 'error');
    } finally {
      setExtBusyId(null);
    }
  }

  async function handleStartHunt(hunt: FrostHunt) {
    setHuntBusyCode(hunt.code);
    try {
      const res = await api.startHunt({
        huntCode: hunt.code,
        partyId: selectedPartyId || undefined,
      });
      setHunts((prev) => prev.map((h) => (h.code === res.hunt.code ? res.hunt : h)));
      onPurseUpdated(res.purseGlaci);
      onToast(
        'Contract Pornit',
        `Expediția "${hunt.name}" a început! Vei fi notificat la finalizare.`,
        'success',
      );
    } catch (err) {
      onToast('Contract de Vânătoare', getErrorMessage(err), 'error');
    } finally {
      setHuntBusyCode(null);
    }
  }

  async function handleVoteArchon(candidateId: string) {
    setVotingId(candidateId);
    try {
      const res = await api.voteArchon(candidateId);
      setArchonCycle((prev) => (prev ? { ...prev, candidates: res.candidates } : prev));
      onToast('Vot Înregistrat', 'Sigiliul tău pentru Consiliul de Gheață a fost depus!', 'success');
    } catch (err) {
      onToast('Consiliul de Gheață', getErrorMessage(err), 'error');
    } finally {
      setVotingId(null);
    }
  }

  async function handleToggleRsvp(eventId: string) {
    setRsvpBusyId(eventId);
    try {
      const res = await api.toggleEventRsvp(eventId);
      setEvents((prev) => prev.map((e) => (e.id === res.event.id ? res.event : e)));
      onToast(
        'Calendar Sezon',
        res.event.rsvpedByMe
          ? `Te-ai înscris la ${res.event.title}.`
          : `Ai anulat participarea la ${res.event.title}.`,
        'info',
      );
    } catch (err) {
      onToast('Eveniment', getErrorMessage(err), 'error');
    } finally {
      setRsvpBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <RpgSectionHeader
        eyebrow="Cronică & Expediții"
        title="Sala Eroilor"
        subtitle="Forgerii elementale, contracte de vânătoare, alegerea Archonului și cronica sezonului"
        icon={<Swords className="h-5 w-5" />}
      />

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'extractors', label: 'Extractoare Elementale', icon: Cpu },
            { id: 'hunts', label: 'Contracte & Party', icon: Swords },
            { id: 'archon', label: 'Consiliul de Gheață', icon: Crown },
            { id: 'events', label: 'Calendar Sezon', icon: Calendar },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={active ? 'rpg-subtab-active' : 'rpg-subtab'}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. EXTRACTOARE ELEMENTALE */}
      {subTab === 'extractors' && (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {extractors.map((ext) => {
            const storagePct = Math.min(
              100,
              Math.round((ext.storedQty / Math.max(1, ext.maxStorage)) * 100),
            );
            const fuelPct = Math.min(
              100,
              Math.round((ext.fuelSecondsRemaining / Math.max(1, ext.maxFuelSeconds)) * 100),
            );
            const busy = extBusyId === ext.id;
            return (
              <RpgFrame key={ext.id} className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#7CC6FE]">
                      Slot #{ext.slotIndex}
                    </span>
                    <h3 className="mt-0.5 font-display text-lg font-bold tracking-wide text-[#EAE6DC]">
                      {ext.name}
                    </h3>
                    <p className="text-xs text-[#9EA8B8]">
                      Extrage <strong className="text-[#EAE6DC]">{ext.itemName}</strong> ·{' '}
                      <span className="font-semibold text-[#62C79D] num">{ext.ratePerHour}/h</span>
                    </p>
                  </div>
                  <span className="shrink-0 rounded-[2px] border border-[#D4AF37]/55 bg-[#2A2210] px-2.5 py-0.5 font-display text-[11px] font-bold tracking-wider text-[#F3D58D] num">
                    Niv. {ext.level}
                  </span>
                </div>

                <RpgDivider />

                <div className="space-y-3 text-xs">
                  <div>
                    <div className="mb-1.5 flex justify-between num">
                      <span className="font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#9EA8B8]">
                        Depozit
                      </span>
                      <span className="font-semibold text-[#EAE6DC]">
                        {ext.storedQty} / {ext.maxStorage}
                      </span>
                    </div>
                    <div className="rpg-bar-track">
                      <div
                        className="rpg-bar-frost h-full transition-all duration-300"
                        style={{ width: `${storagePct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex justify-between num">
                      <span className="font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#9EA8B8]">
                        Combustibil
                      </span>
                      <span
                        className={`font-semibold ${
                          fuelPct < 20 ? 'text-[#E36875]' : 'text-[#F3D58D]'
                        }`}
                      >
                        {Math.floor(ext.fuelSecondsRemaining / 3600)}h{' '}
                        {Math.floor((ext.fuelSecondsRemaining % 3600) / 60)}m
                      </span>
                    </div>
                    <div className="rpg-bar-track">
                      <div
                        className={`h-full transition-all duration-300 ${
                          fuelPct < 20 ? 'rpg-bar-crimson' : 'rpg-bar-gold'
                        }`}
                        style={{ width: `${fuelPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy || ext.storedQty <= 0}
                    onClick={() => handleExtractorAction(ext, 'collect')}
                    className="rpg-btn-frost py-2 text-[11px]"
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    Colectează
                  </button>
                  <button
                    type="button"
                    disabled={busy || ext.storedQty <= 0}
                    onClick={() => handleExtractorAction(ext, 'collect_sell')}
                    className="rpg-btn-gold py-2 text-[11px]"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    Vinde
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleExtractorAction(ext, 'refuel')}
                    className="rpg-btn-iron py-2 text-[10px]"
                  >
                    <Fuel className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Fuel ({formatGlaci(ext.fuelCostPerRefill)} G)
                  </button>
                  <button
                    type="button"
                    disabled={busy || ext.upgradeCost === null}
                    onClick={() => handleExtractorAction(ext, 'upgrade')}
                    className="rpg-btn-iron py-2 text-[10px]"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5 text-[#7CC6FE]" />
                    {ext.upgradeCost !== null
                      ? `Up (${formatGlaci(ext.upgradeCost)} G)`
                      : 'Max'}
                  </button>
                </div>
              </RpgFrame>
            );
          })}
        </div>
      )}

      {/* 2. CONTRACTE DE VÂNĂTOARE & PARTY FINDER */}
      {subTab === 'hunts' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
            {hunts.map((hunt) => {
              const active = hunt.activeRun;
              return (
                <RpgFrame
                  key={hunt.id}
                  tone={active ? 'frost' : hunt.tier === 't4' ? 'violet' : 'slate'}
                  ornate={hunt.tier === 't4' || Boolean(active)}
                  className="flex flex-col justify-between gap-4 p-5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-[2px] border border-[#9B6BCE]/60 bg-[#251A36] px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-[0.14em] text-[#DFC4FA]">
                        {hunt.tier}
                      </span>
                      <span className="text-[11px] text-[#9EA8B8] num">
                        Niv. recom. <strong className="text-[#EAE6DC]">{hunt.recommendedLevel}</strong>
                      </span>
                    </div>
                    <h3 className="mt-2.5 font-display text-lg font-bold tracking-wide text-[#EAE6DC]">
                      {hunt.name}
                    </h3>

                    <div className="rpg-panel-recessed mt-3 grid grid-cols-2 divide-x divide-[#D4AF37]/15 p-3 text-xs num">
                      <div className="pr-2.5">
                        <p className="font-display text-[9px] font-bold uppercase tracking-[0.12em] text-[#9EA8B8]">
                          Pradă Estimată
                        </p>
                        <p className="mt-0.5 font-bold text-[#F3D58D]">
                          {formatGlaci(hunt.minRewardGlaci)}–{formatGlaci(hunt.maxRewardGlaci)} G
                        </p>
                      </div>
                      <div className="pl-2.5">
                        <p className="font-display text-[9px] font-bold uppercase tracking-[0.12em] text-[#9EA8B8]">
                          XP / Durată
                        </p>
                        <p className="mt-0.5 font-bold text-[#62C79D]">
                          +{hunt.rewardXp} XP · {Math.round(hunt.durationSeconds / 60)}m
                        </p>
                      </div>
                    </div>

                    <div className="mt-3.5 space-y-2">
                      <p className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]/80">
                        Posibil Loot
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {hunt.lootPreview.map((lp) => (
                          <span
                            key={lp.itemId}
                            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#2A3447] bg-[#0A0E16]/85 px-2 py-1 text-[11px]"
                          >
                            <span className="text-[#EAE6DC]">{lp.itemName}</span>
                            <RarityBadge rarity={lp.rarity} />
                            <span className="text-[#9EA8B8] num">{lp.dropPct}%</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {active ? (
                    <div className="flex items-center justify-between rounded-[2px] border border-[#7CC6FE]/45 bg-[#132539] px-3.5 py-2.5 text-xs">
                      <span className="flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-[#CBE8FF]">
                        <Flame className="h-4 w-4 text-[#D4AF37] rune-pulse" />
                        În curs ({active.outcome})
                      </span>
                      <span className="font-mono font-bold text-[#F3D58D] num">
                        {formatTimeLeft(active.completesAt, nowMs)}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={huntBusyCode === hunt.code}
                      onClick={() => handleStartHunt(hunt)}
                      className="rpg-btn-gold w-full py-2.5 text-xs"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      {huntBusyCode === hunt.code
                        ? 'Se pregătește...'
                        : `Pornește (${formatGlaci(hunt.entryCostGlaci)} G)`}
                    </button>
                  )}
                </RpgFrame>
              );
            })}
          </div>

          {/* Party Finder Tavern Board */}
          <RpgFrame tone="parchment" className="h-fit space-y-3.5 p-5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-[#F3D58D]">
                Masa Expedițiilor
              </h3>
            </div>
            <RpgDivider />
            <p className="text-xs leading-relaxed text-[#E6D5B8]/85">
              Alătură-te unei cete de vânători înainte de a porni un contract.
            </p>
            <div className="space-y-2.5">
              {parties.map((p) => {
                const selected = selectedPartyId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPartyId(selected ? '' : p.id)}
                    className={`w-full rounded-[2px] border p-3 text-left text-xs transition ${
                      selected
                        ? 'border-[#D4AF37] bg-[#2D2312] shadow-[inset_3px_0_0_#D4AF37]'
                        : 'border-[#BFA36F]/25 bg-[#140F0A]/70 hover:border-[#D4AF37]/55'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#EAE6DC]">Lider: {p.leaderUsername}</span>
                      <span className="font-mono font-bold text-[#F3D58D] num">
                        {p.members.length}/{p.maxSize}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#BFA36F]">
                      Contract: {p.huntCode} · {p.status}
                    </p>
                  </button>
                );
              })}
              {parties.length === 0 && (
                <p className="py-4 text-center text-xs text-[#BFA36F]/80">
                  Nicio ceată deschisă acum. Poți porni contractele solo!
                </p>
              )}
            </div>
          </RpgFrame>
        </div>
      )}

      {/* 3. CONSILIUL DE GHEAȚĂ (ARCHON VOTING) */}
      {subTab === 'archon' && archonCycle && (
        <div className="space-y-5">
          <RpgFrame ornate tone="gold" className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div>
              <span className="font-display text-[10px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
                Ciclu Electoral · {archonCycle.cycleId}
              </span>
              <h3 className="mt-1 font-display text-2xl font-bold tracking-wide text-[#EAE6DC]">
                Archon Activ: <span className="text-[#F3D58D]">{archonCycle.currentArchon}</span>
              </h3>
              <p className="mt-1 text-xs text-[#9EA8B8]">
                Voturi pecetluite:{' '}
                <strong className="font-mono text-[#EAE6DC] num">{archonCycle.totalVotes}</strong>
              </p>
            </div>
            <div className="rpg-panel-recessed flex items-center gap-2.5 px-4 py-2.5 text-xs">
              <Clock className="h-4 w-4 text-[#D4AF37]" />
              <div>
                <p className="font-display text-[9px] uppercase tracking-[0.14em] text-[#9EA8B8]">
                  Închidere Urne
                </p>
                <p className="font-mono font-bold text-[#F3D58D] num">
                  {formatTimeLeft(archonCycle.endsAt, nowMs)}
                </p>
              </div>
            </div>
          </RpgFrame>

          <div className="grid gap-4 md:grid-cols-2">
            {archonCycle.candidates.map((cand) => (
              <RpgFrame
                key={cand.id}
                tone={cand.votedByMe ? 'gold' : 'slate'}
                ornate={cand.votedByMe}
                className="space-y-3.5 p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-display text-lg font-bold tracking-wide text-[#EAE6DC]">
                      {cand.name}
                    </h4>
                    <p className="font-display text-[11px] uppercase tracking-[0.12em] text-[#7CC6FE]">
                      {cand.title}
                    </p>
                  </div>
                  <span className="rounded-[2px] border border-[#D4AF37]/50 bg-[#2A2210] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F3D58D] num">
                    {cand.votePct.toFixed(1)}%
                  </span>
                </div>

                <div className="rpg-panel-recessed p-3">
                  <p className="flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-[#F3D58D]">
                    <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                    {cand.perkTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#9EA8B8]">
                    {cand.perkDescription}
                  </p>
                </div>

                <div className="rpg-bar-track">
                  <div
                    className="rpg-bar-gold h-full transition-all duration-500"
                    style={{ width: `${Math.min(100, cand.votePct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-[#9EA8B8] num">{cand.votes} voturi</span>
                  <button
                    type="button"
                    disabled={cand.votedByMe || votingId !== null}
                    onClick={() => handleVoteArchon(cand.id)}
                    className={
                      cand.votedByMe
                        ? 'rpg-btn-iron border-[#3FA37A]/55 text-[#7BD9B2]'
                        : 'rpg-btn-gold text-xs'
                    }
                  >
                    {cand.votedByMe ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Votat
                      </>
                    ) : (
                      <>
                        <Vote className="h-3.5 w-3.5" />
                        {votingId === cand.id ? 'Se sigilează...' : 'Depune Votul'}
                      </>
                    )}
                  </button>
                </div>
              </RpgFrame>
            ))}
          </div>
        </div>
      )}

      {/* 4. CALENDAR SEZON & RSVP */}
      {subTab === 'events' && (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((ev) => (
            <RpgFrame
              key={ev.id}
              tone={ev.status === 'live' ? 'gold' : ev.status === 'scheduled' ? 'frost' : 'slate'}
              ornate={ev.status === 'live'}
              className="space-y-3.5 p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-[2px] border px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-[0.12em] ${
                        ev.status === 'live'
                          ? 'border-[#3FA37A]/60 bg-[#132922] text-[#7BD9B2]'
                          : ev.status === 'scheduled'
                            ? 'border-[#D4AF37]/55 bg-[#2A2210] text-[#F3D58D]'
                            : 'border-[#525E73]/50 bg-[#19202D] text-[#9EA8B8]'
                      }`}
                    >
                      {ev.status === 'live'
                        ? 'LIVE ACUM'
                        : ev.status === 'scheduled'
                          ? 'PROGRAMAT'
                          : 'ÎNCHEIAT'}
                    </span>
                    <span className="rounded-[2px] border border-[#9B6BCE]/60 bg-[#251A36] px-2 py-0.5 font-mono text-[11px] font-bold text-[#DFC4FA] num">
                      {ev.multiplier}x
                    </span>
                  </div>
                  <h4 className="mt-2.5 font-display text-lg font-bold tracking-wide text-[#EAE6DC]">
                    {ev.title}
                  </h4>
                </div>
                <span className="rounded-[2px] border border-[#2A3447] bg-[#0A0E16] px-2 py-1 font-mono text-[11px] text-[#9EA8B8] num">
                  {ev.rsvpCount} RSVP
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[#9EA8B8]">{ev.description}</p>

              <RpgDivider />

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9EA8B8]">
                <span className="num">
                  {formatShortDate(ev.startsAt)} → {formatShortDate(ev.endsAt)}
                </span>
                {ev.status !== 'ended' && (
                  <button
                    type="button"
                    disabled={rsvpBusyId === ev.id}
                    onClick={() => handleToggleRsvp(ev.id)}
                    className={
                      ev.rsvpedByMe ? 'rpg-btn-gold py-1.5 text-[11px]' : 'rpg-btn-iron py-1.5'
                    }
                  >
                    {ev.rsvpedByMe ? 'Înscris (RSVP)' : 'Confirmă RSVP'}
                  </button>
                )}
              </div>
            </RpgFrame>
          ))}
          {events.length === 0 && (
            <RpgFrame className="p-10 text-center text-sm text-[#6B7689] md:col-span-2">
              Nu există evenimente programate în cronica actuală.
            </RpgFrame>
          )}
        </div>
      )}
    </div>
  );
}
