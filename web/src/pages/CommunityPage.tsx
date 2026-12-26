import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Crosshair,
  Flag,
  LifeBuoy,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  Shield,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  api,
  formatGlaci,
  formatShortDate,
  formatTimeLeft,
  getErrorMessage,
  hasMinRole,
  liveSocket,
} from '../lib/api';
import type {
  Announcement,
  Bounty,
  ChatChannel,
  ChatMessage,
  Clan,
  LeaderboardEntry,
  TicketCategory,
  UserSummary,
  War,
} from '../types';

type CommunitySubTab = 'chat' | 'bounties' | 'clans' | 'wars' | 'leaderboard';

interface CommunityPageProps {
  user: UserSummary;
  onUserUpdated: (user: UserSummary) => void;
  onToast: (title: string, body: string, tone?: 'info' | 'success' | 'error') => void;
}

export function CommunityPage({ user, onUserUpdated, onToast }: CommunityPageProps) {
  const [subTab, setSubTab] = useState<CommunitySubTab>('chat');

  // Chat
  const [channel, setChannel] = useState<ChatChannel>('global');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Bounties
  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [bountyTarget, setBountyTarget] = useState('');
  const [bountyReward, setBountyReward] = useState('1000');
  const [bountyReason, setBountyReason] = useState('');
  const [creatingBounty, setCreatingBounty] = useState(false);

  // Clans
  const [clans, setClans] = useState<Clan[]>([]);
  const [clanSearch, setClanSearch] = useState('');
  const [newClanName, setNewClanName] = useState('');
  const [newClanTag, setNewClanTag] = useState('');
  const [newClanDesc, setNewClanDesc] = useState('');
  const [clanBusy, setClanBusy] = useState(false);

  // Wars
  const [wars, setWars] = useState<War[]>([]);
  const [warDefenderId, setWarDefenderId] = useState('');
  const [warWager, setWarWager] = useState('5000');
  const [warBusy, setWarBusy] = useState(false);

  // Leaderboard & Announcements & Ticket
  const [metric, setMetric] = useState<'glaci' | 'level' | 'reputation' | 'hunts'>('glaci');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [ticketCat, setTicketCat] = useState<TicketCategory>('bug');
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketTarget, setTicketTarget] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Load Chat
  useEffect(() => {
    if (subTab !== 'chat') return;
    let active = true;
    void api
      .getChat(channel, 60)
      .then((res) => {
        if (active) setMessages(res.messages);
      })
      .catch((err) => onToast('Chat', getErrorMessage(err), 'error'));
    return () => {
      active = false;
    };
  }, [subTab, channel, onToast]);

  // Live WS Chat
  useEffect(() => {
    return liveSocket.on('chat_message', (msg) => {
      if (msg.channel !== channel) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev.slice(-99), msg]));
    });
  }, [channel]);

  useEffect(() => {
    if (subTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, subTab]);

  // Load other tabs
  useEffect(() => {
    let active = true;
    if (subTab === 'bounties') {
      void api
        .getBounties('open')
        .then((res) => {
          if (active) setBounties(res.bounties);
        })
        .catch((err) => onToast('Bounty Board', getErrorMessage(err), 'error'));
    } else if (subTab === 'clans') {
      void api
        .getClans(clanSearch)
        .then((res) => {
          if (active) setClans(res.clans);
        })
        .catch((err) => onToast('Clanuri', getErrorMessage(err), 'error'));
    } else if (subTab === 'wars') {
      void Promise.all([api.getWars(), api.getClans()])
        .then(([wRes, cRes]) => {
          if (!active) return;
          setWars(wRes.wars);
          setClans(cRes.clans);
        })
        .catch((err) => onToast('Războaie', getErrorMessage(err), 'error'));
    } else if (subTab === 'leaderboard') {
      void Promise.all([api.getLeaderboard(metric, 50), api.getAnnouncements(10)])
        .then(([lRes, aRes]) => {
          if (!active) return;
          setLeaderboard(lRes.entries);
          setAnnouncements(aRes.announcements);
        })
        .catch((err) => onToast('Clasament', getErrorMessage(err), 'error'));
    }
    return () => {
      active = false;
    };
  }, [subTab, clanSearch, metric, onToast]);

  async function handleSendChat(e: FormEvent) {
    e.preventDefault();
    const content = chatInput.trim();
    if (!content) return;
    setSendingChat(true);
    try {
      const res = await api.sendChat({ channel, content });
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message],
      );
      setChatInput('');
    } catch (err) {
      onToast('Chat', getErrorMessage(err), 'error');
    } finally {
      setSendingChat(false);
    }
  }

  async function handleCreateBounty(e: FormEvent) {
    e.preventDefault();
    setCreatingBounty(true);
    try {
      const res = await api.createBounty({
        targetUsername: bountyTarget.trim(),
        rewardGlaci: Math.max(500, Math.floor(Number(bountyReward) || 500)),
        reason: bountyReason.trim(),
      });
      setBounties((prev) => [res.bounty, ...prev]);
      onUserUpdated({ ...user, glaci: res.purseGlaci });
      setBountyTarget('');
      setBountyReason('');
      onToast('Bounty Plasat', `Recompensă activă pe ${res.bounty.targetUsername}!`, 'success');
    } catch (err) {
      onToast('Bounty', getErrorMessage(err), 'error');
    } finally {
      setCreatingBounty(false);
    }
  }

  async function handleCreateClan(e: FormEvent) {
    e.preventDefault();
    setClanBusy(true);
    try {
      const res = await api.createClan({
        name: newClanName.trim(),
        tag: newClanTag.trim().toUpperCase(),
        description: newClanDesc.trim() || undefined,
      });
      setClans((prev) => [res.clan, ...prev]);
      onUserUpdated({
        ...user,
        glaci: res.purseGlaci,
        clanId: res.clan.id,
        clanTag: res.clan.tag,
      });
      setNewClanName('');
      setNewClanTag('');
      setNewClanDesc('');
      onToast('Clan Creat', `Clanul [${res.clan.tag}] ${res.clan.name} a fost fondat!`, 'success');
    } catch (err) {
      onToast('Clan', getErrorMessage(err), 'error');
    } finally {
      setClanBusy(false);
    }
  }

  async function handleJoinClan(clan: Clan) {
    setClanBusy(true);
    try {
      const res = await api.joinClan(clan.id);
      setClans((prev) => prev.map((c) => (c.id === res.clan.id ? res.clan : c)));
      onUserUpdated({ ...user, clanId: res.clan.id, clanTag: res.clan.tag });
      onToast('Clan', `Te-ai alăturat clanului [${res.clan.tag}]!`, 'success');
    } catch (err) {
      onToast('Clan', getErrorMessage(err), 'error');
    } finally {
      setClanBusy(false);
    }
  }

  async function handleLeaveClan() {
    setClanBusy(true);
    try {
      await api.leaveClan();
      onUserUpdated({ ...user, clanId: null, clanTag: null });
      const refreshed = await api.getClans(clanSearch);
      setClans(refreshed.clans);
      onToast('Clan', 'Ai părăsit clanul.', 'info');
    } catch (err) {
      onToast('Clan', getErrorMessage(err), 'error');
    } finally {
      setClanBusy(false);
    }
  }

  async function handleDeclareWar(e: FormEvent) {
    e.preventDefault();
    if (!warDefenderId) return;
    setWarBusy(true);
    try {
      const res = await api.declareWar({
        defenderClanId: warDefenderId,
        wagerGlaci: Math.max(1000, Math.floor(Number(warWager) || 1000)),
      });
      setWars((prev) => [res.war, ...prev]);
      onToast('Război Declarat', `Provocare trimisă către [${res.war.defenderTag}]!`, 'success');
    } catch (err) {
      onToast('Război', getErrorMessage(err), 'error');
    } finally {
      setWarBusy(false);
    }
  }

  async function handleAcceptWar(warId: string) {
    setWarBusy(true);
    try {
      const res = await api.acceptWar(warId);
      setWars((prev) => prev.map((w) => (w.id === res.war.id ? res.war : w)));
      onToast('Război Activ', 'Lupta dintre clanuri a început!', 'success');
    } catch (err) {
      onToast('Război', getErrorMessage(err), 'error');
    } finally {
      setWarBusy(false);
    }
  }

  async function handleSubmitTicket(e: FormEvent) {
    e.preventDefault();
    setSubmittingTicket(true);
    try {
      await api.createTicket({
        category: ticketCat,
        subject: ticketSubj.trim(),
        description: ticketDesc.trim(),
        targetUsername: ticketTarget.trim() || undefined,
      });
      setTicketOpen(false);
      setTicketSubj('');
      setTicketDesc('');
      setTicketTarget('');
      onToast('Tichet Trimis', 'Echipa staff a primit solicitarea ta.', 'success');
    } catch (err) {
      onToast('Tichet', getErrorMessage(err), 'error');
    } finally {
      setSubmittingTicket(false);
    }
  }

  const canStaffChat = hasMinRole(user.role, 'helper');

  return (
    <div className="space-y-6">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'chat', label: 'Chat Live', icon: MessageSquare },
              { id: 'bounties', label: 'Bounty Board', icon: Crosshair },
              { id: 'clans', label: 'Clanuri', icon: Shield },
              { id: 'wars', label: 'Războaie', icon: Swords },
              { id: 'leaderboard', label: 'Top Clasament', icon: Trophy },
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

        <button type="button" onClick={() => setTicketOpen((v) => !v)} className="btn-ghost">
          <LifeBuoy className="h-4 w-4 text-[#FFD580]" />
          Tichet Suport / Raport
        </button>
      </div>

      {ticketOpen && (
        <form onSubmit={handleSubmitTicket} className="glass-card p-5 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[#94A3B8]">Categorie</label>
            <select
              value={ticketCat}
              onChange={(e) => setTicketCat(e.target.value as TicketCategory)}
              className="input-aurora"
            >
              <option value="bug">Bug</option>
              <option value="report">Raport Jucător</option>
              <option value="appeal">Contestație</option>
              <option value="economy">Economie</option>
              <option value="other">Altele</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#94A3B8]">Jucător vizat (opțional)</label>
            <input
              value={ticketTarget}
              onChange={(e) => setTicketTarget(e.target.value)}
              placeholder="Username..."
              className="input-aurora"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[#94A3B8]">Subiect (4–80 caractere)</label>
            <input
              required
              minLength={4}
              maxLength={80}
              value={ticketSubj}
              onChange={(e) => setTicketSubj(e.target.value)}
              className="input-aurora"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-[#94A3B8]">Descriere (10–1000 caractere)</label>
            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={3}
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              className="input-aurora"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setTicketOpen(false)} className="btn-ghost">
              Închide
            </button>
            <button type="submit" disabled={submittingTicket} className="btn-aurora">
              {submittingTicket ? 'Se trimite...' : 'Trimite Tichet'}
            </button>
          </div>
        </form>
      )}

      {/* 1. LIVE CHAT WEB <-> MINECRAFT */}
      {subTab === 'chat' && (
        <div className="glass-card flex flex-col overflow-hidden h-[540px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#020810]/60 px-4 py-3">
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'global', label: '#global', enabled: true },
                  { id: 'trade', label: '#trade', enabled: true },
                  { id: 'clan', label: '#clan', enabled: Boolean(user.clanId) },
                  { id: 'staff', label: '#staff', enabled: canStaffChat },
                ] as const
              )
                .filter((c) => c.enabled)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setChannel(c.id)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      channel === c.id
                        ? 'bg-[#64DFDF]/20 text-[#64DFDF] border border-[#64DFDF]/40'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
            </div>
            <span className="text-[11px] text-[#64FFDA]">Sincronizat Web ↔ Minecraft</span>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-white/5 bg-[#020810]/45 px-3.5 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2 text-xs">
                  {m.clanTag && (
                    <span className="font-mono font-bold text-[#FFD580]">[{m.clanTag}]</span>
                  )}
                  <span className="font-semibold text-[#64DFDF]">{m.senderUsername}</span>
                  {m.senderRole !== 'player' && (
                    <span className="rounded bg-[#D946EF]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#F0ABFC]">
                      {m.senderRole}
                    </span>
                  )}
                  <span className="ml-auto text-[10px] text-[#94A3B8]">
                    {formatShortDate(m.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-[#F1F5F9] break-words">{m.content}</p>
              </div>
            ))}
            {messages.length === 0 && (
              <p className="text-center text-xs text-[#94A3B8] py-10">
                Niciun mesaj încă pe #{channel}. Sparge gheața!
              </p>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="flex gap-2 border-t border-white/10 bg-[#020810]/70 p-3"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              maxLength={280}
              placeholder={`Scrie un mesaj pe #${channel}...`}
              className="input-aurora"
            />
            <button type="submit" disabled={sendingChat || !chatInput.trim()} className="btn-aurora">
              <Send className="h-4 w-4" />
              Trimite
            </button>
          </form>
        </div>
      )}

      {/* 2. BOUNTY BOARD */}
      {subTab === 'bounties' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {bounties.map((b) => (
              <div
                key={b.id}
                className="glass-card p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Crosshair className="h-4 w-4 text-[#FF5E7E]" />
                    <span className="font-display text-base font-bold text-white">
                      {b.targetUsername}
                    </span>
                    <span className="text-xs text-[#94A3B8]">plasat de {b.creatorUsername}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#94A3B8]">{b.reason}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-lg font-bold text-[#FFD580]">
                    {formatGlaci(b.rewardGlaci)} G
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">Expiră în {formatTimeLeft(b.expiresAt)}</p>
                </div>
              </div>
            ))}
            {bounties.length === 0 && (
              <div className="glass-panel p-8 text-center text-sm text-[#94A3B8]">
                Nicio recompensă activă pe Bounty Board.
              </div>
            )}
          </div>

          <form onSubmit={handleCreateBounty} className="glass-card p-5 h-fit space-y-3">
            <h3 className="font-display text-base font-bold text-white">Plasează Bounty</h3>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Țintă (username)</label>
              <input
                required
                value={bountyTarget}
                onChange={(e) => setBountyTarget(e.target.value)}
                placeholder="ex: ShadowWolf"
                className="input-aurora"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Recompensă (min 500 Glaci)</label>
              <input
                type="number"
                required
                min={500}
                max={10_000_000}
                value={bountyReward}
                onChange={(e) => setBountyReward(e.target.value)}
                className="input-aurora num"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Motiv (max 120 caractere)</label>
              <input
                required
                maxLength={120}
                value={bountyReason}
                onChange={(e) => setBountyReason(e.target.value)}
                placeholder="A furat comoara din ghețar..."
                className="input-aurora"
              />
            </div>
            <button type="submit" disabled={creatingBounty} className="btn-gold w-full">
              <Plus className="h-4 w-4" />
              {creatingBounty ? 'Se plasează...' : 'Confirmă Bounty'}
            </button>
          </form>
        </div>
      )}

      {/* 3. CLANURI */}
      {subTab === 'clans' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={clanSearch}
                onChange={(e) => setClanSearch(e.target.value)}
                placeholder="Caută clan după nume sau tag..."
                className="input-aurora flex-1"
              />
              {user.clanId && (
                <button
                  type="button"
                  disabled={clanBusy}
                  onClick={handleLeaveClan}
                  className="btn-danger"
                >
                  Părăsește Clanul [{user.clanTag}]
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {clans.map((c) => (
                <div key={c.id} className="glass-card p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-display text-base font-bold text-white">
                        <span className="text-[#FFD580]">[{c.tag}]</span> {c.name}
                      </span>
                      <span className="text-xs font-mono text-[#64DFDF]">Niv. {c.level}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#94A3B8]">{c.description || 'Fără descriere.'}</p>
                    <div className="mt-2.5 flex flex-wrap gap-3 text-[11px] text-[#94A3B8] num">
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {c.memberCount}/{c.maxMembers}
                      </span>
                      <span>Trezorerie: {formatGlaci(c.treasuryGlaci)} G</span>
                      <span>
                        W/L: {c.warWins}/{c.warLosses}
                      </span>
                    </div>
                  </div>
                  {!user.clanId && (
                    <button
                      type="button"
                      disabled={clanBusy || c.memberCount >= c.maxMembers}
                      onClick={() => handleJoinClan(c)}
                      className="btn-aurora w-full text-xs py-1.5"
                    >
                      Alătură-te
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateClan} className="glass-card p-5 h-fit space-y-3">
            <h3 className="font-display text-base font-bold text-white">
              Fondează un Clan (5.000 G)
            </h3>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Nume Clan (3–24)</label>
              <input
                required
                minLength={3}
                maxLength={24}
                value={newClanName}
                onChange={(e) => setNewClanName(e.target.value)}
                className="input-aurora"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Tag (2–5 A-Z/0-9)</label>
              <input
                required
                minLength={2}
                maxLength={5}
                pattern="^[A-Za-z0-9]{2,5}$"
                value={newClanTag}
                onChange={(e) => setNewClanTag(e.target.value.toUpperCase())}
                className="input-aurora font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Descriere</label>
              <input
                maxLength={160}
                value={newClanDesc}
                onChange={(e) => setNewClanDesc(e.target.value)}
                className="input-aurora"
              />
            </div>
            <button
              type="submit"
              disabled={clanBusy || Boolean(user.clanId)}
              className="btn-gold w-full"
            >
              {user.clanId ? 'Ești deja într-un clan' : 'Creează Clan'}
            </button>
          </form>
        </div>
      )}

      {/* 4. RĂZBOAIE */}
      {subTab === 'wars' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {wars.map((w) => (
              <div key={w.id} className="glass-card p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-display text-base font-bold text-white">
                    <span className="text-[#64DFDF]">[{w.attackerTag}]</span> {w.attackerName}{' '}
                    <span className="mx-1.5 text-xs text-[#FF5E7E]">VS</span>
                    <span className="text-[#FFD580]">[{w.defenderTag}]</span> {w.defenderName}
                  </div>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#64FFDA]">
                    {w.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between text-xs text-[#94A3B8] num">
                  <span>
                    Scor: <strong className="text-white">{w.attackerScore}</strong> –{' '}
                    <strong className="text-white">{w.defenderScore}</strong>
                  </span>
                  <span>Miză: {formatGlaci(w.wagerGlaci)} Glaci</span>
                </div>
                {w.status === 'pending' && user.clanId === w.defenderClanId && (
                  <button
                    type="button"
                    disabled={warBusy}
                    onClick={() => handleAcceptWar(w.id)}
                    className="btn-aurora text-xs py-1.5"
                  >
                    Acceptă Războiul
                  </button>
                )}
              </div>
            ))}
            {wars.length === 0 && (
              <div className="glass-panel p-8 text-center text-sm text-[#94A3B8]">
                Nu există războaie între clanuri momentan.
              </div>
            )}
          </div>

          <form onSubmit={handleDeclareWar} className="glass-card p-5 h-fit space-y-3">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Flag className="h-4 w-4 text-[#FF5E7E]" />
              Declară Război
            </h3>
            <p className="text-xs text-[#94A3B8]">
              Disponibil liderilor de clan. Miza este blocată din trezoreria clanului.
            </p>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Clan Advers</label>
              <select
                required
                value={warDefenderId}
                onChange={(e) => setWarDefenderId(e.target.value)}
                className="input-aurora"
              >
                <option value="">Alege clan...</option>
                {clans
                  .filter((c) => c.id !== user.clanId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.tag}] {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Miză (1.000–500.000 G)</label>
              <input
                type="number"
                required
                min={1000}
                max={500000}
                value={warWager}
                onChange={(e) => setWarWager(e.target.value)}
                className="input-aurora num"
              />
            </div>
            <button
              type="submit"
              disabled={warBusy || !user.clanId}
              className="btn-danger w-full"
            >
              Trimite Provocarea
            </button>
          </form>
        </div>
      )}

      {/* 5. TOP CLASAMENT & ANUNȚURI */}
      {subTab === 'leaderboard' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="glass-card p-5 lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-white">Top Clasament</h3>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'glaci', label: 'Glaci' },
                    { id: 'level', label: 'Nivel' },
                    { id: 'reputation', label: 'Reputație' },
                    { id: 'hunts', label: 'Vânători' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMetric(m.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      metric === m.id
                        ? 'bg-[#64DFDF]/20 text-[#64DFDF] border border-[#64DFDF]/40'
                        : 'bg-[#020810]/60 text-[#94A3B8]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {leaderboard.map((entry) => (
                <div
                  key={entry.username}
                  className="flex items-center justify-between rounded-xl border border-white/5 bg-[#020810]/55 px-4 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-7 font-mono text-sm font-bold ${
                        entry.rank === 1
                          ? 'text-[#FFD580]'
                          : entry.rank === 2
                            ? 'text-slate-200'
                            : entry.rank === 3
                              ? 'text-amber-500'
                              : 'text-[#94A3B8]'
                      }`}
                    >
                      #{entry.rank}
                    </span>
                    <div>
                      <p className="font-semibold text-white">
                        {entry.displayName}
                        {entry.clanTag && (
                          <span className="ml-1.5 font-mono text-xs text-[#FFD580]">
                            [{entry.clanTag}]
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#94A3B8]">
                        @{entry.username} · Niv. {entry.level}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#64DFDF]">
                    {formatGlaci(entry.metricValue)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-5 h-fit space-y-3">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#FFD580]" />
              Anunțuri Oficiale
            </h3>
            <div className="space-y-2.5">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-white/10 bg-[#020810]/55 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{a.title}</span>
                    {a.pinned && (
                      <span className="rounded bg-[#FFD580]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FFD580]">
                        PIN
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[#94A3B8]">{a.body}</p>
                  <p className="mt-1.5 text-[10px] text-[#94A3B8]/80">
                    {a.authorUsername} · {formatShortDate(a.createdAt)}
                  </p>
                </div>
              ))}
              {announcements.length === 0 && (
                <p className="text-xs text-[#94A3B8]">Niciun anunț momentan.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
