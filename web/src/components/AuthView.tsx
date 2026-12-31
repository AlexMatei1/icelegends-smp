import { useId, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Lock, Shield, Sparkles, User as UserIcon } from 'lucide-react';
import { api, ApiError, type User } from '../api';

interface AuthViewProps {
  onAuthenticated: (token: string, user: User) => void;
}

export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="10"
        fill="#13161D"
        stroke="rgba(255,255,255,0.12)"
      />
      <path
        d="M18 7L27 14.5L18 29L9 14.5L18 7Z"
        fill={`url(#${gradientId})`}
        stroke="rgba(255,255,255,0.24)"
        strokeWidth="0.9"
      />
      <path
        d="M18 7V29M9 14.5H27"
        stroke="rgba(12,14,18,0.45)"
        strokeWidth="0.9"
      />
      <defs>
        <linearGradient
          id={gradientId}
          x1="11"
          y1="8"
          x2="25"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#F8FAFC" />
          <stop offset="0.55" stopColor="#7DD3FC" />
          <stop offset="1" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('Completează numele de utilizator și parola.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const response =
        mode === 'login'
          ? await api.login(trimmedUser, password)
          : await api.register(trimmedUser, password);
      onAuthenticated(response.token, response.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Autentificarea a eșuat. Încearcă din nou.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0C0E12] px-4 py-12">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(680px circle at 50% 16%, rgba(56, 189, 248, 0.1), transparent 65%)',
        }}
      />

      <div className="relative w-full max-w-[420px] animate-panel-in">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandMark className="mb-4 h-12 w-12" />
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-3 py-1 text-[11px] font-medium text-[#7DD3FC]">
            <Sparkles className="h-3 w-3 text-[#38BDF8]" />
            <span>Panou RPG Survival</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC]">
            ICELEGENDS SMP
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Server Minecraft Java · Medieval Fantasy RPG
          </p>
        </div>

        <div className="surface-panel rounded-2xl p-6 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.75)] sm:p-7">
          <div className="mb-6 grid grid-cols-2 rounded-xl border border-white/[0.08] bg-[#0C0E12] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-[#1A1E28] text-[#F8FAFC] shadow-sm'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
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
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-[#1A1E28] text-[#F8FAFC] shadow-sm'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Înregistrare
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="auth-username"
                className="mb-1.5 block text-xs font-medium text-[#CBD5E1]"
              >
                Nume Minecraft
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ex. KaelenFrost"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0C0E12] py-2.5 pl-10 pr-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition-colors focus:border-[#38BDF8]/70"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-medium text-[#CBD5E1]"
              >
                Parolă
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0C0E12] py-2.5 pl-10 pr-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition-colors focus:border-[#38BDF8]/70"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-400/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#38BDF8] py-2.5 text-sm font-semibold text-[#0C0E12] transition-colors hover:bg-[#7DD3FC] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Intră în panou' : 'Creează cont'}
            </button>
          </form>

          <div className="mt-5 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0C0E12]/70 px-3 py-2 text-[11px] text-[#94A3B8]">
            <Shield className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
            <span>
              Folosește numele tău exact de pe server pentru sincronizarea profilului RPG.
            </span>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-[#94A3B8]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
          <span className="font-mono text-[#E2E8F0]">mc.ice4legends.com</span>
          <span className="text-[#64748B]">·</span>
          <span>Paper 1.21+ · RPG Survival</span>
        </div>
      </div>
    </div>
  );
}
