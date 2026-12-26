import { useEffect, useState } from 'react';
import { MessageSquare, Shield, Crosshair, Trophy, Send } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface ChatMsg {
  id: number;
  sender_name: string;
  source: string;
  message: string;
}

interface ClanRow {
  id: number;
  name: string;
  tag: string;
  owner_name: string;
  level: number;
  member_count: number;
}

interface BountyRow {
  id: number;
  target_name: string;
  placer_name: string;
  amount: number;
}

interface LeaderRow {
  id: number;
  username: string;
  title: string;
  total_wealth: number;
  legend_xp: number;
  online: number;
}

export function CommunityPage({ onRefreshUser, onToast }: { onRefreshUser: () => void; onToast: (msg: string) => void }) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [clans, setClans] = useState<ClanRow[]>([]);
  const [bounties, setBounties] = useState<BountyRow[]>([]);
  const [leaders, setLeaders] = useState<LeaderRow[]>([]);
  const [chatText, setChatText] = useState('');
  const [bountyTarget, setBountyTarget] = useState('');
  const [bountyAmt, setBountyAmt] = useState('250');

  async function load() {
    const [ch, cl, bn, lb] = await Promise.all([
      apiFetch<{ messages: ChatMsg[] }>('/api/chat'),
      apiFetch<{ clans: ClanRow[] }>('/api/clans'),
      apiFetch<{ bounties: BountyRow[] }>('/api/bounties'),
      apiFetch<{ leaderboard: LeaderRow[] }>('/api/leaderboard'),
    ]);
    setMessages(ch.messages);
    setClans(cl.clans);
    setBounties(bn.bounties);
    setLeaders(lb.leaderboard);
  }

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim()) return;
    try {
      await apiFetch('/api/chat', { method: 'POST', body: JSON.stringify({ message: chatText, source: 'web' }) });
      setChatText('');
      await load();
    } catch (err) {
      onToast((err as Error).message);
    }
  }

  async function placeBounty(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/bounties', {
        method: 'POST',
        body: JSON.stringify({ targetName: bountyTarget, amount: parseInt(bountyAmt, 10) || 100 }),
      });
      setBountyTarget('');
      onToast('Recompensă plasată pe Bounty Board!');
      await load();
      onRefreshUser();
    } catch (err) {
      onToast((err as Error).message);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Live Chat */}
      <div className="ice-card flex flex-col p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
          <MessageSquare className="h-4 w-4 text-[#64DFDF]" /> Chat Live (Web / iPhone ↔ Minecraft)
        </h2>
        <div className="h-64 space-y-2 overflow-y-auto rounded-xl bg-black/35 p-3 text-xs">
          {messages.length === 0 ? (
            <p className="text-slate-500">Niciun mesaj încă. Trimite primul mesaj către server!</p>
          ) : (
            messages.map((m) => (
              <div key={m.id}>
                <span className="mr-1.5 rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                  {m.source.toUpperCase()}
                </span>
                <span className="font-semibold text-white">{m.sender_name}:</span>{' '}
                <span className="text-slate-300">{m.message}</span>
              </div>
            ))
          )}
        </div>
        <form onSubmit={sendChat} className="mt-3 flex gap-2">
          <input className="ice-input" placeholder="Scrie pe chat-ul serverului..." value={chatText} onChange={(e) => setChatText(e.target.value)} />
          <button type="submit" className="ice-btn-primary"><Send className="h-4 w-4" /></button>
        </form>
      </div>

      {/* Bounty Board */}
      <div className="ice-card p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
          <Crosshair className="h-4 w-4 text-rose-400" /> Bounty Board
        </h2>
        <form onSubmit={placeBounty} className="mb-4 flex gap-2">
          <input className="ice-input" placeholder="Username țintă" value={bountyTarget} onChange={(e) => setBountyTarget(e.target.value)} required />
          <input className="ice-input w-28" type="number" min={100} value={bountyAmt} onChange={(e) => setBountyAmt(e.target.value)} required />
          <button type="submit" className="ice-btn-primary shrink-0">Plasează</button>
        </form>
        <div className="space-y-2">
          {bounties.length === 0 ? (
            <p className="text-xs text-slate-500">Nicio recompensă activă momentan.</p>
          ) : (
            bounties.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-xs">
                <span><strong className="text-rose-300">{b.target_name}</strong> <span className="text-slate-400">de la {b.placer_name}</span></span>
                <span className="font-bold text-[#FFD580]">{b.amount} coins</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Leaderboard */}
      <div className="ice-card p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
          <Trophy className="h-4 w-4 text-[#FFD580]" /> Top Avere (Networth)
        </h2>
        <div className="space-y-2">
          {leaders.map((l, idx) => (
            <div key={l.id} className="flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-5 font-display font-bold text-[#64DFDF]">#{idx + 1}</span>
                <span className="font-semibold text-white">{l.username}</span>
                <span className="text-slate-500">{l.title}</span>
              </div>
              <span className="font-bold text-[#FFD580]">{l.total_wealth.toLocaleString('ro-RO')} coins</span>
            </div>
          ))}
        </div>
      </div>

      {/* Clanuri */}
      <div className="ice-card p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
          <Shield className="h-4 w-4 text-[#64DFDF]" /> Clanuri (Ghilde)
        </h2>
        <div className="space-y-2">
          {clans.length === 0 ? (
            <p className="text-xs text-slate-500">Niciun clan creat încă.</p>
          ) : (
            clans.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-xs">
                <div>
                  <span className="mr-2 rounded bg-cyan-500/20 px-1.5 py-0.5 font-display font-bold text-[#64DFDF]">[{c.tag}]</span>
                  <strong className="text-white">{c.name}</strong>
                  <span className="ml-2 text-slate-400">Lv.{c.level} · {c.member_count} membri</span>
                </div>
                <button
                  onClick={async () => {
                    try {
                      await apiFetch(`/api/clans/${c.id}/join`, { method: 'POST' });
                      onToast(`Te-ai alăturat clanului ${c.name}!`);
                      load();
                    } catch (e) {
                      onToast((e as Error).message);
                    }
                  }}
                  className="ice-btn-ghost px-2.5 py-1 text-[11px]"
                >
                  Intră
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
