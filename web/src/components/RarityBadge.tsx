import type { Rarity } from '../types';

export const RARITY_CONFIG: Record<
  Rarity,
  {
    label: string;
    textHex: string;
    borderHex: string;
    bgHex: string;
    slotGlow: string;
  }
> = {
  common: {
    label: 'Comun',
    textHex: '#CBD5E1',
    borderHex: '#475569',
    bgHex: '#1A1F2B',
    slotGlow: 'rgba(148,163,184,0.16)',
  },
  frost: {
    label: 'Gheață',
    textHex: '#55FFFF',
    borderHex: '#38BDF8',
    bgHex: '#102433',
    slotGlow: 'rgba(85,255,255,0.28)',
  },
  rare: {
    label: 'Rar',
    textHex: '#55FF55',
    borderHex: '#22C55E',
    bgHex: '#0F2618',
    slotGlow: 'rgba(85,255,85,0.26)',
  },
  mythic: {
    label: 'Mitic',
    textHex: '#FF55FF',
    borderHex: '#A855F7',
    bgHex: '#241233',
    slotGlow: 'rgba(192,132,252,0.34)',
  },
  glacial: {
    label: 'Glacial',
    textHex: '#FFAA00',
    borderHex: '#FACC15',
    bgHex: '#291E08',
    slotGlow: 'rgba(250,204,21,0.35)',
  },
};

interface RarityBadgeProps {
  rarity: Rarity;
  className?: string;
}

export function RarityBadge({ rarity, className = '' }: RarityBadgeProps) {
  const cfg = RARITY_CONFIG[rarity];
  return (
    <span
      className={`inline-flex items-center gap-1 border-2 px-1.5 py-0.5 font-pixel text-[9px] font-bold uppercase tracking-wider mc-text-shadow-sm ${className}`}
      style={{
        color: cfg.textHex,
        borderColor: cfg.borderHex,
        backgroundColor: cfg.bgHex,
      }}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0"
        style={{ backgroundColor: cfg.textHex }}
      />
      {cfg.label}
    </span>
  );
}
