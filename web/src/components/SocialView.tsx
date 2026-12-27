import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Coins,
  Crosshair,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  ApiError,
  formatClockTime,
  formatNumber,
  getRoleMeta,
  type Bounty,
  type ChatMessage,
  type Clan,
  type User,
} from '../api';
import { PlayerAvatar } from './PlayerAvatar';

interface SocialViewProps {
  user: User;
  messages: ChatMessage[];
  chatLoading: boolean;
  wsConnected: boolean;
  onChatMessageAdded: (message: ChatMessage) => void;
  onUserUpdate: (user: User) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function SocialView({
  user,
  messages,
  chatLoading,
  wsConnected,
  onChatMessageAdded,
  onUserUpdate,
  onNotify,
}: SocialViewProps) {
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [clans, setClans] = useState<Clan[]>([]);
  const [bounties, setBounties] = useState<Bounty[]>([]);
  const [listsLoading, setListsLoading] = useState(true);

  const [activeModal, setActiveModal] = useState<'clan' | 'bounty' | null>(null);

  const [clanName, setClanName] = useState('');
  const [clanTag, setClanTag] = useState('');
  const [clanSubmitting, setClanSubmitting] = useState(false);
  const [clanError, setClanError] = useState<string | null>(null);

  const [bountyTarget, setBountyTarget] = useState('');
  const [bountyAmount, setBountyAmount] = useState('500');
  const [bountySubmitting, setBountySubmitting] = useState(false);
  const [bountyError, setBountyError] = useState<string | null>(null);

  const loadSocialLists = useCallback(async () => {
    setListsLoading(true);
    try {
      const [clansRes, bountiesRes] = await Promise.all([api.clans(), api.bounties()]);
      setClans(clansRes.clans);
      setBounties(bountiesRes.bounties);
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-au putut încărca clanurile și bounty-urile.',
        'error',
      );
    } finally {
      setListsLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadSocialLists();
  }, [loadSocialLists]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    if (!activeModal) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setActiveModal(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal]);

  async function handleSendChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = chatInput.trim();
    if (!text || sendingChat) return;

    setSendingChat(true);
    try {
      const response = await api.sendChat(text);
      onChatMessageAdded(response.message);
      setChatInput('');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Mesajul nu a putut fi trimis.',
        'error',
      );
    } finally {
      setSendingChat(false);
    }
  }

  async function handleCreateClan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = clanName.trim();
    const trimmedTag = clanTag.trim().toUpperCase();
    if (!trimmedName || trimmedTag.length < 2) {
      setClanError('Introdu un nume și un tag de minim 2 caractere.');
      return;
    }

    setClanError(null);
    setClanSubmitting(true);
    try {
      const response = await api.createClan(trimmedName, trimmedTag);
      setClans((prev) => [response.clan, ...prev.filter((c) => c.id !== response.clan.id)]);
      onUserUpdate(response.user);
      setClanName('');
      setClanTag('');
      setActiveModal(null);
      onNotify(`Clanul [${response.clan.tag}] ${response.clan.name} a fost creat.`);
    } catch (err) {
      setClanError(err instanceof ApiError ? err.message : 'Nu s-a putut crea clanul.');
    } finally {
      setClanSubmitting(false);
    }
  }

  async function handleCreateBounty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = bountyTarget.trim();
    const amount = Math.floor(Number(bountyAmount));
    if (!target || !Number.isFinite(amount) || amount <= 0) {
      setBountyError('Introdu o țintă validă și o sumă pozitivă.');
      return;
    }
    if (amount > user.coins) {
      setBountyError('Fonduri insuficiente pentru acest bounty.');
      return;
    }

    setBountyError(null);
    setBountySubmitting(true);
    try {
      const response = await api.createBounty(target, amount);
      setBounties((prev) => [response.bounty, ...prev.filter((b) => b.id !== response.bounty.id)]);
      onUserUpdate(response.user);
      setBountyTarget('');
      setBountyAmount('500');
      setActiveModal(null);
      onNotify(`Bounty de ${formatNumber(response.bounty.amount)} coins pus pe ${response.bounty.target}.`);
    } catch (err) {
      setBountyError(err instanceof ApiError ? err.message : 'Nu s-a putut plasa bounty-ul.');
    } finally {
      setBountySubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 animate-panel-in lg:grid-cols-12">
      <section className="surface-panel flex h-[540px] flex-col overflow-hidden rounded-2xl lg:col-span-7 lg:h-[calc(100vh-148px)] lg:min-h-[540px]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="h-4 w-4 text-[#38BDF8]" />
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">Chat Live</h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                wsConnected ? 'bg-[#22C55E]' : 'bg-[#64748B]'
              }`}
            />
            {wsConnected ? 'Live' : 'Reconectare...'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {chatLoading ? (
            <div className="flex h-full items-center justify-center text-sm text-[#94A3B8]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#38BDF8]" />
              Se încarcă mesajele...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <MessageSquare className="mb-2.5 h-5 w-5 text-[#64748B]" />
              <p className="text-sm text-[#94A3B8]">Conversația este liniștită momentan.</p>
              <p className="mt-1 text-xs text-[#64748B]">Trimite primul mesaj către server.</p>
            </div>
          ) : (
            <ul className="space-y-4">
              {messages.map((msg) => {
                const roleMeta = getRoleMeta(msg.role);
                const showRole = msg.role !== 'player';
                return (
                  <li key={msg.id} className="group flex items-start gap-3">
                    <PlayerAvatar username={msg.username} size={32} className="mt-0.5 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#F8FAFC]">{msg.username}</span>
                        {showRole && (
                          <span
                            className={`rounded-md border px-1.5 py-px text-[10px] font-medium leading-tight ${roleMeta.className}`}
                          >
                            {roleMeta.label}
                          </span>
                        )}
                        <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                          {formatClockTime(msg.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-sm leading-relaxed text-[#CBD5E1]">
                        {msg.text}
                      </p>
                    </div>
                  </li>
                );
              })}
              <div ref={messagesEndRef} />
            </ul>
          )}
        </div>

        <form
          onSubmit={handleSendChat}
          className="flex items-center gap-2.5 border-t border-white/[0.07] bg-[#0F1218] px-4 py-3.5"
        >
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Scrie un mesaj în chat-ul global..."
            maxLength={320}
            className="flex-1 rounded-xl border border-white/[0.08] bg-[#13161D] px-4 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition-colors focus:border-[#38BDF8]/55"
          />
          <button
            type="submit"
            disabled={sendingChat || !chatInput.trim()}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#38BDF8] text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
            aria-label="Trimite mesaj"
          >
            {sendingChat ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      </section>

      <div className="flex flex-col gap-6 lg:col-span-5">
        <section className="surface-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Shield className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">Clanuri</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setClanError(null);
                setActiveModal('clan');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#1A1E28] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-white/[0.18]"
            >
              <Plus className="h-3.5 w-3.5" />
              Creează
            </button>
          </div>

          {listsLoading ? (
            <div className="py-8 text-center text-xs text-[#64748B]">Se încarcă...</div>
          ) : clans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-[#64748B]">
              Niciun clan activ încă.
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {clans.map((clan) => (
                <li key={clan.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 rounded-md border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#7DD3FC]">
                        {clan.tag}
                      </span>
                      <span className="truncate text-sm font-medium text-[#F8FAFC]">{clan.name}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Lider: <span className="text-[#94A3B8]">{clan.leader}</span>
                    </p>
                  </div>

                  <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                    <p className="inline-flex items-center gap-1 text-[#CBD5E1]">
                      <Users className="h-3 w-3 text-[#64748B]" />
                      {clan.members}
                    </p>
                    <p className="mt-0.5 text-[#64748B]">Lv. {clan.level}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="surface-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Crosshair className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">Bounties</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setBountyError(null);
                setActiveModal('bounty');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#1A1E28] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-white/[0.18]"
            >
              <Plus className="h-3.5 w-3.5" />
              Adaugă
            </button>
          </div>

          {listsLoading ? (
            <div className="py-8 text-center text-xs text-[#64748B]">Se încarcă...</div>
          ) : bounties.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-[#64748B]">
              Nu există recompense active pe jucători.
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {bounties.map((bounty) => (
                <li
                  key={bounty.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <PlayerAvatar username={bounty.target} size={30} className="rounded-lg" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F8FAFC]">{bounty.target}</p>
                      <p className="truncate text-[11px] text-[#64748B]">
                        de <span className="text-[#94A3B8]">{bounty.placer}</span>
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#0C0E12] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[#F8FAFC]">
                    <Coins className="h-3 w-3 text-[#38BDF8]" />
                    {formatNumber(bounty.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {activeModal === 'clan' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="surface-panel animate-panel-in w-full max-w-sm rounded-2xl p-6"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Creează clan"
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">Creează clan</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#1A1E28] hover:text-[#F8FAFC]"
                aria-label="Închide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateClan} className="space-y-4">
              <div>
                <label htmlFor="clan-name" className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Nume clan
                </label>
                <input
                  id="clan-name"
                  type="text"
                  value={clanName}
                  onChange={(e) => setClanName(e.target.value)}
                  maxLength={24}
                  placeholder="ex. Frostborn"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/55"
                />
              </div>

              <div>
                <label htmlFor="clan-tag" className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Tag (2–5 caractere)
                </label>
                <input
                  id="clan-tag"
                  type="text"
                  value={clanTag}
                  onChange={(e) => setClanTag(e.target.value.toUpperCase())}
                  maxLength={5}
                  placeholder="ICE"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 font-mono text-sm uppercase text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/55"
                />
              </div>

              {clanError && <p className="text-xs text-red-300">{clanError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="rounded-xl border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Anulează
                </button>
                <button
                  type="submit"
                  disabled={clanSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0C0E12] hover:bg-[#E2E8F0] disabled:opacity-60"
                >
                  {clanSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Creează clan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeModal === 'bounty' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="surface-panel animate-panel-in w-full max-w-sm rounded-2xl p-6"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Pune bounty"
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">Pune bounty</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#1A1E28] hover:text-[#F8FAFC]"
                aria-label="Închide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBounty} className="space-y-4">
              <div>
                <label
                  htmlFor="bounty-target"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Țintă (username)
                </label>
                <input
                  id="bounty-target"
                  type="text"
                  value={bountyTarget}
                  onChange={(e) => setBountyTarget(e.target.value)}
                  maxLength={16}
                  placeholder="ex. Notch"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/55"
                />
              </div>

              <div>
                <label
                  htmlFor="bounty-amount"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Recompensă (disponibil: {formatNumber(user.coins)} coins)
                </label>
                <input
                  id="bounty-amount"
                  type="number"
                  min={1}
                  value={bountyAmount}
                  onChange={(e) => setBountyAmount(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#F8FAFC] outline-none focus:border-[#38BDF8]/55"
                />
              </div>

              {bountyError && <p className="text-xs text-red-300">{bountyError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="rounded-xl border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Anulează
                </button>
                <button
                  type="submit"
                  disabled={bountySubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0C0E12] hover:bg-[#E2E8F0] disabled:opacity-60"
                >
                  {bountySubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Plasează
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
