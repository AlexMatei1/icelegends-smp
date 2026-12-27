import type { ReactNode } from 'react';

type WindowTone = 'slate' | 'frost' | 'gold' | 'purple' | 'crimson' | 'wood';

const WINDOW_CLASS: Record<WindowTone, string> = {
  slate: 'mc-window',
  frost: 'mc-window-frost',
  gold: 'mc-window-gold',
  purple: 'mc-window-purple',
  crimson: 'mc-window-crimson',
  wood: 'mc-window-wood',
};

interface McWindowProps {
  children: ReactNode;
  tone?: WindowTone;
  className?: string;
  as?: 'div' | 'section' | 'article';
}

export function McWindow({ children, tone = 'slate', className = '', as = 'div' }: McWindowProps) {
  const Tag = as;
  return <Tag className={`${WINDOW_CLASS[tone]} ${className}`}>{children}</Tag>;
}

interface McWindowHeaderProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  badge?: string;
  right?: ReactNode;
  accent?: 'ice' | 'gold' | 'purple' | 'red' | 'green';
}

const ACCENT_HEX: Record<NonNullable<McWindowHeaderProps['accent']>, string> = {
  ice: '#55FFFF',
  gold: '#FFAA00',
  purple: '#D8B4FE',
  red: '#FF5555',
  green: '#55FF55',
};

export function McWindowHeader({
  title,
  subtitle,
  icon,
  badge,
  right,
  accent = 'ice',
}: McWindowHeaderProps) {
  const accentHex = ACCENT_HEX[accent];

  return (
    <div className="mc-window p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          {icon && (
            <div className="mc-slot flex h-12 w-12 shrink-0 items-center justify-center">
              {icon}
            </div>
          )}
          <div>
            {badge && (
              <p
                className="font-pixel text-[10px] font-bold uppercase tracking-widest mc-text-shadow-sm"
                style={{ color: accentHex }}
              >
                {badge}
              </p>
            )}
            <h1 className="font-pixel text-lg font-bold tracking-wide text-white mc-text-shadow sm:text-xl">
              {title}
            </h1>
            {subtitle && <p className="mt-0.5 text-xs text-[#94A3B8]">{subtitle}</p>}
          </div>
        </div>
        {right}
      </div>
    </div>
  );
}

export function McDivider({ className = '' }: { className?: string }) {
  return (
    <div
      className={`h-[3px] w-full bg-[#090B10] shadow-[0_1px_0_#394256] ${className}`}
      role="separator"
    />
  );
}

export function McCrest({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`shrink-0 ${className}`}
      aria-label="IceLegends Crest"
      role="img"
    >
      {/* Shield outline */}
      <rect x="2" y="1" width="12" height="9" fill="#090B10" />
      <rect x="3" y="10" width="10" height="2" fill="#090B10" />
      <rect x="4" y="12" width="8" height="2" fill="#090B10" />
      <rect x="6" y="14" width="4" height="1" fill="#090B10" />
      {/* Gold trim */}
      <rect x="3" y="2" width="10" height="8" fill="#EAB308" />
      <rect x="4" y="10" width="8" height="2" fill="#CA8A04" />
      <rect x="5" y="12" width="6" height="1" fill="#A16207" />
      <rect x="7" y="13" width="2" height="1" fill="#713F12" />
      {/* Dark deepslate core */}
      <rect x="4" y="3" width="8" height="7" fill="#1D212B" />
      <rect x="5" y="10" width="6" height="2" fill="#12151D" />
      {/* Cyan frost crystal cross */}
      <rect x="7" y="3" width="2" height="8" fill="#38BDF8" />
      <rect x="4" y="6" width="8" height="2" fill="#38BDF8" />
      <rect x="7" y="5" width="2" height="4" fill="#A5F3FC" />
      <rect x="6" y="6" width="4" height="2" fill="#A5F3FC" />
      <rect x="7" y="6" width="2" height="2" fill="#FFFFFF" />
      {/* Top crown shine */}
      <rect x="3" y="2" width="3" height="1" fill="#FEF08A" />
      <rect x="10" y="2" width="3" height="1" fill="#FEF08A" />
    </svg>
  );
}
