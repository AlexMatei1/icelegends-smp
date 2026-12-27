import { useState, type FormEvent } from 'react';
import { KeyRound, Link2, Mail, ShieldCheck, User } from 'lucide-react';
import { McBookIcon, McCrystalIcon } from '../components/McIcons';
import { McCrest, McDivider, McWindow } from '../components/RpgFrame';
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
    <div className="relative z-10 flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* Crisp Minecraft Snowy Citadel Horizon Panorama */}
      <svg
        viewBox="0 0 1200 320"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-[42vh] w-full opacity-55"
        aria-hidden="true"
      >
        {/* Distant pixel mountain silhouette */}
        <polygon points="0,320 120,120 260,320" fill="#182436" />
        <polygon points="120,120 160,180 100,190" fill="#5D84AB" />
        <polygon points="220,320 380,88 540,320" fill="#1C2A40" />
        <polygon points="380,88 430,152 360,164" fill="#7EA6CC" />
        <polygon points="680,320 845,98 1010,320" fill="#1C2A40" />
        <polygon points="845,98 898,162 820,170" fill="#7EA6CC" />
        <polygon points="940,320 1090,130 1240,320" fill="#182436" />
        {/* Citadel silhouette center */}
        <rect x="490" y="210" width="220" height="110" fill="#141923" />
        <rect x="470" y="165" width="40" height="155" fill="#1D2432" />
        <rect x="690" y="165" width="40" height="155" fill="#1D2432" />
        <rect x="575" y="128" width="50" height="192" fill="#232B3B" />
        <rect x="596" y="10" width="8" height="122" fill="#55FFFF" opacity="0.25" />
        <rect x="594" y="152" width="12" height="18" fill="#55FFFF" opacity="0.7" />
        <rect x="486" y="190" width="8" height="14" fill="#FACC15" opacity="0.6" />
        <rect x="706" y="190" width="8" height="14" fill="#FACC15" opacity="0.6" />
        {/* Ground snow line */}
        <rect x="0" y="286" width="1200" height="34" fill="#223044" />
        <rect x="0" y="282" width="1200" height="6" fill="#6D94B8" />
      </svg>

      <div className="relative z-10 w-full max-w-[440px]">
        {/* Minecraft Title Screen Logo + Splash */}
        <div className="mb-7 text-center">
          <div className="mx-auto mb-3 flex items-center justify-center gap-3">
            <McCrest className="h-14 w-14 mc-float" />
          </div>
          <div className="relative inline-block">
            <h1
              className="font-pixel text-3xl font-bold tracking-wider text-white sm:text-4xl"
              style={{
                textShadow: '0 4px 0 #090B10, 4px 4px 0 #1E293B',
              }}
            >
              ICE<span className="text-[#55FFFF]">LEGENDS</span>
            </h1>
            <span
              className="pointer-events-none absolute -right-4 -bottom-4 -rotate-6 font-pixel text-[10px] font-bold text-[#FFFF55] mc-pulse sm:-right-8"
              style={{ textShadow: '2px 2px 0 #3B2304' }}
            >
              SMP RPG v4!
            </span>
          </div>
          <p className="mt-5 font-pixel text-[10px] uppercase tracking-[0.2em] text-[#94A3B8]">
            Citadela Nordului · Poarta Principală
          </p>
        </div>

        {/* Minecraft Deepslate Gate GUI Window */}
        <McWindow tone="slate" className="p-5 sm:p-6">
          {/* Attached-style Mode Switch */}
          <div className="mc-panel-inset mb-5 grid grid-cols-2 gap-1.5 p-1.5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={mode === 'login' ? 'mc-btn-ice py-2 text-[11px]' : 'mc-btn py-2 text-[11px]'}
            >
              Autentificare
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={
                mode === 'register' ? 'mc-btn-gold py-2 text-[11px]' : 'mc-btn py-2 text-[11px]'
              }
            >
              Cont Nou
            </button>
          </div>

          {error && (
            <div className="mc-window-crimson mb-4 border-2 border-[#FF5555] px-3 py-2 text-xs text-[#FECACA]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'login' ? (
              <div>
                <label className="mb-1.5 block font-pixel text-[10px] font-bold uppercase text-[#55FFFF] mc-text-shadow-sm">
                  Nume sau Email
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="FrostKnight sau erou@icelegends.ro"
                    className="mc-input pl-9"
                  />
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1.5 block font-pixel text-[10px] font-bold uppercase text-[#55FFFF] mc-text-shadow-sm">
                    Username Minecraft (3–16)
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={16}
                      pattern="^[A-Za-z0-9_]{3,16}$"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="FrostKnight"
                      className="mc-input pl-9"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block font-pixel text-[10px] font-bold uppercase text-[#55FFFF] mc-text-shadow-sm">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="jucator@icelegends.ro"
                      className="mc-input pl-9"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block font-pixel text-[10px] font-bold uppercase text-[#55FFFF] mc-text-shadow-sm">
                Parolă{' '}
                {mode === 'register' && (
                  <span className="font-sans text-[11px] font-normal normal-case text-[#94A3B8]">
                    (minim 8 caractere)
                  </span>
                )}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  maxLength={72}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mc-input pl-9"
                />
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1.5 flex items-center justify-between text-[10px]">
                  <span className="font-pixel font-bold uppercase text-[#FFAA00] mc-text-shadow-sm">
                    Cod /registerweb
                  </span>
                  <span className="text-[#55FFFF]">opțional</span>
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#55FFFF]" />
                  <input
                    type="text"
                    maxLength={12}
                    value={registerWebCode}
                    onChange={(e) => setRegisterWebCode(e.target.value.toUpperCase())}
                    placeholder="ex: ICE94X"
                    className="mc-input pl-9 font-mono uppercase tracking-[0.2em]"
                  />
                </div>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className={
                  mode === 'login' ? 'mc-btn-ice w-full py-3 text-xs' : 'mc-btn-gold w-full py-3 text-xs'
                }
              >
                <McCrystalIcon className="h-4 w-4" />
                {submitting
                  ? 'Se deschid porțile...'
                  : mode === 'login'
                    ? 'Intră în Citadelă'
                    : 'Creează Contul'}
              </button>
            </div>
          </form>

          <McDivider className="my-5" />

          <div className="mc-tooltip flex items-center gap-3 p-3 text-xs">
            <McBookIcon className="h-7 w-7 shrink-0" />
            <div className="leading-snug">
              <p className="flex items-center gap-1.5 font-pixel text-[10px] font-bold text-[#55FF55]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Sesiune Securizată JWT
              </p>
              <p className="mt-0.5 text-[11px] text-[#CBD5E1]">
                După conectare generezi codul{' '}
                <span className="font-mono text-[#55FFFF]">/linkweb</span> din Turnul Codexului.
              </p>
            </div>
          </div>
        </McWindow>

        <p className="mt-4 text-center font-pixel text-[9px] uppercase tracking-widest text-[#64748B]">
          IceLegends SMP RPG v4 · Deepslate &amp; Glacial Edition
        </p>
      </div>
    </div>
  );
}
