import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LifeBuoy, Megaphone, Plus, Send } from 'lucide-react';
import {
  McLanternIcon,
  McPlayerHead,
  McShieldIcon,
  McSignIcon,
  McSkullIcon,
  McSwordIcon,
  McTrophyIcon,
} from '../components/McIcons';
import { McDivider, McWindow, McWindowHeader } from '../components/RpgFrame';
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
      onToast('Clan Fondat', `[${res.clan.tag}] ${res.clan.name} a fost creat!`, 'success');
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
      onToast('Clan', `Te-ai alăturat [${res.clan.tag}]!`, 'success');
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
      onToast('Tichet Trimis', 'Staff-ul a primit petiția ta.', 'success');
    } catch (err) {
      onToast('Tichet', getErrorMessage(err), 'error');
    } finally {
      setSubmittingTicket(false);
    }
  }

  const canStaffChat = hasMinRole(user.role, 'helper');

  return (
    <div className="space-y-4">
      <McWindowHeader
        badge="Comunitate"
        title="Taverna Nordului"
        subtitle="Chat live Minecraft, afișe de recompensă, clanuri, războaie și clasament"
        icon={<McLanternIcon className="h-7 w-7" />}
        accent="gold"
        right={
          <button type="button" onClick={() => setTicketOpen((v) => !v)} className="mc-btn text-[10px]">
            <LifeBuoy className="h-3.5 w-3.5 text-[#FFAA00]" />
            Tichet Suport
          </button>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'chat', label: 'Chat MC', icon: <McLanternIcon className="h-4 w-4" /> },
            { id: 'bounties', label: 'Bounty', icon: <McSkullIcon className="h-4 w-4" /> },
            { id: 'clans', label: 'Clanuri', icon: <McShieldIcon className="h-4 w-4" /> },
            { id: 'wars', label: 'Războaie', icon: <McSwordIcon className="h-4 w-4" /> },
            { id: 'leaderboard', label: 'Top', icon: <McTrophyIcon className="h-4 w-4" /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={subTab === tab.id ? 'mc-tab-active-gold' : 'mc-tab'}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Support Ticket Form */}
      {ticketOpen && (
        <form onSubmit={handleSubmitTicket} className="mc-window grid gap-3 p-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h3 className="font-pixel text-xs font-bold uppercase text-[#FFFF55]">
              Trimite Tichet către Staff
            </h3>
            <McDivider className="mt-2" />
          </div>
          <div>
            <label className="mb-1 block font-pixel text-[9px] text-[#55FFFF]">Categorie</label>
            <select
              value={ticketCat}
              onChange={(e) => setTicketCat(e.target.value as TicketCategory)}
              className="mc-input py-1.5 text-xs"
            >
              <option value="bug">Bug</option>
              <option value="report">Raport Jucător</option>
              <option value="appeal">Contestație</option>
              <option value="economy">Economie</option>
              <option value="other">Altele</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-pixel text-[9px] text-[#55FFFF]">Țintă (opțional)</label>
            <input
              value={ticketTarget}
              onChange={(e) => setTicketTarget(e.target.value)}
              placeholder="Username..."
              className="mc-input py-1.5 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-pixel text-[9px] text-[#55FFFF]">Subiect</label>
            <input
              required
              minLength={4}
              maxLength={80}
              value={ticketSubj}
              onChange={(e) => setTicketSubj(e.target.value)}
              className="mc-input py-1.5 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-pixel text-[9px] text-[#55FFFF]">Descriere</label>
            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={3}
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              className="mc-input text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={() => setTicketOpen(false)} className="mc-btn text-[10px]">
              Închide
            </button>
            <button type="submit" disabled={submittingTicket} className="mc-btn-gold text-[10px]">
              {submittingTicket ? '...' : 'Trimite'}
            </button>
          </div>
        </form>
      )}

      {/* 1. AUTHENTIC MINECRAFT IN-GAME CHAT BOX */}
      {subTab === 'chat' && (
        <McWindow className="flex h-[520px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#090B10] bg-[#161922] px-3 py-2">
            <div className="flex flex-wrap gap-1.5">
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
                    className={
                      channel === c.id
                        ? 'mc-btn-gold px-2.5 py-1 text-[10px]'
                        : 'mc-btn px-2.5 py-1 text-[10px]'
                    }
                  >
                    {c.label}
                  </button>
                ))}
            </div>
            <span className="inline-flex items-center gap-1.5 font-pixel text-[9px] text-[#55FF55]">
              <span className="h-2 w-2 bg-[#55FF55] mc-pulse" aria-hidden="true" />
              WEB ↔ MINECRAFT
            </span>
          </div>

          {/* Authentic dark Minecraft chat scroll area */}
          <div className="flex-1 space-y-1.5 overflow-y-auto bg-[#07090D] p-3 font-mono text-[13px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-baseline gap-x-1.5 bg-[#0D1017]/90 px-2.5 py-1 leading-snug"
              >
                <span className="text-[10px] text-[#64748B]">
                  [{new Date(m.createdAt).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}]
                </span>
                <span className="text-[10px] font-bold text-[#94A3B8]">
                  [{channel.toUpperCase()}]
                </span>
                {m.clanTag && (
                  <span className="font-bold text-[#FFAA00]">[{m.clanTag}]</span>
                )}
                {m.senderRole !== 'player' && (
                  <span className="font-pixel text-[9px] uppercase text-[#FF55FF]">
                    [{m.senderRole}]
                  </span>
                )}
                <span className="font-bold text-[#55FFFF]">&lt;{m.senderUsername}&gt;</span>
                <span className="break-words text-white">{m.content}</span>
              </div>
            ))}
            {messages.length === 0 && (
              <p className="py-12 text-center font-pixel text-[10px] text-[#64748B]">
                [Server] Liniște pe #{channel}. Scrie primul mesaj!
              </p>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="flex gap-2 border-t-2 border-[#090B10] bg-[#161922] p-2.5"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              maxLength={280}
              placeholder={`/${channel} scrie un mesaj...`}
              className="mc-input font-mono text-xs"
            />
            <button
              type="submit"
              disabled={sendingChat || !chatInput.trim()}
              className="mc-btn-green shrink-0 px-3.5 text-[10px]"
            >
              <Send className="h-3.5 w-3.5" />
              Trimite
            </button>
          </form>
        </McWindow>
      )}

      {/* 2. BOUNTY BOARD (Wooden Wanted Signs) */}
      {subTab === 'bounties' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {bounties.map((b) => (
              <McWindow
                key={b.id}
                tone="wood"
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="mc-slot flex h-11 w-11 shrink-0 items-center justify-center">
                    <McSkullIcon className="h-7 w-7" />
                  </div>
                  <div>
                    <p className="font-pixel text-sm font-bold text-[#FFFF55] mc-text-shadow-sm">
                      {b.targetUsername}
                    </p>
                    <p className="text-xs italic text-[#FDE68A]/90">„{b.reason}”</p>
                    <p className="text-[10px] text-[#CBD5E1]">pus de {b.creatorUsername}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono text-base font-bold text-[#FFAA00] num">
                    {formatGlaci(b.rewardGlaci)} G
                  </p>
                  <p className="text-[10px] text-[#FDE68A]/80">Expiră în {formatTimeLeft(b.expiresAt)}</p>
                </div>
              </McWindow>
            ))}
            {bounties.length === 0 && (
              <McWindow className="p-10 text-center text-xs text-[#64748B]">
                Nicio recompensă activă pe tabla tavernei.
              </McWindow>
            )}
          </div>

          <form onSubmit={handleCreateBounty} className="mc-window-crimson h-fit space-y-3 p-4">
            <h3 className="flex items-center gap-2 font-pixel text-xs font-bold uppercase text-white">
              <McSkullIcon className="h-5 w-5" />
              Pune Recompensă
            </h3>
            <McDivider />
            <div>
              <label className="mb-1 block font-pixel text-[9px] text-[#FCA5A5]">Țintă</label>
              <input
                required
                value={bountyTarget}
                onChange={(e) => setBountyTarget(e.target.value)}
                placeholder="ex: ShadowWolf"
                className="mc-input py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-pixel text-[9px] text-[#FCA5A5]">
                Recompensă (min 500 G)
              </label>
              <input
                type="number"
                required
                min={500}
                max={10_000_000}
                value={bountyReward}
                onChange={(e) => setBountyReward(e.target.value)}
                className="mc-input py-1.5 text-xs num"
              />
            </div>
            <div>
              <label className="mb-1 block font-pixel text-[9px] text-[#FCA5A5]">Motiv</label>
              <input
                required
                maxLength={120}
                value={bountyReason}
                onChange={(e) => setBountyReason(e.target.value)}
                placeholder="A jefuit baza..."
                className="mc-input py-1.5 text-xs"
              />
            </div>
            <button type="submit" disabled={creatingBounty} className="mc-btn-red w-full py-2.5 text-[10px]">
              <Plus className="h-3.5 w-3.5" />
              {creatingBounty ? '...' : 'Confirmă Bounty'}
            </button>
          </form>
        </div>
      )}

      {/* 3. CLANURI */}
      {subTab === 'clans' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <div className="flex flex-wrap gap-2">
              <input
                value={clanSearch}
                onChange={(e) => setClanSearch(e.target.value)}
                placeholder="Caută clan..."
                className="mc-input flex-1 py-1.5 text-xs"
              />
              {user.clanId && (
                <button
                  type="button"
                  disabled={clanBusy}
                  onClick={handleLeaveClan}
                  className="mc-btn-red text-[10px]"
                >
                  Părăsește [{user.clanTag}]
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {clans.map((c) => (
                <McWindow key={c.id} className="flex flex-col justify-between gap-3 p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-pixel text-xs font-bold text-white mc-text-shadow-sm">
                        <span className="text-[#FFAA00]">[{c.tag}]</span> {c.name}
                      </span>
                      <span className="border border-[#55FFFF] bg-[#102433] px-1.5 py-0.5 font-pixel text-[9px] text-[#55FFFF]">
                        Lv.{c.level}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      {c.description || 'Ordin fără deviză.'}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-3 border-t-2 border-[#090B10] pt-2 text-[11px] text-[#CBD5E1] num">
                      <span>Membri: {c.memberCount}/{c.maxMembers}</span>
                      <span className="text-[#FFFF55]">Tezaur: {formatGlaci(c.treasuryGlaci)}G</span>
                      <span>V/Î: {c.warWins}/{c.warLosses}</span>
                    </div>
                  </div>
                  {!user.clanId && (
                    <button
                      type="button"
                      disabled={clanBusy || c.memberCount >= c.maxMembers}
                      onClick={() => handleJoinClan(c)}
                      className="mc-btn-ice w-full py-2 text-[10px]"
                    >
                      Intră în Clan
                    </button>
                  )}
                </McWindow>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateClan} className="mc-window h-fit space-y-3 p-4">
            <h3 className="font-pixel text-xs font-bold uppercase text-[#FFFF55]">
              Fondează Clan (5.000 G)
            </h3>
            <McDivider />
            <div>
              <label className="mb-1 block font-pixel text-[9px] text-[#55FFFF]">Nume (3–24)</label>
              <input
                required
                minLength={3}
                maxLength={24}
                value={newClanName}
                onChange={(e) => setNewClanName(e.target.value)}
                className="mc-input py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-pixel text-[9px] text-[#55FFFF]">Tag (2–5)</label>
              <input
                required
                minLength={2}
                maxLength={5}
                pattern="^[A-Za-z0-9]{2,5}$"
                value={newClanTag}
                onChange={(e) => setNewClanTag(e.target.value.toUpperCase())}
                className="mc-input py-1.5 font-mono text-xs uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block font-pixel text-[9px] text-[#55FFFF]">Descriere</label>
              <input
                maxLength={160}
                value={newClanDesc}
                onChange={(e) => setNewClanDesc(e.target.value)}
                className="mc-input py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={clanBusy || Boolean(user.clanId)}
              className="mc-btn-gold w-full py-2.5 text-[10px]"
            >
              {user.clanId ? 'Deja într-un clan' : 'Creează Clan'}
            </button>
          </form>
        </div>
      )}

      {/* 4. RĂZBOAIE */}
      {subTab === 'wars' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {wars.map((w) => (
              <McWindow key={w.id} tone={w.status === 'active' ? 'crimson' : 'slate'} className="space-y-2.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-pixel text-xs font-bold text-white mc-text-shadow-sm">
                    <span className="text-[#55FFFF]">[{w.attackerTag}]</span> {w.attackerName}{' '}
                    <span className="mx-1 text-[#FF5555]">VS</span>{' '}
                    <span className="text-[#FFFF55]">[{w.defenderTag}]</span> {w.defenderName}
                  </div>
                  <span className="border border-[#FFAA00] bg-[#291E08] px-2 py-0.5 font-pixel text-[9px] uppercase text-[#FFFF55]">
                    {w.status}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between text-xs text-[#CBD5E1] num">
                  <span>Scor: {w.attackerScore} – {w.defenderScore}</span>
                  <span className="text-[#FFFF55]">Miză: {formatGlaci(w.wagerGlaci)} G</span>
                </div>
                {w.status === 'pending' && user.clanId === w.defenderClanId && (
                  <button
                    type="button"
                    disabled={warBusy}
                    onClick={() => handleAcceptWar(w.id)}
                    className="mc-btn-gold py-1.5 text-[10px]"
                  >
                    Acceptă Războiul
                  </button>
                )}
              </McWindow>
            ))}
            {wars.length === 0 && (
              <McWindow className="p-10 text-center text-xs text-[#64748B]">
                Niciun război activ între clanuri.
              </McWindow>
            )}
          </div>

          <form onSubmit={handleDeclareWar} className="mc-window-crimson h-fit space-y-3 p-4">
            <h3 className="flex items-center gap-2 font-pixel text-xs font-bold uppercase text-white">
              <McSwordIcon className="h-4 w-4" />
              Declară Război
            </h3>
            <McDivider />
            <div>
              <label className="mb-1 block font-pixel text-[9px] text-[#FCA5A5]">Adversar</label>
              <select
                required
                value={warDefenderId}
                onChange={(e) => setWarDefenderId(e.target.value)}
                className="mc-input py-1.5 text-xs"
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
              <label className="mb-1 block font-pixel text-[9px] text-[#FCA5A5]">
                Miză (1.000–500.000 G)
              </label>
              <input
                type="number"
                required
                min={1000}
                max={500000}
                value={warWager}
                onChange={(e) => setWarWager(e.target.value)}
                className="mc-input py-1.5 text-xs num"
              />
            </div>
            <button
              type="submit"
              disabled={warBusy || !user.clanId}
              className="mc-btn-red w-full py-2.5 text-[10px]"
            >
              Trimite Provocarea
            </button>
          </form>
        </div>
      )}

      {/* 5. TOP CLASAMENT & ANUNȚURI */}
      {subTab === 'leaderboard' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <McWindow className="space-y-3.5 p-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <McTrophyIcon className="h-6 w-6" />
                <h3 className="font-pixel text-sm font-bold text-white mc-text-shadow-sm">
                  Top Clasament
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'glaci', label: 'Glaci' },
                    { id: 'level', label: 'Nivel' },
                    { id: 'reputation', label: 'Rep' },
                    { id: 'hunts', label: 'Vânători' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMetric(m.id)}
                    className={
                      metric === m.id
                        ? 'mc-btn-gold px-2.5 py-1 text-[9px]'
                        : 'mc-btn px-2.5 py-1 text-[9px]'
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              {leaderboard.map((entry) => (
                <div
                  key={entry.username}
                  className={`mc-slot flex items-center justify-between px-3 py-2 text-xs ${
                    entry.rank === 1
                      ? 'border-l-4 border-l-[#FACC15]'
                      : entry.rank === 2
                        ? 'border-l-4 border-l-[#55FFFF]'
                        : entry.rank === 3
                          ? 'border-l-4 border-l-[#FB923C]'
                          : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-8 font-pixel text-xs font-bold ${
                        entry.rank === 1
                          ? 'text-[#FFFF55]'
                          : entry.rank === 2
                            ? 'text-[#55FFFF]'
                            : entry.rank === 3
                              ? 'text-[#FB923C]'
                              : 'text-[#64748B]'
                      }`}
                    >
                      #{entry.rank}
                    </span>
                    <McPlayerHead username={entry.username} size={28} />
                    <div>
                      <p className="font-bold text-white">
                        {entry.displayName}
                        {entry.clanTag && (
                          <span className="ml-1 font-pixel text-[9px] text-[#FFAA00]">
                            [{entry.clanTag}]
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-[#94A3B8]">
                        @{entry.username} · Lv.{entry.level}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#FFFF55] num">
                    {formatGlaci(entry.metricValue)}
                  </span>
                </div>
              ))}
            </div>
          </McWindow>

          <McWindow tone="wood" className="h-fit space-y-3 p-4">
            <div className="flex items-center gap-2">
              <McSignIcon className="h-5 w-5" />
              <h3 className="flex items-center gap-1.5 font-pixel text-xs font-bold uppercase text-white">
                <Megaphone className="h-3.5 w-3.5 text-[#FFFF55]" />
                Anunțuri
              </h3>
            </div>
            <McDivider />
            <div className="space-y-2">
              {announcements.map((a) => (
                <div key={a.id} className="mc-sign p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel text-[10px] font-bold text-[#FFFF55]">{a.title}</span>
                    {a.pinned && (
                      <span className="border border-[#FFFF55] bg-[#1A1008] px-1 text-[8px] font-pixel text-[#FFFF55]">
                        PIN
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[#FEF3C7]">{a.body}</p>
                  <p className="mt-1 text-[10px] text-[#FDE68A]/70">
                    {a.authorUsername} · {formatShortDate(a.createdAt)}
                  </p>
                </div>
              ))}
              {announcements.length === 0 && (
                <p className="py-4 text-center text-xs text-[#FDE68A]/75">Niciun anunț momentan.</p>
              )}
            </div>
          </McWindow>
        </div>
      )}
    </div>
  );
}
