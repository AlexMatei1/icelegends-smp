import type { ReactNode } from 'react';

type FrameTone = 'slate' | 'gold' | 'frost' | 'crimson' | 'parchment' | 'violet';

interface RpgFrameProps {
  children: ReactNode;
  className?: string;
  tone?: FrameTone;
  ornate?: boolean;
  as?: 'div' | 'section' | 'article';
}

const TONE_CLASS: Record<FrameTone, string> = {
  slate: 'rpg-panel',
  gold: 'rpg-panel border-[#D4AF37]/50',
  frost: 'rpg-panel rpg-panel-frost',
  crimson: 'rpg-panel rpg-panel-crimson',
  parchment: 'rpg-panel-parchment',
  violet: 'rpg-panel rpg-panel-violet',
};

const RIVET_COLOR: Record<FrameTone, string> = {
  slate: '#D4AF37',
  gold: '#F3D58D',
  frost: '#7CC6FE',
  crimson: '#E36875',
  parchment: '#D4AF37',
  violet: '#C4A0EC',
};

export function RpgFrame({
  children,
  className = '',
  tone = 'slate',
  ornate = false,
  as = 'div',
}: RpgFrameProps) {
  const Tag = as;
  const rivet = RIVET_COLOR[tone];

  return (
    <Tag className={`${TONE_CLASS[tone]} ${className}`}>
      {/* Inner recessed double-hairline border */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[4px] rounded-[1px]"
        style={{
          border:
            tone === 'frost'
              ? '1px solid rgba(124, 198, 254, 0.14)'
              : tone === 'crimson'
                ? '1px solid rgba(200, 62, 77, 0.18)'
                : tone === 'violet'
                  ? '1px solid rgba(155, 107, 206, 0.18)'
                  : '1px solid rgba(212, 175, 55, 0.14)',
        }}
      />

      {ornate && (
        <>
          {/* Corner diamond rivets */}
          {(['top-0 left-0 -translate-x-1/2 -translate-y-1/2', 'top-0 right-0 translate-x-1/2 -translate-y-1/2', 'bottom-0 left-0 -translate-x-1/2 translate-y-1/2', 'bottom-0 right-0 translate-x-1/2 translate-y-1/2'] as const).map(
            (pos) => (
              <svg
                key={pos}
                aria-hidden="true"
                viewBox="0 0 12 12"
                className={`pointer-events-none absolute z-10 h-3 w-3 ${pos}`}
              >
                <path
                  d="M6 0.6 L11.4 6 L6 11.4 L0.6 6 Z"
                  fill="#0B0F17"
                  stroke={rivet}
                  strokeWidth="1.2"
                />
                <path d="M6 3.1 L8.9 6 L6 8.9 L3.1 6 Z" fill={rivet} />
              </svg>
            ),
          )}

          {/* Top & bottom center filigree crest pips */}
          <svg
            aria-hidden="true"
            viewBox="0 0 36 10"
            className="pointer-events-none absolute left-1/2 top-0 z-10 h-2.5 w-9 -translate-x-1/2 -translate-y-1/2"
          >
            <path d="M0 5 H12" stroke={rivet} strokeOpacity="0.65" strokeWidth="1" />
            <path d="M24 5 H36" stroke={rivet} strokeOpacity="0.65" strokeWidth="1" />
            <path d="M18 0.8 L22.5 5 L18 9.2 L13.5 5 Z" fill="#0B0F17" stroke={rivet} strokeWidth="1.2" />
            <circle cx="18" cy="5" r="1.3" fill={rivet === '#F3D58D' ? '#7CC6FE' : rivet} />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 8"
            className="pointer-events-none absolute bottom-0 left-1/2 z-10 h-2 w-6 -translate-x-1/2 translate-y-1/2"
          >
            <path d="M12 0.8 L15.5 4 L12 7.2 L8.5 4 Z" fill="#0B0F17" stroke={rivet} strokeWidth="1.1" />
          </svg>
        </>
      )}

      {children}
    </Tag>
  );
}

interface RpgDividerProps {
  label?: string;
  tone?: 'gold' | 'frost' | 'crimson';
  className?: string;
}

export function RpgDivider({ label, tone = 'gold', className = '' }: RpgDividerProps) {
  const lineGrad =
    tone === 'frost'
      ? 'from-transparent via-[#7CC6FE]/45 to-[#7CC6FE]/70'
      : tone === 'crimson'
        ? 'from-transparent via-[#C83E4D]/50 to-[#C83E4D]/75'
        : 'from-transparent via-[#7A5E1A] to-[#D4AF37]/80';

  const lineGradRight =
    tone === 'frost'
      ? 'from-[#7CC6FE]/70 via-[#7CC6FE]/45 to-transparent'
      : tone === 'crimson'
        ? 'from-[#C83E4D]/75 via-[#C83E4D]/50 to-transparent'
        : 'from-[#D4AF37]/80 via-[#7A5E1A] to-transparent';

  const accent = tone === 'frost' ? '#7CC6FE' : tone === 'crimson' ? '#C83E4D' : '#D4AF37';
  const centerGem = tone === 'gold' ? '#7CC6FE' : '#F3D58D';

  return (
    <div className={`flex items-center gap-3 ${className}`} role="separator">
      <span className={`h-px flex-1 bg-gradient-to-r ${lineGrad}`} />
      {label ? (
        <span className="inline-flex items-center gap-2 font-display text-[10px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
          <svg viewBox="0 0 8 8" className="h-2 w-2" aria-hidden="true">
            <path d="M4 0 L8 4 L4 8 L0 4 Z" fill={accent} />
          </svg>
          {label}
          <svg viewBox="0 0 8 8" className="h-2 w-2" aria-hidden="true">
            <path d="M4 0 L8 4 L4 8 L0 4 Z" fill={accent} />
          </svg>
        </span>
      ) : (
        <svg viewBox="0 0 28 12" className="h-3 w-7 shrink-0" aria-hidden="true">
          <path d="M1 6 L5 3.5 L5 8.5 Z" fill={accent} fillOpacity="0.6" />
          <path d="M27 6 L23 3.5 L23 8.5 Z" fill={accent} fillOpacity="0.6" />
          <path d="M14 0.8 L19.2 6 L14 11.2 L8.8 6 Z" fill="#0B0F17" stroke={accent} strokeWidth="1.2" />
          <path d="M14 3.2 L16.8 6 L14 8.8 L11.2 6 Z" fill={centerGem} />
        </svg>
      )}
      <span className={`h-px flex-1 bg-gradient-to-r ${lineGradRight}`} />
    </div>
  );
}

interface RpgSectionHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  icon?: ReactNode;
  right?: ReactNode;
  className?: string;
}

