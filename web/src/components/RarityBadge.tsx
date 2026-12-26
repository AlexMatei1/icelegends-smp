const STYLES: Record<string, string> = {
  COMMON: 'bg-slate-500/20 text-slate-300 border-slate-400/30',
  UNCOMMON: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
  RARE: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
  EPIC: 'bg-purple-500/20 text-purple-300 border-purple-400/30',
  LEGENDARY: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  MYTHIC: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/50 shadow-[0_0_12px_rgba(217,70,239,0.25)]',
};

const LABELS: Record<string, string> = {
  COMMON: 'COMUN',
  UNCOMMON: 'NEOBIȘNUIT',
  RARE: 'RAR',
  EPIC: 'EPIC',
  LEGENDARY: 'LEGENDAR',
  MYTHIC: 'MITIC',
};

export function RarityBadge({ rarity }: { rarity: string }) {
  const key = rarity.toUpperCase();
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-display text-[10px] font-bold tracking-wider ${STYLES[key] || STYLES.COMMON}`}>
      {LABELS[key] || key}
    </span>
  );
}
