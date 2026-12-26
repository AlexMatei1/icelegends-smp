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
import { RpgDivider, RpgFrame, RpgSectionHeader, WaxSeal } from '../components/RpgFrame';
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
      onToast('Tichet Trimis', 'Echipa staff a primit petiția ta.', 'success');
    } catch (err) {
      onToast('Tichet', getErrorMessage(err), 'error');
    } finally {
      setSubmittingTicket(false);
    }
  }

  const canStaffChat = hasMinRole(user.role, 'helper');

  return (
    <div className="space-y-6">
      <RpgSectionHeader
        eyebrow="Societatea Citadelei"
        title="Breaslă & Tavernă"
        subtitle="Mesagerie Web ↔ Minecraft, afișe de recompensă, clanuri, războaie și Sala Legendelor"
        icon={<Users className="h-5 w-5" />}
        right={
          <button type="button" onClick={() => setTicketOpen((v) => !v)} className="rpg-btn-iron">
            <LifeBuoy className="h-3.5 w-3.5 text-[#D4AF37]" />
            Tichet Suport / Raport
          </button>
        }
      />

      {/* Sub-tabs */}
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
              className={active ? 'rpg-subtab-active' : 'rpg-subtab'}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {ticketOpen && (
        <form onSubmit={handleSubmitTicket} className="rpg-panel grid gap-3.5 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-[#F3D58D]">
              Petiție către Turnul Sfatului
            </h3>
            <RpgDivider className="mt-2" />
          </div>
          <div>
            <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
              Categorie
            </label>
            <select
              value={ticketCat}
              onChange={(e) => setTicketCat(e.target.value as TicketCategory)}
              className="rpg-input"
            >
              <option value="bug">Bug</option>
              <option value="report">Raport Jucător</option>
              <option value="appeal">Contestație</option>
              <option value="economy">Economie</option>
              <option value="other">Altele</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
              Jucător vizat (opțional)
            </label>
            <input
              value={ticketTarget}
              onChange={(e) => setTicketTarget(e.target.value)}
              placeholder="Username..."
              className="rpg-input"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
              Subiect (4–80 caractere)
            </label>
            <input
              required
              minLength={4}
              maxLength={80}
              value={ticketSubj}
              onChange={(e) => setTicketSubj(e.target.value)}
              className="rpg-input"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
              Descriere (10–1000 caractere)
            </label>
            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={3}
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              className="rpg-input"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2.5">
            <button type="button" onClick={() => setTicketOpen(false)} className="rpg-btn-iron">
              Închide
            </button>
            <button type="submit" disabled={submittingTicket} className="rpg-btn-gold text-xs">
              {submittingTicket ? 'Se trimite...' : 'Trimite Petiția'}
            </button>
          </div>
        </form>
      )}

      {/* 1. LIVE CHAT WEB <-> MINECRAFT */}
      {subTab === 'chat' && (
        <RpgFrame ornate className="flex h-[540px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/25 bg-[#0C111C] px-4 py-3">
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
                    className={`rounded-[2px] border px-3 py-1 font-mono text-xs font-bold transition ${
                      channel === c.id
                        ? 'border-[#D4AF37]/65 bg-[#2A2210] text-[#F3D58D]'
                        : 'border-transparent text-[#9EA8B8] hover:border-[#2A3447] hover:text-[#EAE6DC]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
            </div>
            <span className="inline-flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.14em] text-[#7BD9B2]">
              <span className="h-1.5 w-1.5 rotate-45 bg-[#3FA37A]" aria-hidden="true" />
              Web ↔ Minecraft
            </span>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#0D131F]/65 p-4">
            {messages.map((m) => (
              <div key={m.id} className="rpg-panel-elevated px-3.5 py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {m.clanTag && (
                    <span className="font-mono font-bold text-[#F3D58D]">[{m.clanTag}]</span>
                  )}
                  <span className="font-display font-bold tracking-wide text-[#CBE8FF]">
                    {m.senderUsername}
                  </span>
                  {m.senderRole !== 'player' && (
                    <span className="rounded-[2px] border border-[#9B6BCE]/60 bg-[#251A36] px-1.5 py-0.5 font-display text-[9px] font-bold uppercase tracking-wider text-[#DFC4FA]">
                      {m.senderRole}
                    </span>
                  )}
                  <span className="ml-auto text-[10px] text-[#6B7689]">
                    {formatShortDate(m.createdAt)}
                  </span>
                </div>
                <p className="mt-1 break-words text-[#EAE6DC] leading-relaxed">{m.content}</p>
              </div>
            ))}
            {messages.length === 0 && (
              <p className="py-12 text-center text-xs text-[#6B7689]">
                Liniște în tavernă pe #{channel}. Rostește primul cuvânt!
              </p>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="flex gap-2.5 border-t border-[#D4AF37]/25 bg-[#0C111C] p-3"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              maxLength={280}
              placeholder={`Scrie un mesaj pe #${channel}...`}
              className="rpg-input"
            />
            <button
              type="submit"
              disabled={sendingChat || !chatInput.trim()}
              className="rpg-btn-gold shrink-0 px-4 text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              Trimite
            </button>
          </form>
        </RpgFrame>
      )}

      {/* 2. BOUNTY BOARD */}
      {subTab === 'bounties' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3.5 lg:col-span-2">
            {bounties.map((b) => (
              <RpgFrame
                key={b.id}
                tone="parchment"
                className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Crosshair className="h-4 w-4 text-[#C83E4D]" />
                    <span className="font-display text-base font-bold tracking-wide text-[#F3D58D]">
                      {b.targetUsername}
                    </span>
                    <span className="text-[11px] text-[#BFA36F]">
                      afiș de {b.creatorUsername}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs italic text-[#E6D5B8]/90">„{b.reason}”</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-lg font-bold text-[#F3D58D] num">
                    {formatGlaci(b.rewardGlaci)} G
                  </p>
                  <p className="text-[11px] text-[#BFA36F]">
                    Expiră în {formatTimeLeft(b.expiresAt)}
                  </p>
                </div>
              </RpgFrame>
            ))}
            {bounties.length === 0 && (
              <RpgFrame className="p-10 text-center text-sm text-[#6B7689]">
                Nicio recompensă activă pe tabla de urmăriri.
              </RpgFrame>
            )}
          </div>

          <form onSubmit={handleCreateBounty} className="rpg-panel h-fit space-y-3.5 p-5">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.14em] text-[#EAE6DC]">
              <Crosshair className="h-4 w-4 text-[#C83E4D]" />
              Pune Recompensă
            </h3>
            <RpgDivider tone="crimson" />
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Țintă (username)
              </label>
              <input
                required
                value={bountyTarget}
                onChange={(e) => setBountyTarget(e.target.value)}
                placeholder="ex: ShadowWolf"
                className="rpg-input"
              />
            </div>
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Recompensă (min 500 Glaci)
              </label>
              <input
                type="number"
                required
                min={500}
                max={10_000_000}
                value={bountyReward}
                onChange={(e) => setBountyReward(e.target.value)}
                className="rpg-input num"
              />
            </div>
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Motiv (max 120 caractere)
              </label>
              <input
                required
                maxLength={120}
                value={bountyReason}
                onChange={(e) => setBountyReason(e.target.value)}
                placeholder="A jefuit comoara din ghețar..."
                className="rpg-input"
              />
            </div>
            <button
              type="submit"
              disabled={creatingBounty}
              className="rpg-btn-crimson w-full py-2.5"
            >
              <Plus className="h-4 w-4" />
              {creatingBounty ? 'Se pecetluiește...' : 'Confirmă Bounty'}
            </button>
          </form>
        </div>
      )}

      {/* 3. CLANURI */}
      {subTab === 'clans' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                value={clanSearch}
                onChange={(e) => setClanSearch(e.target.value)}
                placeholder="Caută clan după nume sau tag..."
                className="rpg-input flex-1"
              />
              {user.clanId && (
                <button
                  type="button"
                  disabled={clanBusy}
                  onClick={handleLeaveClan}
                  className="rpg-btn-crimson"
                >
                  Părăsește [{user.clanTag}]
                </button>
              )}
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              {clans.map((c) => (
                <RpgFrame key={c.id} className="flex flex-col justify-between gap-3.5 p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display text-base font-bold tracking-wide text-[#EAE6DC]">
                        <span className="text-[#F3D58D]">[{c.tag}]</span> {c.name}
                      </span>
                      <span className="shrink-0 rounded-[2px] border border-[#7CC6FE]/40 bg-[#132539] px-2 py-0.5 font-mono text-[10px] font-bold text-[#CBE8FF] num">
                        Niv. {c.level}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#9EA8B8]">
                      {c.description || 'Ordin fără deviză gravată.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3 border-t border-[#D4AF37]/12 pt-2.5 text-[11px] text-[#9EA8B8] num">
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-[#D4AF37]" />
                        {c.memberCount}/{c.maxMembers}
                      </span>
                      <span>
                        Tezaur: <strong className="text-[#F3D58D]">{formatGlaci(c.treasuryGlaci)} G</strong>
                      </span>
                      <span>
                        V/Î: <strong className="text-[#EAE6DC]">{c.warWins}/{c.warLosses}</strong>
                      </span>
                    </div>
                  </div>
                  {!user.clanId && (
                    <button
                      type="button"
                      disabled={clanBusy || c.memberCount >= c.maxMembers}
                      onClick={() => handleJoinClan(c)}
                      className="rpg-btn-frost w-full py-2 text-[11px]"
                    >
                      Jură Credință
                    </button>
                  )}
                </RpgFrame>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateClan} className="rpg-panel h-fit space-y-3.5 p-5">
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-[#F3D58D]">
              Fondează un Clan (5.000 G)
            </h3>
            <RpgDivider />
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Nume Clan (3–24)
              </label>
              <input
                required
                minLength={3}
                maxLength={24}
                value={newClanName}
                onChange={(e) => setNewClanName(e.target.value)}
                className="rpg-input"
              />
            </div>
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Tag (2–5 A-Z/0-9)
              </label>
              <input
                required
                minLength={2}
                maxLength={5}
                pattern="^[A-Za-z0-9]{2,5}$"
                value={newClanTag}
                onChange={(e) => setNewClanTag(e.target.value.toUpperCase())}
                className="rpg-input font-mono uppercase tracking-[0.18em]"
              />
            </div>
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Descriere
              </label>
              <input
                maxLength={160}
                value={newClanDesc}
                onChange={(e) => setNewClanDesc(e.target.value)}
                className="rpg-input"
              />
            </div>
            <button
              type="submit"
              disabled={clanBusy || Boolean(user.clanId)}
              className="rpg-btn-gold w-full py-2.5 text-xs"
            >
              {user.clanId ? 'Ești deja într-un clan' : 'Creează Clanul'}
            </button>
          </form>
        </div>
      )}

      {/* 4. RĂZBOAIE */}
      {subTab === 'wars' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3.5 lg:col-span-2">
            {wars.map((w) => (
              <RpgFrame
                key={w.id}
                tone={w.status === 'active' ? 'crimson' : 'slate'}
                className="space-y-3 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-display text-base font-bold tracking-wide text-[#EAE6DC]">
                    <span className="text-[#7CC6FE]">[{w.attackerTag}]</span> {w.attackerName}{' '}
                    <span className="mx-2 text-xs text-[#C83E4D]">⚔</span>
                    <span className="text-[#F3D58D]">[{w.defenderTag}]</span> {w.defenderName}
                  </div>
                  <span className="rounded-[2px] border border-[#D4AF37]/40 bg-[#1B1F2C] px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-[#F3D58D]">
                    {w.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between text-xs text-[#9EA8B8] num">
                  <span>
                    Scor: <strong className="text-[#EAE6DC]">{w.attackerScore}</strong> –{' '}
                    <strong className="text-[#EAE6DC]">{w.defenderScore}</strong>
                  </span>
                  <span>
                    Miză: <strong className="text-[#F3D58D]">{formatGlaci(w.wagerGlaci)} Glaci</strong>
                  </span>
                </div>
                {w.status === 'pending' && user.clanId === w.defenderClanId && (
                  <button
                    type="button"
                    disabled={warBusy}
                    onClick={() => handleAcceptWar(w.id)}
                    className="rpg-btn-gold py-1.5 text-[11px]"
                  >
                    Acceptă Războiul
                  </button>
                )}
              </RpgFrame>
            ))}
            {wars.length === 0 && (
              <RpgFrame className="p-10 text-center text-sm text-[#6B7689]">
                Pacea domnește acum asupra regatului. Niciun război activ.
              </RpgFrame>
            )}
          </div>

          <form onSubmit={handleDeclareWar} className="rpg-panel rpg-panel-crimson h-fit space-y-3.5 p-5">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.14em] text-[#F2B5BC]">
              <Flag className="h-4 w-4 text-[#C83E4D]" />
              Declară Război
            </h3>
            <RpgDivider tone="crimson" />
            <p className="text-xs text-[#9EA8B8]">
              Disponibil liderilor de clan. Miza este blocată din trezoreria clanului.
            </p>
            <div>
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Clan Advers
              </label>
              <select
                required
                value={warDefenderId}
                onChange={(e) => setWarDefenderId(e.target.value)}
                className="rpg-input"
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
              <label className="mb-1.5 block font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Miză (1.000–500.000 G)
              </label>
              <input
                type="number"
                required
                min={1000}
                max={500000}
                value={warWager}
                onChange={(e) => setWarWager(e.target.value)}
                className="rpg-input num"
              />
            </div>
            <button
              type="submit"
              disabled={warBusy || !user.clanId}
              className="rpg-btn-crimson w-full py-2.5"
            >
              Trimite Provocarea
            </button>
          </form>
        </div>
      )}

      {/* 5. TOP CLASAMENT & ANUNȚURI */}
      {subTab === 'leaderboard' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <RpgFrame ornate tone="gold" className="space-y-4 p-5 sm:p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <p className="font-display text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]/80">
                  Sala Legendelor
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-[#EAE6DC]">
                  Top Clasament
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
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
                    className={`rounded-[2px] border px-2.5 py-1 font-display text-[10px] font-bold uppercase tracking-[0.12em] transition ${
                      metric === m.id
                        ? 'border-[#D4AF37]/65 bg-[#2A2210] text-[#F3D58D]'
                        : 'border-[#2A3447] bg-[#0A0E16]/75 text-[#9EA8B8] hover:text-[#EAE6DC]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <RpgDivider />

            <div className="space-y-2">
              {leaderboard.map((entry) => (
                <div
                  key={entry.username}
                  className={`flex items-center justify-between rounded-[2px] border px-4 py-2.5 text-sm ${
                    entry.rank === 1
                      ? 'border-[#D4AF37]/55 bg-[#262013]/85'
                      : entry.rank === 2
                        ? 'border-[#7CC6FE]/35 bg-[#152030]/75'
                        : entry.rank === 3
                          ? 'border-[#B67A44]/40 bg-[#221A13]/75'
                          : 'border-[#2A3447]/65 bg-[#0C111C]/75'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`w-8 font-display text-sm font-extrabold num ${
                        entry.rank === 1
                          ? 'text-[#F3D58D]'
                          : entry.rank === 2
                            ? 'text-[#CBE8FF]'
                            : entry.rank === 3
                              ? 'text-[#D69B66]'
                              : 'text-[#6B7689]'
                      }`}
                    >
                      #{entry.rank}
                    </span>
                    <div>
                      <p className="font-semibold text-[#EAE6DC]">
                        {entry.displayName}
                        {entry.clanTag && (
                          <span className="ml-1.5 font-mono text-xs font-bold text-[#D4AF37]">
                            [{entry.clanTag}]
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#9EA8B8]">
                        @{entry.username} · Niv. {entry.level}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#F3D58D] num">
                    {formatGlaci(entry.metricValue)}
                  </span>
                </div>
              ))}
            </div>
          </RpgFrame>

          <RpgFrame tone="parchment" className="h-fit space-y-3.5 p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.14em] text-[#F3D58D]">
                <Megaphone className="h-4 w-4 text-[#D4AF37]" />
                Anunțuri Oficiale
              </h3>
              <WaxSeal label="!" className="h-8 w-8" />
            </div>
            <RpgDivider />
            <div className="space-y-2.5">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-[2px] border border-[#BFA36F]/30 bg-[#140F0A]/75 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#F3D58D]">{a.title}</span>
                    {a.pinned && (
                      <span className="rounded-[2px] border border-[#D4AF37]/50 bg-[#2A2210] px-1.5 py-0.5 font-display text-[9px] font-bold uppercase tracking-wider text-[#F3D58D]">
                        PIN
                      </span>
                    )}
                  </div>
                  <p className="mt-1 leading-relaxed text-[#E6D5B8]/85">{a.body}</p>
                  <p className="mt-1.5 text-[10px] text-[#BFA36F]/80">
                    {a.authorUsername} · {formatShortDate(a.createdAt)}
                  </p>
                </div>
              ))}
              {announcements.length === 0 && (
                <p className="py-4 text-center text-xs text-[#BFA36F]/75">
                  Niciun edict afișat momentan.
                </p>
              )}
            </div>
          </RpgFrame>
        </div>
      )}
    </div>
  );
}
