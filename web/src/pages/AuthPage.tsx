import { useState, type FormEvent } from 'react';
import { KeyRound, Link2, Mail, ShieldCheck, User } from 'lucide-react';
import { GuildCrest, RpgDivider, RpgFrame, WaxSeal } from '../components/RpgFrame';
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
    <div className="relative z-10 min-h-screen flex items-center justify-center px-4 py-12">
      {/* Subtle vaulted gate halo behind the crest */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 flex items-center justify-center"
      >
        <div className="h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(212,175,55,0.06)_0%,rgba(124,198,254,0.035)_40%,transparent_72%)]" />
      </div>

      <div className="relative w-full max-w-[440px]">
        {/* Citadel Gate Header */}
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <GuildCrest size="xl" />
          </div>
          <p className="font-display text-[10px] font-bold uppercase tracking-[0.34em] text-[#D4AF37]/85">
            Regatul de Gheață · Ediția IV
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold tracking-[0.12em] text-[#EAE6DC] sm:text-4xl">
            ICE<span className="text-[#D4AF37]">LEGENDS</span>
          </h1>
          <RpgDivider className="mx-auto mt-3 max-w-[260px]" label="SMP RPG" />
          <p className="mt-2.5 text-xs text-[#9EA8B8]">
            Poarta Citadelei · Piața de Gheață, Extractoare, Licitații &amp; Cronica Eroului
          </p>
        </div>

        {/* Ornate Gate Panel */}
        <RpgFrame ornate tone="gold" className="p-6 sm:p-8">
          {/* Carved Mode Switch */}
          <div className="rpg-panel-recessed mb-6 grid grid-cols-2 gap-1 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={
                mode === 'login'
                  ? 'rpg-subtab-active justify-center py-2.5'
                  : 'rpg-subtab justify-center border-transparent bg-transparent py-2.5'
              }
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
                mode === 'register'
                  ? 'rpg-subtab-active justify-center py-2.5'
                  : 'rpg-subtab justify-center border-transparent bg-transparent py-2.5'
              }
            >
              Cont Nou
            </button>
          </div>

          {error && (
            <div className="mb-5 rounded-[2px] border border-[#C83E4D]/60 bg-[#291418] px-3.5 py-2.5 text-xs text-[#F2B5BC]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'login' ? (
              <div>
                <label className="mb-1.5 block font-display text-[11px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                  Nume sau Email
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#D4AF37]/75" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="ex: FrostKnight sau erou@icelegends.ro"
                    className="rpg-input pl-9"
                  />
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1.5 block font-display text-[11px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                    Username Minecraft (3–16)
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#D4AF37]/75" />
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={16}
                      pattern="^[A-Za-z0-9_]{3,16}$"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="FrostKnight"
                      className="rpg-input pl-9"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block font-display text-[11px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#D4AF37]/75" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="jucator@icelegends.ro"
                      className="rpg-input pl-9"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block font-display text-[11px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                Parolă {mode === 'register' && <span className="font-sans normal-case tracking-normal text-[#9EA8B8]">(minim 8 caractere)</span>}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#D4AF37]/75" />
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  maxLength={72}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="rpg-input pl-9"
                />
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-display font-bold uppercase tracking-[0.12em] text-[#D4AF37]/85">
                    Cod /registerweb
                  </span>
                  <span className="text-[#7CC6FE]">Sincronizare MC (opțional)</span>
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#7CC6FE]/80" />
                  <input
                    type="text"
                    maxLength={12}
                    value={registerWebCode}
                    onChange={(e) => setRegisterWebCode(e.target.value.toUpperCase())}
                    placeholder="ex: ICE94X"
                    className="rpg-input pl-9 font-mono uppercase tracking-[0.18em]"
                  />
                </div>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="rpg-btn-gold w-full py-3 text-[13px] tracking-[0.16em]"
              >
                <span className="h-1.5 w-1.5 rotate-45 bg-[#191205]/70" aria-hidden="true" />
                {submitting
                  ? 'Se deschid porțile...'
                  : mode === 'login'
                    ? 'Intră în Citadelă'
                    : 'Înscrie-te în Ordin'}
                <span className="h-1.5 w-1.5 rotate-45 bg-[#191205]/70" aria-hidden="true" />
              </button>
            </div>
          </form>

          <RpgDivider className="my-5" />

          <div className="flex items-center gap-3">
            <WaxSeal label="IV" className="h-10 w-10" />
            <div className="text-[11px] leading-relaxed text-[#9EA8B8]">
              <p className="flex items-center gap-1.5 font-semibold text-[#EAE6DC]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#3FA37A]" />
                Sesiune Pecetluită JWT
              </p>
              <p>
                După intrare poți genera codul{' '}
                <span className="font-mono text-[#7CC6FE]">/linkweb</span> direct din Foaia Eroului.
              </p>
            </div>
          </div>
        </RpgFrame>

        <p className="mt-5 text-center font-display text-[10px] uppercase tracking-[0.26em] text-[#6B7689]">
          Forged in Frost &amp; Antique Gold · IceLegends SMP
        </p>
      </div>
    </div>
  );
}
