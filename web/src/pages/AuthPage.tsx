import { useState, type FormEvent } from 'react';
import { Snowflake, ShieldCheck, KeyRound, Mail, User, Sparkles, Link2 } from 'lucide-react';
import { api, getErrorMessage, setTokens } from '../lib/api';
import type { UserSummary } from '../types';

interface AuthPageProps {
  onAuthenticated: (user: UserSummary) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [registerWebCode, setRegisterWebCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ identifier: identifier.trim(), password });
        setTokens(res.accessToken, res.refreshToken);
        onAuthenticated(res.user);
      } else {
        const res = await api.register({
          username: username.trim(),
          email: email.trim(),
          password,
        });
        setTokens(res.accessToken, res.refreshToken);
        if (registerWebCode.trim()) {
          sessionStorage.setItem('il_pending_mc_code', registerWebCode.trim().toUpperCase());
        }
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#64DFDF]/40 bg-[#071426]/90 shadow-aurora">
            <Snowflake className="h-9 w-9 text-[#64DFDF]" />
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">
            IceLegends <span className="text-[#64DFDF]">SMP RPG</span>
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Panou Web v4 · Piața de Gheață, Extractoare, Licitații &amp; Live HUD
          </p>
        </div>

        <div className="glass-card p-6 sm:p-7">
          <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl bg-[#020810]/70 p-1 border border-[#64DFDF]/15">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'login'
                  ? 'bg-[#64DFDF]/20 text-[#64DFDF] border border-[#64DFDF]/40'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Autentificare
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'register'
                  ? 'bg-[#64DFDF]/20 text-[#64DFDF] border border-[#64DFDF]/40'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Cont Nou
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-[#FF5E7E]/40 bg-[#FF5E7E]/10 px-3.5 py-2.5 text-xs text-[#FF5E7E]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'login' ? (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Username sau Email
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64DFDF]/70" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="ex: FrostKnight sau jucator@icelegends.ro"
                    className="input-aurora pl-9"
                  />
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                    Username Minecraft (3–16 caractere, A-Z, 0-9, _)
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64DFDF]/70" />
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={16}
                      pattern="^[A-Za-z0-9_]{3,16}$"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="FrostKnight"
                      className="input-aurora pl-9"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">Email</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64DFDF]/70" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="jucator@icelegends.ro"
                      className="input-aurora pl-9"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                Parolă {mode === 'register' && '(minim 8 caractere)'}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64DFDF]/70" />
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  maxLength={72}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-aurora pl-9"
                />
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#94A3B8]">
                  <span>Cod /registerweb (opțional)</span>
                  <span className="text-[11px] text-[#64DFDF]">Sincronizare MC</span>
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#64DFDF]/70" />
                  <input
                    type="text"
                    maxLength={12}
                    value={registerWebCode}
                    onChange={(e) => setRegisterWebCode(e.target.value.toUpperCase())}
                    placeholder="ex: ICE94X (poți lega contul și din HUD)"
                    className="input-aurora pl-9 uppercase tracking-wider font-mono"
                  />
                </div>
              </div>
            )}

            <button type="submit" disabled={submitting} className="btn-aurora w-full py-2.5">
              <Sparkles className="h-4 w-4" />
              {submitting
                ? 'Se procesează...'
                : mode === 'login'
                  ? 'Intră în IceLegends'
                  : 'Creează Contul'}
            </button>
          </form>

          <div className="mt-5 flex items-center gap-2 rounded-xl border border-[#64DFDF]/15 bg-[#020810]/50 px-3 py-2 text-[11px] text-[#94A3B8]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#64FFDA]" />
            <span>
              Sesiune securizată JWT + refresh automat. După autentificare poți genera codul
              <span className="mx-1 font-mono text-[#64DFDF]">/linkweb</span> direct din HUD.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