export function RpgSectionHeader({
  title,
  subtitle,
  eyebrow,
  icon,
  right,
  className = '',
}: RpgSectionHeaderProps) {
  return (
    <div className={className}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {icon && (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[#D4AF37]/45 bg-[#121826] shadow-[inset_0_1px_0_rgba(243,213,141,0.2),0_6px_16px_-8px_rgba(0,0,0,0.85)] text-[#D4AF37]">
              {icon}
            </div>
          )}
          <div>
            {eyebrow && (
              <p className="font-display text-[10px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]/80">
                {eyebrow}
              </p>
            )}
            <h1 className="font-display text-2xl font-bold tracking-wide text-[#EAE6DC] sm:text-[26px]">
              {title}
            </h1>
            {subtitle && <p className="mt-0.5 text-xs text-[#9EA8B8]">{subtitle}</p>}
          </div>
        </div>
        {right}
      </div>
      <RpgDivider className="mt-3.5" />
    </div>
  );
}

interface GuildCrestProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const CREST_SIZE = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-20 w-20',
} as const;

export function GuildCrest({ size = 'sm', className = '' }: GuildCrestProps) {
  return (
    <svg
      viewBox="0 0 64 72"
      className={`${CREST_SIZE[size]} shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.7)] ${className}`}
      aria-label="Blazonul Citadelei IceLegends"
      role="img"
    >
      <defs>
        <linearGradient id="ilGoldRim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F3D58D" />
          <stop offset="48%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#7A5E1A" />
        </linearGradient>
        <linearGradient id="ilShieldSlate" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1D2A42" />
          <stop offset="55%" stopColor="#111827" />
          <stop offset="100%" stopColor="#090D16" />
        </linearGradient>
        <linearGradient id="ilFrostRune" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#CBE8FF" />
          <stop offset="50%" stopColor="#7CC6FE" />
          <stop offset="100%" stopColor="#3B79AD" />
        </linearGradient>
      </defs>

      {/* Outer crown points */}
      <path
        d="M19 8 L25 2 L32 8 L39 2 L45 8"
        fill="none"
        stroke="url(#ilGoldRim)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Heater shield body */}
      <path
        d="M32 6 L56 13 V33 C56 49.5 45.5 60.5 32 67 C18.5 60.5 8 49.5 8 33 V13 Z"
        fill="url(#ilShieldSlate)"
        stroke="url(#ilGoldRim)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Inner double bezel */}
      <path
        d="M32 11.5 L50.5 17 V32.8 C50.5 46 42.3 55 32 60.6 C21.7 55 13.5 46 13.5 32.8 V17 Z"
        fill="none"
        stroke="#D4AF37"
        strokeOpacity="0.4"
        strokeWidth="1"
      />
      {/* Crossed Nordic spears / rune shafts */}
      <path
        d="M21 23 L43 45 M43 23 L21 45"
        stroke="#D4AF37"
        strokeOpacity="0.58"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Center frost rune vertical spear */}
      <path
        d="M32 16 V52"
        stroke="url(#ilFrostRune)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Chevron rune crossbar */}
      <path
        d="M22 30 L32 21 L42 30 M22 40 L32 49 L42 40"
        fill="none"
        stroke="url(#ilFrostRune)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Central glacial diamond */}
      <path
        d="M32 26.5 L39.5 35 L32 43.5 L24.5 35 Z"
        fill="#0B0F17"
        stroke="url(#ilGoldRim)"
        strokeWidth="1.8"
      />
      <path d="M32 29.8 L36.6 35 L32 40.2 L27.4 35 Z" fill="url(#ilFrostRune)" />
    </svg>
  );
}

