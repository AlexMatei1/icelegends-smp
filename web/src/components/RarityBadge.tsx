import type { Rarity } from '../types';

const RARITY_STYLES: Record<
  Rarity,
  { label: string; classes: string; dot: string; shimmer?: boolean }
> = {
  common: {
    label: 'Comun',
    classes: 'border-[#525E73]/55 bg-[#19202D] text-[#B8C1CF]',
    dot: '#9EA8B8',
  },
  frost: {
    label: 'Gheață',
    classes: 'border-[#7CC6FE]/45 bg-[#142538] text-[#CBE8FF]',
    dot: '#7CC6FE',
  },
  rare: {
    label: 'Rar',
    classes: 'border-[#3FA37A]/55 bg-[#132922] text-[#7BD9B2]',
    dot: '#3FA37A',
  },
  mythic: {
    label: 'Mitic',
    classes: 'border-[#9B6BCE]/65 bg-[#251A36] text-[#DFC4FA] shadow-rune',
    dot: '#C4A0EC',
    shimmer: true,
  },
  glacial: {
    label: 'Glacial',
    classes: 'border-[#D4AF37]/70 bg-[#2A2210] text-[#F3D58D] shadow-gold',
    dot: '#F3D58D',
    shimmer: true,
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
      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-[0.1em] ${cfg.classes} ${cfg.shimmer ? 'rarity-shimmer' : ''} ${className}`}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rotate-45 shrink-0"
        style={{ backgroundColor: cfg.dot }}
      />
      <span className="relative z-10">{cfg.label}</span>
    </span>
  );
}
