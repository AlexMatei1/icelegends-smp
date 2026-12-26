import type { Rarity } from '../types';

const RARITY_STYLES: Record<Rarity, { label: string; classes: string }> = {
  common: {
    label: 'Comun',
    classes: 'border-slate-400/30 bg-slate-400/10 text-slate-300',
  },
  frost: {
    label: 'Gheață',
    classes: 'border-[#64DFDF]/40 bg-[#64DFDF]/10 text-[#64DFDF]',
  },
  rare: {
    label: 'Rar',
    classes: 'border-indigo-400/40 bg-indigo-400/15 text-indigo-300',
  },
  mythic: {
    label: 'Mitic',
    classes: 'border-[#D946EF]/45 bg-[#D946EF]/15 text-[#F0ABFC] shadow-mythic',
  },
  glacial: {
    label: 'Glacial',
    classes: 'border-[#FFD580]/50 bg-[#FFD580]/15 text-[#FFD580] shadow-gold',
  },
};

interface RarityBadgeProps {
  rarity: Rarity;
  className?: string;
}

export function RarityBadge({ rarity, className = '' }: RarityBadgeProps) {
  const cfg = RARITY_STYLES[rarity];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${cfg.classes} ${className}`}
    >
      {cfg.label}
    </span>
  );
}
