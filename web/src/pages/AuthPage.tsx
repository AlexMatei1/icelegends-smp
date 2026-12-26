import { useState } from 'react';
import { Snowflake, ShieldCheck, KeyRound } from 'lucide-react';
import { apiFetch, setToken, UserSummary } from '../lib/api';

export function AuthPage({ onAuth }: { onAuth: (user: UserSummary) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [linkCode, setLinkCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const path = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { username, password, platform: 'web', deviceName: 'Web Portal' }
          : { username, password, linkCode: linkCode || undefined, platform: 'web', deviceName: 'Web Portal' };
      const res = await apiFetch<{ token: string; user: UserSummary }>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setToken(res.token);
      onAuth(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="ice-card w-full max-w-md p-8 shadow-[0_0_60px_rgba(100,223,223,0.12)]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-400/10">
            <Snowflake className="h-7 w-7 text-[#64DFDF]" />
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-wide text-white">
            ICELEGENDS <span className="text-[#64DFDF]">SMP RPG</span>
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Portal Jucători · Second-Screen HUD · Admin Command Center
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'login' ? 'bg-[#64DFDF] text-[#020810]' : 'text-slate-400 hover:text-white'
            }`}
          >
            Autentificare
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'register' ? 'bg-[#64DFDF] text-[#020810]' : 'text-slate-400 hover:text-white'
            }`}
          >
            Cont Nou
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Username Minecraft</label>
            <input
              className="ice-input"
              placeholder="ex: Matei"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Parolă</label>
            <input
              type="password"
              className="ice-input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {mode === 'register' && (
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <KeyRound className="h-3.5 w-3.5 text-[#64DFDF]" />
                Cod /registerweb (opțional în dev)
              </label>
              <input
                className="ice-input"
                placeholder="Cod de 6 cifre din joc"
                value={linkCode}
                onChange={(e) => setLinkCode(e.target.value)}
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="ice-btn-primary w-full py-2.5">
            <ShieldCheck className="h-4 w-4" />
            {loading ? 'Se procesează...' : mode === 'login' ? 'Intră în Portal' : 'Creează IceLegends ID'}
          </button>
        </form>
      </div>
    </div>
  );
}
