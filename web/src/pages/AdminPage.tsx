import { useEffect, useState } from 'react';
import { Rocket, Terminal, Inbox, Activity } from 'lucide-react';
import { apiFetch, connectLiveWs } from '../lib/api';

interface Overview {
  rconConnected: boolean;
  stats: { total_accounts: number; online_players: number; total_purse: number; total_bank: number };
  openTickets: number;
  activeAuctions: number;
  activeWars: number;
}

interface TicketRow {
  id: number;
  type: string;
  author_name: string;
  subject: string;
  body: string;
  status: string;
}

export function AdminPage({ onToast }: { onToast: (msg: string) => void }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [cmd, setCmd] = useState('');
  const [consoleLines, setConsoleLines] = useState<string[]>(['[Admin Command Center] Gata de execuție RCON.']);
  const [wsRef, setWsRef] = useState<WebSocket | null>(null);

  async function load() {
    const [ov, tk] = await Promise.all([
      apiFetch<Overview>('/api/admin/overview'),
      apiFetch<{ tickets: TicketRow[] }>('/api/admin/tickets'),
    ]);
    setOverview(ov);
    setTickets(tk.tickets);
  }

  useEffect(() => {
    load().catch(() => {});
    const ws = connectLiveWs((msg) => {
      if (msg.type === 'console_out' || msg.type === 'console_error') {
        setConsoleLines((prev) => [...prev.slice(-150), msg.text || '']);
      }
    });
    setWsRef(ws);
    return () => ws.close();
  }, []);

  async function launchEvent(preset: string) {
    try {
      const r = await apiFetch<{ title: string }>('/api/admin/events/launch', {
        method: 'POST',
        body: JSON.stringify({ preset }),
      });
      onToast(`Eveniment lansat: ${r.title}!`);
      await load();
    } catch (e) {
      onToast((e as Error).message);
    }
  }

  async function reviewTicket(id: number, status: 'approved' | 'rejected') {
    try {
      await apiFetch(`/api/admin/tickets/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      onToast(`Tichet #${id} marcat ${status}.`);
      await load();
    } catch (e) {
      onToast((e as Error).message);
    }
  }

  function sendConsole(e: React.FormEvent) {
    e.preventDefault();
    if (!cmd.trim() || !wsRef) return;
    wsRef.send(JSON.stringify({ type: 'console_cmd', cmd: cmd.trim() }));
    setCmd('');
  }

  return (
    <div className="space-y-6">
      {overview && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="ice-card p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400"><Activity className="h-4 w-4 text-[#64DFDF]" /> RCON Bridge</div>
            <div className={`mt-1 font-display text-xl font-bold ${overview.rconConnected ? 'text-emerald-400' : 'text-amber-300'}`}>
              {overview.rconConnected ? 'CONECTAT' : 'MOD STANDALONE'}
            </div>
          </div>
          <div className="ice-card p-4">
            <div className="text-xs text-slate-400">Conturi / Online</div>
            <div className="mt-1 font-display text-xl font-bold text-white">
              {overview.stats.total_accounts} <span className="text-sm text-[#64DFDF]">({overview.stats.online_players || 0} online)</span>
            </div>
          </div>
          <div className="ice-card p-4">
            <div className="text-xs text-slate-400">Economie Totală</div>
            <div className="mt-1 font-display text-xl font-bold text-[#FFD580]">
              {(overview.stats.total_purse + overview.stats.total_bank).toLocaleString('ro-RO')} coins
            </div>
          </div>
          <div className="ice-card p-4">
            <div className="text-xs text-slate-400">Tichete Deschise</div>
            <div className="mt-1 font-display text-xl font-bold text-rose-400">{overview.openTickets}</div>
          </div>
        </div>
      )}

      {/* 1-Click Event Launcher */}
      <div className="ice-card p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
          <Rocket className="h-4 w-4 text-[#FFD580]" /> Lansator de Evenimente (1-Click)
        </h2>
        <div className="flex flex-wrap gap-2">
          {[
            ['mining_fiesta', '⛏️ Febra Mineritului'],
            ['double_xp', '✨ 2× XP Elemente'],
            ['polar_auction', '🌌 Licitația Nopții Polare'],
            ['world_boss', '👹 Spawn Colosul Polar'],
            ['wandering_merchant', '🧳 Negustorul Rătăcitor'],
          ].map(([key, label]) => (
            <button key={key} onClick={() => launchEvent(key)} className="ice-btn-ghost text-xs">
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Live RCON Console */}
        <div className="ice-card p-5">
          <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
            <Terminal className="h-4 w-4 text-[#64DFDF]" /> Consolă RCON Live (Auditată)
          </h2>
          <div className="h-56 overflow-y-auto rounded-xl bg-black/60 p-3 font-mono text-xs text-emerald-300">
            {consoleLines.map((l, i) => <div key={i} className="whitespace-pre-wrap">{l}</div>)}
          </div>
          <form onSubmit={sendConsole} className="mt-3 flex gap-2">
            <input className="ice-input font-mono text-xs" placeholder="ex: list, tps, broadcast Salut!" value={cmd} onChange={(e) => setCmd(e.target.value)} />
            <button type="submit" className="ice-btn-primary text-xs">Execută</button>
          </form>
        </div>

        {/* Unified Moderation Inbox */}
        <div className="ice-card p-5">
          <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
            <Inbox className="h-4 w-4 text-rose-400" /> Inbox Moderare (Appeals / Reports / Staff)
          </h2>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {tickets.length === 0 ? (
              <p className="text-xs text-slate-500">Niciun tichet în așteptare.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="rounded-xl bg-black/35 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{t.author_name} · <span className="uppercase text-[#64DFDF]">{t.type}</span></span>
                    <span className="text-slate-400">{t.status}</span>
                  </div>
                  <div className="mt-1 font-semibold text-slate-200">{t.subject}</div>
                  <p className="mt-0.5 text-slate-400">{t.body}</p>
                  {t.status === 'pending' && (
                    <div className="mt-2 flex gap-2">
                      <button onClick={() => reviewTicket(t.id, 'approved')} className="rounded-lg bg-emerald-500/20 px-2.5 py-1 font-bold text-emerald-300">Aprobă</button>
                      <button onClick={() => reviewTicket(t.id, 'rejected')} className="rounded-lg bg-rose-500/20 px-2.5 py-1 font-bold text-rose-300">Respinge</button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
