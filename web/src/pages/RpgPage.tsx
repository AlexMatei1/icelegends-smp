import { useEffect, useState } from 'react';
import { ArrowUpCircle, Calendar, CheckCircle2, Clock, Flame, Fuel, PackageCheck, Users, Vote } from 'lucide-react';
import {
  McCoinIcon,
  McCrownIcon,
  McCrystalIcon,
  McFurnaceIcon,
  McItemIcon,
  McScrollIcon,
  McSwordIcon,
} from '../components/McIcons';
import { RarityBadge } from '../components/RarityBadge';
import { McDivider, McWindow, McWindowHeader } from '../components/RpgFrame';
import {
  api,
  formatGlaci,
  formatShortDate,
  formatTimeLeft,
  getErrorMessage,
  liveSocket,
} from '../lib/api';
import type { ArchonCandidate, Extractor, FrostHunt, HuntParty, ServerEvent } from '../types';

export type RpgSubTab = 'extractors' | 'hunts' | 'archon' | 'events';

interface RpgPageProps {
  initialSubTab?: RpgSubTab;
  onPurseUpdated: (purseGlaci: number) => void;
  onToast: (title: string, body: string, tone?: 'info' | 'success' | 'error') => void;
}

export function RpgPage({ initialSubTab = 'extractors', onPurseUpdated, onToast }: RpgPageProps) {
  const [subTab, setSubTab] = useState<RpgSubTab>(initialSubTab);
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
    setSubTab(initialSubTab);
  }, [initialSubTab]);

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
          `+${res.collectedQty}x ${ext.itemName} adăugate în Seif.`,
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
            'Colectat & Vândut',
            `${col.collectedQty}x ${ext.itemName} pentru +${formatGlaci(sold.earnedGlaci)} G!`,
            'success',
          );
        }
      } else if (action === 'refuel') {
        const res = await api.refuelExtractor(ext.id);
        setExtractors((prev) => prev.map((e) => (e.id === ext.id ? res.extractor : e)));
        onPurseUpdated(res.purseGlaci);
        onToast(
          'Realimentat',
          `${ext.name} realimentat (-${formatGlaci(res.costGlaci)} G).`,
          'success',
        );
      } else {
        const res = await api.upgradeExtractor(ext.id);
        setExtractors((prev) => prev.map((e) => (e.id === ext.id ? res.extractor : e)));
        onPurseUpdated(res.purseGlaci);
        onToast('Upgrade Reușit', `${ext.name} a ajuns la Lv.${res.extractor.level}!`, 'success');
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
      onToast('Expediție Pornită', `"${hunt.name}" a început!`, 'success');
    } catch (err) {
      onToast('Vânătoare', getErrorMessage(err), 'error');
    } finally {
      setHuntBusyCode(null);
    }
  }

  async function handleVoteArchon(candidateId: string) {
    setVotingId(candidateId);
    try {
      const res = await api.voteArchon(candidateId);
      setArchonCycle((prev) => (prev ? { ...prev, candidates: res.candidates } : prev));
      onToast('Vot Depus', 'Votul tău pentru Consiliul de Gheață a fost înregistrat!', 'success');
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
          ? `Înscris la ${res.event.title}.`
          : `Ai anulat RSVP la ${res.event.title}.`,
        'info',
      );
    } catch (err) {
      onToast('Eveniment', getErrorMessage(err), 'error');
    } finally {
      setRsvpBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <McWindowHeader
        badge="Progresie RPG"
        title="Forja Extractoarelor & Arena"
        subtitle="Furnaluri elementale, contracte de vânătoare boss, alegerea Archonului și evenimente"
        icon={<McSwordIcon className="h-7 w-7" />}
        accent="gold"
      />

      {/* Creative Inventory Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'extractors', label: 'Extractoare', icon: <McFurnaceIcon className="h-4 w-4" /> },
            { id: 'hunts', label: 'Vânătoare & Party', icon: <McSwordIcon className="h-4 w-4" /> },
            { id: 'archon', label: 'Archon', icon: <McCrownIcon className="h-4 w-4" /> },
            { id: 'events', label: 'Evenimente', icon: <Calendar className="h-4 w-4 text-[#55FFFF]" /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={
              subTab === tab.id
                ? tab.id === 'archon'
                  ? 'mc-tab-active-gold'
                  : 'mc-tab-active'
                : 'mc-tab'
            }
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. EXTRACTOARE ELEMENTALE (Furnace GUI style) */}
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
              <McWindow key={ext.id} className="space-y-3.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="mc-slot flex h-12 w-12 shrink-0 items-center justify-center">
                      <McFurnaceIcon className="h-8 w-8" />
                    </div>
                    <div>
                      <span className="font-pixel text-[9px] text-[#55FFFF]">
                        FURNAL #{ext.slotIndex}
                      </span>
                      <h3 className="font-pixel text-xs font-bold text-white mc-text-shadow-sm">
                        {ext.name}
                      </h3>
                      <p className="text-[11px] text-[#94A3B8]">
                        {ext.itemName} · <strong className="text-[#55FF55] num">{ext.ratePerHour}/h</strong>
                      </p>
                    </div>
                  </div>
                  <span className="border-2 border-[#FFAA00] bg-[#291E08] px-2 py-0.5 font-pixel text-[10px] font-bold text-[#FFFF55]">
                    Lv.{ext.level}
                  </span>
                </div>

                {/* Classic Furnace Input -> Arrow -> Output Slots */}
                <div className="mc-panel-inset flex items-center justify-between gap-2 p-2.5">
                  <div className="mc-slot flex h-11 w-11 flex-col items-center justify-center" title="Combustibil">
                    <Flame className={`h-5 w-5 ${fuelPct < 20 ? 'text-[#FF5555]' : 'text-[#FB923C]'}`} />
                    <span className="font-pixel text-[7px] text-[#94A3B8]">{fuelPct}%</span>
                  </div>
                  <span className="font-pixel text-sm text-[#55FFFF]">▶</span>
                  <div className="flex-1 space-y-2 text-[11px]">
                    <div>
                      <div className="mb-0.5 flex justify-between num">
                        <span className="font-pixel text-[8px] text-[#94A3B8]">DEPOZIT</span>
                        <span className="text-white font-bold">
                          {ext.storedQty}/{ext.maxStorage}
                        </span>
                      </div>
                      <div className="mc-bar-track h-2.5">
                        <div className="h-full bg-[#38BDF8]" style={{ width: `${storagePct}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="mb-0.5 flex justify-between num">
                        <span className="font-pixel text-[8px] text-[#94A3B8]">COMBUSTIBIL</span>
                        <span className={fuelPct < 20 ? 'text-[#FF5555]' : 'text-[#FFFF55]'}>
                          {Math.floor(ext.fuelSecondsRemaining / 3600)}h{' '}
                          {Math.floor((ext.fuelSecondsRemaining % 3600) / 60)}m
                        </span>
                      </div>
                      <div className="mc-bar-track h-2.5">
                        <div
                          className="h-full"
                          style={{
                            width: `${fuelPct}%`,
                            backgroundColor: fuelPct < 20 ? '#EF4444' : '#F97316',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                  <span className="font-pixel text-sm text-[#55FF55]">▶</span>
                  <div className="mc-slot flex h-11 w-11 items-center justify-center" title={ext.itemName}>
                    <McItemIcon itemId={ext.itemId} className="h-7 w-7" />
                    <span className="mc-stack-count absolute bottom-0 right-0.5 text-[#FFFF55]">
                      {ext.storedQty}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy || ext.storedQty <= 0}
                    onClick={() => handleExtractorAction(ext, 'collect')}
                    className="mc-btn-ice py-2 text-[10px]"
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    Colectează
                  </button>
                  <button
                    type="button"
                    disabled={busy || ext.storedQty <= 0}
                    onClick={() => handleExtractorAction(ext, 'collect_sell')}
                    className="mc-btn-gold py-2 text-[10px]"
                  >
                    <McCoinIcon className="h-3.5 w-3.5" />
                    Vinde
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleExtractorAction(ext, 'refuel')}
                    className="mc-btn py-2 text-[9px]"
                  >
                    <Fuel className="h-3.5 w-3.5 text-[#FB923C]" />
                    Fuel ({formatGlaci(ext.fuelCostPerRefill)}G)
                  </button>
                  <button
                    type="button"
                    disabled={busy || ext.upgradeCost === null}
                    onClick={() => handleExtractorAction(ext, 'upgrade')}
                    className="mc-btn py-2 text-[9px]"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5 text-[#55FFFF]" />
                    {ext.upgradeCost !== null ? `Up (${formatGlaci(ext.upgradeCost)}G)` : 'MAX'}
                  </button>
                </div>
              </McWindow>
            );
          })}
          {extractors.length === 0 && (
            <McWindow className="p-10 text-center text-xs text-[#64748B] md:col-span-2 xl:col-span-3">
              Nu ai extractoare active momentan.
            </McWindow>
          )}
        </div>
      )}

      {/* 2. CONTRACTE DE VÂNĂTOARE & PARTY FINDER */}
      {subTab === 'hunts' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
            {hunts.map((hunt) => {
              const active = hunt.activeRun;
              return (
                <McWindow
                  key={hunt.id}
                  tone={active ? 'frost' : hunt.tier === 't4' ? 'purple' : 'slate'}
                  className="flex flex-col justify-between gap-3.5 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="border-2 border-[#A855F7] bg-[#241233] px-2 py-0.5 font-pixel text-[10px] font-bold uppercase text-[#FF55FF]">
                        {hunt.tier}
                      </span>
                      <span className="font-pixel text-[10px] text-[#94A3B8]">
                        Rec. <strong className="text-white">Lv.{hunt.recommendedLevel}</strong>
                      </span>
                    </div>
                    <h3 className="mt-2 font-pixel text-sm font-bold text-white mc-text-shadow-sm">
                      {hunt.name}
                    </h3>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs num">
                      <div className="mc-slot p-2">
                        <p className="font-pixel text-[8px] text-[#94A3B8]">PRADĂ</p>
                        <p className="mt-0.5 font-bold text-[#FFFF55]">
                          {formatGlaci(hunt.minRewardGlaci)}–{formatGlaci(hunt.maxRewardGlaci)} G
                        </p>
                      </div>
                      <div className="mc-slot p-2">
                        <p className="font-pixel text-[8px] text-[#94A3B8]">XP / DURATĂ</p>
                        <p className="mt-0.5 font-bold text-[#7FFF00]">
                          +{hunt.rewardXp} · {Math.round(hunt.durationSeconds / 60)}m
                        </p>
                      </div>
                    </div>

                    <div className="mt-3">
                      <p className="mb-1.5 font-pixel text-[9px] text-[#FFAA00]">POSIBIL LOOT</p>
                      <div className="flex flex-wrap gap-1.5">
                        {hunt.lootPreview.map((lp) => (
                          <div
                            key={lp.itemId}
                            className="mc-slot flex items-center gap-1.5 px-2 py-1 text-[10px]"
                          >
                            <McItemIcon itemId={lp.itemId} className="h-4 w-4" />
                            <span className="text-white">{lp.itemName}</span>
                            <RarityBadge rarity={lp.rarity} />
                            <span className="font-mono text-[#94A3B8] num">{lp.dropPct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {active ? (
                    <div className="flex items-center justify-between border-2 border-[#55FFFF] bg-[#102433] px-3 py-2 text-xs">
                      <span className="flex items-center gap-1.5 font-pixel text-[10px] text-[#55FFFF] mc-pulse">
                        <Flame className="h-4 w-4 text-[#FFAA00]" />
                        În curs ({active.outcome})
                      </span>
                      <span className="font-mono font-bold text-[#FFFF55] num">
                        {formatTimeLeft(active.completesAt, nowMs)}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={huntBusyCode === hunt.code}
                      onClick={() => handleStartHunt(hunt)}
                      className="mc-btn-gold w-full py-2.5 text-[10px]"
                    >
                      <McSwordIcon className="h-4 w-4" />
                      {huntBusyCode === hunt.code
                        ? 'Se pregătește...'
                        : `Pornește (${formatGlaci(hunt.entryCostGlaci)} G)`}
                    </button>
                  )}
                </McWindow>
              );
            })}
          </div>

          {/* Wooden Tavern Party Board */}
          <McWindow tone="wood" className="h-fit space-y-3 p-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#FFFF55]" />
              <h3 className="font-pixel text-xs font-bold uppercase text-white mc-text-shadow-sm">
                Tabla de Party
              </h3>
            </div>
            <McDivider />
            <p className="text-xs text-[#FDE68A]/85">
              Selectează o ceată activă înainte să pornești un contract boss.
            </p>
            <div className="space-y-2">
              {parties.map((p) => {
                const selected = selectedPartyId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPartyId(selected ? '' : p.id)}
                    className={`w-full border-2 p-2.5 text-left text-xs ${
                      selected
                        ? 'border-[#FFFF55] bg-[#4A3219]'
                        : 'border-[#1A1008] bg-[#24180F] hover:border-[#CA8A04]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-pixel text-[10px] text-white">
                        {p.leaderUsername}
                      </span>
                      <span className="font-pixel text-[10px] text-[#FFFF55]">
                        {p.members.length}/{p.maxSize}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#FDE68A]/75">
                      {p.huntCode} · {p.status}
                    </p>
                  </button>
                );
              })}
              {parties.length === 0 && (
                <p className="mc-panel-inset py-4 text-center text-xs text-[#94A3B8]">
                  Nicio ceată deschisă acum.
                </p>
              )}
            </div>
          </McWindow>
        </div>
      )}

      {/* 3. CONSILIUL DE GHEAȚĂ (ARCHON) */}
      {subTab === 'archon' && archonCycle && (
        <div className="space-y-4">
          <McWindow tone="gold" className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <div className="mc-slot flex h-12 w-12 items-center justify-center">
                <McCrownIcon className="h-8 w-8" />
              </div>
              <div>
                <p className="font-pixel text-[9px] uppercase text-[#FFAA00]">
                  Alegeri · {archonCycle.cycleId}
                </p>
                <h3 className="font-pixel text-base font-bold text-white mc-text-shadow-sm">
                  Archon: <span className="text-[#FFFF55]">{archonCycle.currentArchon}</span>
                </h3>
                <p className="text-xs text-[#CBD5E1] num">
                  Total voturi: <strong className="text-white">{archonCycle.totalVotes}</strong>
                </p>
              </div>
            </div>
            <div className="mc-panel-inset flex items-center gap-2 px-3 py-2 text-xs">
              <Clock className="h-4 w-4 text-[#FFAA00]" />
              <div>
                <p className="font-pixel text-[8px] text-[#94A3B8]">ÎNCHIDERE URNE</p>
                <p className="font-mono font-bold text-[#FFFF55] num">
                  {formatTimeLeft(archonCycle.endsAt, nowMs)}
                </p>
              </div>
            </div>
          </McWindow>

          <div className="grid gap-4 md:grid-cols-2">
            {archonCycle.candidates.map((cand) => (
              <McWindow key={cand.id} tone={cand.votedByMe ? 'gold' : 'slate'} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-pixel text-sm font-bold text-white mc-text-shadow-sm">
                      {cand.name}
                    </h4>
                    <p className="font-pixel text-[9px] uppercase text-[#55FFFF]">{cand.title}</p>
                  </div>
                  <span className="border-2 border-[#FFAA00] bg-[#291E08] px-2 py-0.5 font-pixel text-[10px] font-bold text-[#FFFF55]">
                    {cand.votePct.toFixed(1)}%
                  </span>
                </div>

                <div className="mc-tooltip p-3">
                  <p className="flex items-center gap-1.5 font-pixel text-[10px] font-bold text-[#FFFF55]">
                    <McCrystalIcon className="h-4 w-4" />
                    {cand.perkTitle}
                  </p>
                  <p className="mt-1 text-xs text-[#CBD5E1]">{cand.perkDescription}</p>
                </div>

                <div className="mc-bar-track h-3">
                  <div
                    className="h-full bg-[#FACC15]"
                    style={{ width: `${Math.min(100, cand.votePct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-[#94A3B8] num">{cand.votes} voturi</span>
                  <button
                    type="button"
                    disabled={cand.votedByMe || votingId !== null}
                    onClick={() => handleVoteArchon(cand.id)}
                    className={cand.votedByMe ? 'mc-btn-green text-[10px]' : 'mc-btn-gold text-[10px]'}
                  >
                    {cand.votedByMe ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Votat
                      </>
                    ) : (
                      <>
                        <Vote className="h-3.5 w-3.5" />
                        {votingId === cand.id ? '...' : 'Votează'}
                      </>
                    )}
                  </button>
                </div>
              </McWindow>
            ))}
          </div>
        </div>
      )}

      {/* 4. CALENDAR SEZON & RSVP */}
      {subTab === 'events' && (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((ev) => (
            <McWindow
              key={ev.id}
              tone={ev.status === 'live' ? 'gold' : ev.status === 'scheduled' ? 'frost' : 'slate'}
              className="space-y-3 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`border-2 px-2 py-0.5 font-pixel text-[9px] font-bold uppercase ${
                        ev.status === 'live'
                          ? 'border-[#22C55E] bg-[#0F2A1A] text-[#55FF55]'
                          : ev.status === 'scheduled'
                            ? 'border-[#FFAA00] bg-[#291E08] text-[#FFFF55]'
                            : 'border-[#475569] bg-[#1A1F2B] text-[#94A3B8]'
                      }`}
                    >
                      {ev.status === 'live' ? 'LIVE ACUM' : ev.status === 'scheduled' ? 'PROGRAMAT' : 'ÎNCHEIAT'}
                    </span>
                    <span className="border-2 border-[#A855F7] bg-[#241233] px-1.5 py-0.5 font-pixel text-[10px] font-bold text-[#FF55FF]">
                      {ev.multiplier}x
                    </span>
                  </div>
                  <h4 className="mt-2 font-pixel text-sm font-bold text-white mc-text-shadow-sm">
                    {ev.title}
                  </h4>
                </div>
                <span className="mc-slot flex items-center gap-1 px-2 py-1 font-pixel text-[10px] text-[#CBD5E1]">
                  <McScrollIcon className="h-3.5 w-3.5" />
                  {ev.rsvpCount}
                </span>
              </div>

              <p className="text-xs text-[#CBD5E1]">{ev.description}</p>
              <McDivider />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                <span className="num">
                  {formatShortDate(ev.startsAt)} → {formatShortDate(ev.endsAt)}
                </span>
                {ev.status !== 'ended' && (
                  <button
                    type="button"
                    disabled={rsvpBusyId === ev.id}
                    onClick={() => handleToggleRsvp(ev.id)}
                    className={ev.rsvpedByMe ? 'mc-btn-green py-1.5 text-[10px]' : 'mc-btn-ice py-1.5 text-[10px]'}
                  >
                    {ev.rsvpedByMe ? 'Înscris ✓' : 'RSVP'}
                  </button>
                )}
              </div>
            </McWindow>
          ))}
          {events.length === 0 && (
            <McWindow className="p-10 text-center text-xs text-[#64748B] md:col-span-2">
              Nu există evenimente active sau programate.
            </McWindow>
          )}
        </div>
      )}
    </div>
  );
}
