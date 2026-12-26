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
      onToast('Vot Înregistrat', 'Votul tău pentru Consiliul de Gheață a fost salvat!', 'success');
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
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                active
                  ? 'border border-[#64DFDF]/50 bg-[#64DFDF]/15 text-[#64DFDF] shadow-aurora'
                  : 'border border-white/10 bg-[#071426]/60 text-[#94A3B8] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. EXTRACTOARE ELEMENTALE */}
      {subTab === 'extractors' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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
              <div key={ext.id} className="glass-card p-5 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-mono uppercase text-[#64DFDF]">
                      Slot #{ext.slotIndex}
                    </span>
                    <h3 className="font-display text-lg font-bold text-white">{ext.name}</h3>
                    <p className="text-xs text-[#94A3B8]">
                      Produce <strong className="text-white">{ext.itemName}</strong> ·{' '}
                      <span className="num text-[#64FFDA]">{ext.ratePerHour}/h</span>
                    </p>
                  </div>
                  <span className="rounded-full border border-[#FFD580]/40 bg-[#FFD580]/10 px-2.5 py-0.5 text-xs font-bold text-[#FFD580] num">
                    Niv. {ext.level}
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="mb-1 flex justify-between num">
                      <span className="text-[#94A3B8]">Depozit</span>
                      <span className="text-white">
                        {ext.storedQty} / {ext.maxStorage}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#020810]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#64DFDF] to-[#64FFDA]"
                        style={{ width: `${storagePct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between num">
                      <span className="text-[#94A3B8]">Combustibil</span>
                      <span className={fuelPct < 20 ? 'text-[#FF5E7E]' : 'text-[#FFD580]'}>
                        {Math.floor(ext.fuelSecondsRemaining / 3600)}h{' '}
                        {Math.floor((ext.fuelSecondsRemaining % 3600) / 60)}m
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#020810]">
                      <div
                        className={`h-full rounded-full ${
                          fuelPct < 20 ? 'bg-[#FF5E7E]' : 'bg-[#FFD580]'
                        }`}
                        style={{ width: `${fuelPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy || ext.storedQty <= 0}
                    onClick={() => handleExtractorAction(ext, 'collect')}
                    className="btn-aurora text-xs py-2"
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    Colectează
                  </button>
                  <button
                    type="button"
                    disabled={busy || ext.storedQty <= 0}
                    onClick={() => handleExtractorAction(ext, 'collect_sell')}
                    className="btn-gold text-xs py-2"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    Vinde Instant
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleExtractorAction(ext, 'refuel')}
                    className="btn-ghost text-xs py-2"
                  >
                    <Fuel className="h-3.5 w-3.5 text-[#FFD580]" />
                    Fuel ({formatGlaci(ext.fuelCostPerRefill)} G)
                  </button>
                  <button
                    type="button"
                    disabled={busy || ext.upgradeCost === null}
                    onClick={() => handleExtractorAction(ext, 'upgrade')}
                    className="btn-ghost text-xs py-2"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5 text-[#64DFDF]" />
                    {ext.upgradeCost !== null
                      ? `Up (${formatGlaci(ext.upgradeCost)} G)`
                      : 'Nivel Maxim'}
                  </button>
                </div>
              </div>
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
                <div key={hunt.id} className="glass-card p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-md border border-[#D946EF]/40 bg-[#D946EF]/15 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-[#F0ABFC]">
                        {hunt.tier}
                      </span>
                      <span className="text-xs text-[#94A3B8] num">
                        Niv. recomandat {hunt.recommendedLevel}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold text-white">{hunt.name}</h3>

                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#020810]/60 p-3 text-xs num">
                      <div>
                        <p className="text-[#94A3B8]">Recompensă</p>
                        <p className="font-semibold text-[#FFD580]">
                          {formatGlaci(hunt.minRewardGlaci)}–{formatGlaci(hunt.maxRewardGlaci)} G
                        </p>
                      </div>
                      <div>
                        <p className="text-[#94A3B8]">XP / Durată</p>
                        <p className="font-semibold text-[#64FFDA]">
                          +{hunt.rewardXp} XP · {Math.round(hunt.durationSeconds / 60)}m
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Posibil Loot
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {hunt.lootPreview.map((lp) => (
                          <span
                            key={lp.itemId}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#020810]/60 px-2 py-1 text-[11px]"
                          >
                            <span className="text-white">{lp.itemName}</span>
                            <RarityBadge rarity={lp.rarity} />
                            <span className="text-[#94A3B8] num">{lp.dropPct}%</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {active ? (
                    <div className="rounded-xl border border-[#64DFDF]/35 bg-[#64DFDF]/10 px-3.5 py-2.5 text-xs flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold text-[#64DFDF]">
                        <Flame className="h-4 w-4 animate-pulse" />
                        În desfășurare ({active.outcome})
                      </span>
                      <span className="font-mono text-white">
                        {formatTimeLeft(active.completesAt, nowMs)}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={huntBusyCode === hunt.code}
                      onClick={() => handleStartHunt(hunt)}
                      className="btn-aurora w-full"
                    >
                      <Swords className="h-4 w-4" />
                      {huntBusyCode === hunt.code
                        ? 'Se pornește...'
                        : `Pornește (${formatGlaci(hunt.entryCostGlaci)} G)`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Party Finder */}
          <div className="glass-card p-5 h-fit space-y-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#64DFDF]" />
              <h3 className="font-display text-base font-bold text-white">Party Finder</h3>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Selectează un party activ pentru a porni vânătoarea în echipă.
            </p>
            <div className="space-y-2">
              {parties.map((p) => {
                const selected = selectedPartyId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPartyId(selected ? '' : p.id)}
                    className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                      selected
                        ? 'border-[#64FFDA] bg-[#64FFDA]/10'
                        : 'border-white/10 bg-[#020810]/60 hover:border-[#64DFDF]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">Lider: {p.leaderUsername}</span>
                      <span className="num text-[#64DFDF]">
                        {p.members.length}/{p.maxSize}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#94A3B8]">
                      Contract: {p.huntCode} · {p.status}
                    </p>
                  </button>
                );
              })}
              {parties.length === 0 && (
                <p className="text-xs text-[#94A3B8]">
                  Niciun party deschis acum. Poți porni contractele solo!
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. CONSILIUL DE GHEAȚĂ (ARCHON VOTING) */}
      {subTab === 'archon' && archonCycle && (
        <div className="space-y-5">
          <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-mono text-[#64DFDF]">
                Ciclu {archonCycle.cycleId}
              </span>
              <h3 className="font-display text-xl font-bold text-white">
                Archon Activ: <span className="text-[#FFD580]">{archonCycle.currentArchon}</span>
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Total voturi exprimate:{' '}
                <strong className="text-white num">{archonCycle.totalVotes}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[#64DFDF]/25 bg-[#020810]/60 px-4 py-2 text-xs">
              <Clock className="h-4 w-4 text-[#64DFDF]" />
              <span>Închidere urne: {formatTimeLeft(archonCycle.endsAt, nowMs)}</span>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {archonCycle.candidates.map((cand) => (
              <div
                key={cand.id}
                className={`glass-card p-5 space-y-3 ${
                  cand.votedByMe ? 'border-[#64FFDA]/60' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-display text-lg font-bold text-white">{cand.name}</h4>
                    <p className="text-xs text-[#64DFDF]">{cand.title}</p>
                  </div>
                  <span className="rounded-full bg-[#FFD580]/15 px-2.5 py-0.5 text-xs font-bold text-[#FFD580] num">
                    {cand.votePct.toFixed(1)}%
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#020810]/55 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#64FFDA]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {cand.perkTitle}
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">{cand.perkDescription}</p>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-[#020810]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#64DFDF] to-[#FFD580]"
                    style={{ width: `${Math.min(100, cand.votePct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-[#94A3B8] num">{cand.votes} voturi</span>
                  <button
                    type="button"
                    disabled={cand.votedByMe || votingId !== null}
                    onClick={() => handleVoteArchon(cand.id)}
                    className={cand.votedByMe ? 'btn-ghost text-[#64FFDA]' : 'btn-aurora'}
                  >
                    {cand.votedByMe ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Votat
                      </>
                    ) : (
                      <>
                        <Vote className="h-4 w-4" />
                        {votingId === cand.id ? 'Se votează...' : 'Votează'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. CALENDAR SEZON & RSVP */}
      {subTab === 'events' && (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((ev) => (
            <div key={ev.id} className="glass-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        ev.status === 'live'
                          ? 'bg-[#64FFDA]/20 text-[#64FFDA]'
                          : ev.status === 'scheduled'
                            ? 'bg-[#FFD580]/20 text-[#FFD580]'
                            : 'bg-slate-600/30 text-slate-300'
                      }`}
                    >
                      {ev.status === 'live'
                        ? 'LIVE ACUM'
                        : ev.status === 'scheduled'
                          ? 'PROGRAMAT'
                          : 'ÎNCHEIAT'}
                    </span>
                    <span className="rounded-full border border-[#D946EF]/40 bg-[#D946EF]/15 px-2 py-0.5 text-[11px] font-bold text-[#F0ABFC] num">
                      {ev.multiplier}x
                    </span>
                  </div>
                  <h4 className="mt-2 font-display text-lg font-bold text-white">{ev.title}</h4>
                </div>
                <span className="text-xs text-[#94A3B8] num">{ev.rsvpCount} RSVP</span>
              </div>

              <p className="text-xs text-[#94A3B8]">{ev.description}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#94A3B8]">
                <span>
                  {formatShortDate(ev.startsAt)} → {formatShortDate(ev.endsAt)}
                </span>
                {ev.status !== 'ended' && (
                  <button
                    type="button"
                    disabled={rsvpBusyId === ev.id}
                    onClick={() => handleToggleRsvp(ev.id)}
                    className={ev.rsvpedByMe ? 'btn-gold text-xs py-1.5' : 'btn-ghost text-xs py-1.5'}
                  >
                    {ev.rsvpedByMe ? 'Înscris (RSVP)' : 'Confirmă RSVP'}
                  </button>
                )}
              </div>
            </div>
          ))}
          {events.length === 0 && (
            <div className="glass-panel p-8 text-center text-sm text-[#94A3B8] md:col-span-2">
              Nu există evenimente programate momentan.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
