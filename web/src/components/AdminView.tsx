import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Loader2,
  Radio,
  RefreshCw,
  Search,
  Terminal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  api,
  ApiError,
  formatNumber,
  getRoleMeta,
  type AdminStats,
} from '../api';
import { PlayerAvatar } from './PlayerAvatar';

interface AdminViewProps {
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

interface ConsoleEntry {
  id: number;
  command: string;
  output: string;
  ok: boolean;
  time: string;
}

export function AdminView({ onNotify }: AdminViewProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [broadcastInput, setBroadcastInput] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const [commandInput, setCommandInput] = useState('');
  const [runningCommand, setRunningCommand] = useState(false);
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const logSeqRef = useRef(0);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const [playerSearch, setPlayerSearch] = useState('');

  const loadStats = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const data = await api.adminStats();
        setStats(data);
      } catch (err) {
        onNotify(
          err instanceof ApiError ? err.message : 'Nu s-au putut încărca datele staff.',
          'error',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify],
  );

  useEffect(() => {
    void loadStats(false);
  }, [loadStats]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs.length]);

  const filteredPlayers = useMemo(() => {
    const players = stats?.players ?? [];
    const query = playerSearch.trim().toLowerCase();
    if (!query) return players;
    return players.filter(
      (player) =>
        player.username.toLowerCase().includes(query) ||
        player.role.toLowerCase().includes(query),
    );
  }, [stats, playerSearch]);

  async function handleBroadcast(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = broadcastInput.trim();
    if (!message || sendingBroadcast) return;

    setSendingBroadcast(true);
    try {
      await api.adminBroadcast(message);
      setBroadcastInput('');
      onNotify('Anunțul a fost trimis către jucători.');
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : 'Nu s-a putut trimite anunțul.',
        'error',
      );
    } finally {
      setSendingBroadcast(false);
    }
  }

  async function handleCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const command = commandInput.trim();
    if (!command || runningCommand) return;

    setRunningCommand(true);
    const time = new Date().toLocaleTimeString('ro-RO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    try {
      const response = await api.adminConsole(command);
      logSeqRef.current += 1;
      setLogs((prev) => [
        ...prev.slice(-49),
        {
          id: logSeqRef.current,
          command,
          output: response.output || '(fără răspuns)',
          ok: response.ok,
          time,
        },
      ]);
      setCommandInput('');
    } catch (err) {
      logSeqRef.current += 1;
      setLogs((prev) => [
        ...prev.slice(-49),
        {
          id: logSeqRef.current,
          command,
          output: err instanceof ApiError ? err.message : 'Comanda a eșuat.',
          ok: false,
          time,
        },
      ]);
    } finally {
      setRunningCommand(false);
    }
  }

  if (loading && !stats) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-[#94A3B8]">
        <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-[#38BDF8]" />
        Se încarcă consola staff...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-panel-in">
      <section className="surface-panel grid grid-cols-1 divide-y divide-white/[0.06] rounded-2xl sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="px-6 py-5">
          <p className="text-xs font-medium text-[#94A3B8]">Jucători înregistrați</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#F8FAFC]">
            {formatNumber(stats?.totalUsers ?? 0)}
          </p>
        </div>

        <div className="px-6 py-5">
          <p className="text-xs font-medium text-[#94A3B8]">Monede în economie</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#F8FAFC]">
            {formatNumber(stats?.totalCoins ?? 0)}
          </p>
        </div>

        <div className="flex items-start justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-xs font-medium text-[#94A3B8]">Performanță Server</p>
            <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#F8FAFC]">
              {(stats?.tps ?? 20).toFixed(1)}
              <span className="ml-1.5 font-mono text-xs font-normal text-[#64748B]">TPS</span>
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              stats?.rconConnected
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                : 'border-white/[0.1] bg-white/[0.04] text-[#94A3B8]'
            }`}
          >
            {stats?.rconConnected ? (
              <Wifi className="h-3 w-3" />
            ) : (
              <WifiOff className="h-3 w-3" />
            )}
            {stats?.rconConnected ? 'RCON' : 'No RCON'}
          </span>
        </div>
      </section>

      <form
        onSubmit={handleBroadcast}
        className="surface-panel flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:px-5"
      >
        <div className="flex flex-1 items-center gap-3">
          <Radio className="h-4 w-4 shrink-0 text-[#38BDF8]" />
          <input
            type="text"
            value={broadcastInput}
            onChange={(e) => setBroadcastInput(e.target.value)}
            placeholder="Trimite un anunț global către toți jucătorii..."
            maxLength={240}
            className="w-full bg-transparent text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={sendingBroadcast || !broadcastInput.trim()}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#38BDF8] px-5 py-2.5 text-xs font-semibold text-[#071018] transition-colors hover:bg-[#7DD3FC] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#64748B]"
        >
          {sendingBroadcast && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Trimite anunț
        </button>
      </form>

      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#090B0F]">
        <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#13161D] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-4 w-4 text-[#38BDF8]" />
            <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">Consolă Server</h2>
          </div>
          <span className="font-mono text-[11px] text-[#64748B]">RCON · Paper 26.1.2</span>
        </div>

        <div className="h-64 overflow-y-auto px-5 py-4 font-mono text-xs leading-relaxed">
          {logs.length === 0 ? (
            <p className="text-[#64748B]">
              Consola este pregătită. Exemple: <span className="text-[#94A3B8]">list</span>,{' '}
              <span className="text-[#94A3B8]">tps</span>,{' '}
              <span className="text-[#94A3B8]">say Salut</span>.
            </p>
          ) : (
            <div className="space-y-3">
              {logs.map((entry) => (
                <div key={entry.id}>
                  <div className="flex items-center gap-2 text-[#7DD3FC]">
                    <span className="text-[#64748B]">[{entry.time}]</span>
                    <span>&gt;</span>
                    <span>{entry.command}</span>
                  </div>
                  <pre
                    className={`mt-1 whitespace-pre-wrap break-words pl-4 ${
                      entry.ok ? 'text-[#CBD5E1]' : 'text-red-300'
                    }`}
                  >
                    {entry.output}
                  </pre>
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          )}
        </div>

        <form
          onSubmit={handleCommand}
          className="flex items-center gap-3 border-t border-white/[0.07] bg-[#0C0E12] px-5 py-3"
        >
          <span className="font-mono text-sm text-[#38BDF8]">&gt;</span>
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="Introdu comanda..."
            className="flex-1 bg-transparent font-mono text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none"
          />
          <button
            type="submit"
            disabled={runningCommand || !commandInput.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1A1E28] px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-white/[0.2] disabled:opacity-50"
          >
            {runningCommand && <Loader2 className="h-3 w-3 animate-spin" />}
            Execută
          </button>
        </form>
      </section>

      <section className="surface-panel overflow-hidden rounded-2xl">
        <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Jucători <span className="ml-1 font-mono text-xs font-normal text-[#64748B]">({filteredPlayers.length})</span>
          </h2>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-52 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                placeholder="Filtrează..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#0C0E12] py-1.5 pl-8 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] outline-none focus:border-[#38BDF8]/50"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadStats(true)}
              disabled={refreshing}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0C0E12] text-[#94A3B8] transition-colors hover:border-white/[0.16] hover:text-[#F8FAFC]"
              aria-label="Reîmprospătează lista"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
                <th className="px-5 py-3">Jucător</th>
                <th className="px-5 py-3">Rol</th>
                <th className="px-5 py-3 text-right">Balanță</th>
                <th className="px-5 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filteredPlayers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-xs text-[#64748B]">
                    Niciun jucător găsit.
                  </td>
                </tr>
              ) : (
                filteredPlayers.map((player) => {
                  const roleMeta = getRoleMeta(player.role);
                  return (
                    <tr
                      key={player.username}
                      className="transition-colors hover:bg-[#1A1E28]/50"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <PlayerAvatar username={player.username} size={28} />
                          <span className="font-medium text-[#F8FAFC]">{player.username}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${roleMeta.className}`}
                        >
                          {roleMeta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-[#E2E8F0]">
                        {formatNumber(player.coins)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8]">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              player.online ? 'bg-[#22C55E]' : 'bg-[#64748B]'
                            }`}
                          />
                          {player.online ? 'Online' : 'Offline'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