interface WaxSealProps {
  className?: string;
  label?: string;
}

export function WaxSeal({ className = '', label = 'IV' }: WaxSealProps) {
  return (
    <div
      className={`relative flex h-12 w-12 shrink-0 items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 56 56" className="h-full w-full drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)]">
        <defs>
          <radialGradient id="ilWaxGrad" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#DC5765" />
            <stop offset="55%" stopColor="#A92E3C" />
            <stop offset="100%" stopColor="#651822" />
          </radialGradient>
        </defs>
        {/* Organic scalloped wax outline */}
        <path
          d="M28 3 C33 3 36 6 41 7 C46 8 48 13 51 17 C54 22 52 27 53 32 C54 37 49 41 46 45 C42 49 38 52 33 52 C28 53 23 53 18 50 C13 48 9 45 7 40 C5 35 2 31 4 25 C5 20 7 15 11 11 C15 7 22 3 28 3 Z"
          fill="url(#ilWaxGrad)"
          stroke="#4A1118"
          strokeWidth="1.2"
        />
        <circle cx="28" cy="28" r="16.5" fill="none" stroke="#6E1924" strokeWidth="2.2" />
        <circle cx="28" cy="28" r="14.5" fill="none" stroke="#E88B95" strokeOpacity="0.32" strokeWidth="0.9" />
      </svg>
      <span className="absolute font-display text-[11px] font-extrabold tracking-widest text-[#F7D7DC] drop-shadow-[0_1px_1px_rgba(40,8,12,0.9)]">
        {label}
      </span>
    </div>
  );
}
