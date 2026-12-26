import { useEffect, useState } from 'react';
import { Cpu, Crown, Calendar, Flame, Swords } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface Extractor {
  id: number;
  element: string;
  resource_name: string;
  tier: number;
  stored: number;
  maxStorage: number;
  boosted: boolean;
  upgradeCost: number;
}

interface Archon {
  id: string;
  name: string;
  title: string;
  element: string;
  perks: string[];
  votes: number;
  isActive: boolean;
}

interface ServerEvent {
  id: number;
  title: string;
  description: string;
  category: string;
  active: number;
  rsvp_count: number;
}

export function RpgPage({ onRefreshUser, onToast }: { onRefreshUser: () => void; onToast: (msg: string) => void }) {
  const [extractors, setExtractors] = useState<Extractor[]>([]);
  const [archons, setArchons] = useState<Archon[]>([]);
  const [events, setEvents] = useState<ServerEvent[]>([]);

  async function load() {
    const [ex, ar, ev] = await Promise.all([
      apiFetch<{ extractors: Extractor[] }>('/api/extractors'),
      apiFetch<{ candidates: Archon[] }>('/api/archon'),
      apiFetch<{ events: ServerEvent[] }>('/api/events'),
    ]);
    setExtractors(ex.extractors);
    setArchons(ar.candidates);
    setEvents(ev.events);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function extAction(id: number, action: 'collect' | 'refuel' | 'upgrade', sellInstant = false) {
    try {
      await apiFetch(`/api/extractors/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ sellInstant }),
      });
      onToast(action === 'collect' ? 'Resurse colectate!' : action === 'refuel' ? 'Esență alimentată (+25% 24h)!' : 'Extractor upgradat!');
      await load();
      onRefreshUser();
    } catch (e) {
      onToast((e as Error).message);
    }
  }

  async function voteArchon(candidateId: string) {
    try {
      const r = await apiFetch<{ votedFor?: string; message?: string }>('/api/archon/vote', {
        method: 'POST',
        body: JSON.stringify({ candidateId }),
      });
      onToast(r.message || `Ai votat pentru ${r.votedFor}!`);
      await load();
    } catch (e) {
      onToast((e as Error).message);
    }
  }

  async function startHunt(bossType: string) {
    try {
      await apiFetch('/api/hunts/start', { method: 'POST', body: JSON.stringify({ bossType, tier: 1 }) });
      onToast('Contract de Vânătoare activat! Urmărește progresul în joc.');
    } catch (e) {
      onToast((e as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      {/* Extractoare Elementale */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
          <Cpu className="h-5 w-5 text-[#64DFDF]" /> Extractoare Elementale (Offline & Live)
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {extractors.map((ext) => (
            <div key={ext.id} className="ice-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase text-[#64DFDF]">Tier {ext.tier} · {ext.element}</span>
                  <h3 className="font-display text-base font-bold text-white">{ext.resource_name}</h3>
                </div>
                {ext.boosted && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                    <Flame className="h-3 w-3" /> +25% Esență
                  </span>
                )}
              </div>
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-xs text-slate-400">
                  <span>Stoc produs</span>
                  <span className="text-white">{ext.stored} / {ext.maxStorage}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-[#64DFDF]" style={{ width: `${Math.min(100, (ext.stored / ext.maxStorage) * 100)}%` }} />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => extAction(ext.id, 'collect', false)} className="ice-btn-primary text-xs">În Seif</button>
                <button onClick={() => extAction(ext.id, 'collect', true)} className="ice-btn-ghost text-xs text-[#64FFDA]">Vinde Instant</button>
                <button onClick={() => extAction(ext.id, 'refuel')} className="ice-btn-ghost text-xs">Esență (300c)</button>
                <button onClick={() => extAction(ext.id, 'upgrade')} className="ice-btn-ghost text-xs text-[#FFD580]">Upgrade ({ext.upgradeCost}c)</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Contracte de Vânătoare */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
          <Swords className="h-5 w-5 text-rose-400" /> Contracte de Vânătoare (Frost Hunts)
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['frost_guardian', 'Gardianul de Gheață', '600 coins · 150 XP'],
            ['ash_king', 'Regele Cenușii', '1.100 coins · 260 XP'],
            ['end_shadow', 'Umbra End-ului', '1.600 coins · 380 XP'],
            ['polar_colossus', 'Colosul Polar (Raid)', '3.500 coins · 800 XP'],
          ].map(([id, title, reward]) => (
            <div key={id} className="ice-card flex flex-col justify-between p-4">
              <div>
                <h3 className="font-display font-bold text-white">{title}</h3>
                <p className="mt-1 text-xs text-[#FFD580]">{reward}</p>
              </div>
              <button onClick={() => startHunt(id)} className="ice-btn-ghost mt-3 w-full text-xs">
                Acceptă Contract
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Consiliul de Gheață — Alegeri Arhonte */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
          <Crown className="h-5 w-5 text-[#FFD580]" /> Consiliul de Gheață — Alegeri Arhonte
        </h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {archons.map((a) => (
            <div key={a.id} className={`ice-card flex flex-col justify-between p-4 ${a.isActive ? 'border-[#FFD580]/50' : ''}`}>
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-[#64DFDF]">{a.element}</span>
                  <span className="text-xs font-bold text-[#FFD580]">{a.votes} voturi</span>
                </div>
                <h3 className="mt-1 font-display text-base font-bold text-white">{a.name}</h3>
                <p className="text-xs text-slate-400">{a.title}</p>
                <ul className="mt-3 space-y-1 text-xs text-slate-300">
                  {a.perks.map((p) => <li key={p}>• {p}</li>)}
                </ul>
              </div>
              <button onClick={() => voteArchon(a.id)} className="ice-btn-primary mt-4 w-full text-xs">
                Votează {a.name}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Calendar Sezon */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
          <Calendar className="h-5 w-5 text-purple-400" /> Calendarul Sezonului
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {events.map((ev) => (
            <div key={ev.id} className="ice-card flex items-center justify-between p-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display font-bold text-white">{ev.title}</h3>
                  {ev.active === 1 && <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">LIVE</span>}
                </div>
                <p className="mt-1 text-xs text-slate-400">{ev.description}</p>
              </div>
              <button
                onClick={async () => {
                  await apiFetch(`/api/events/${ev.id}/rsvp`, { method: 'POST' });
                  onToast(`Te-ai înscris la ${ev.title}!`);
                  load();
                }}
                className="ice-btn-ghost shrink-0 text-xs"
              >
                RSVP ({ev.rsvp_count})
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
