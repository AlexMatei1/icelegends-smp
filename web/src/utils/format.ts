const RO_LOCALE = 'ro-RO';
const RO_TIMEZONE = 'Europe/Bucharest';

const defaultNumberFormatter = new Intl.NumberFormat(RO_LOCALE);

const compactNumberFormatter = new Intl.NumberFormat(RO_LOCALE, {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const dateFormatterRo = new Intl.DateTimeFormat(RO_LOCALE, {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: RO_TIMEZONE,
});

const dateTimeFormatterRo = new Intl.DateTimeFormat(RO_LOCALE, {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: RO_TIMEZONE,
});

function toValidDate(input: string | Date | number | null | undefined): Date | null {
  if (input === null || input === undefined || input === '') return null;
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatNumber(
  value: number | null | undefined,
  options?: Intl.NumberFormatOptions,
): string {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  if (!options) {
    return defaultNumberFormatter.format(numeric);
  }
  return new Intl.NumberFormat(RO_LOCALE, options).format(numeric);
}

export function formatCompactNumber(value: number | null | undefined): string {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return compactNumberFormatter.format(numeric);
}

export function formatGalbeni(amount: number | null | undefined): string {
  return `${formatNumber(amount)} Galbeni`;
}

export function formatDateRo(iso: string | Date | number | null | undefined): string {
  const date = toValidDate(iso);
  if (!date) return '—';
  return dateFormatterRo.format(date);
}

export function formatDateTimeRo(iso: string | Date | number | null | undefined): string {
  const date = toValidDate(iso);
  if (!date) return '—';
  return dateTimeFormatterRo.format(date);
}

export function formatRelativeTimeRo(iso: string | Date | number | null | undefined): string {
  const date = toValidDate(iso);
  if (!date) return '—';

  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  const isFuture = diffSeconds > 0;

  if (absSeconds < 45) {
    return 'chiar acum';
  }

  const minutes = Math.round(absSeconds / 60);
  if (minutes < 60) {
    const unit = minutes === 1 ? '1 minut' : `${minutes} minute`;
    return isFuture ? `peste ${unit}` : `acum ${unit}`;
  }

  const hours = Math.round(absSeconds / 3600);
  if (hours < 24) {
    const unit = hours === 1 ? '1 oră' : `${hours} ore`;
    return isFuture ? `peste ${unit}` : `acum ${unit}`;
  }

  const days = Math.round(absSeconds / 86400);
  if (days === 1) {
    return isFuture ? 'mâine' : 'ieri';
  }
  if (days < 30) {
    const unit = `${days} zile`;
    return isFuture ? `peste ${unit}` : `acum ${unit}`;
  }

  return formatDateRo(date);
}

export function formatDurationRo(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '0s';
  }

  const total = Math.floor(seconds);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}z`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 && days === 0) parts.push(`${minutes}m`);
  if (secs > 0 && days === 0 && hours === 0) parts.push(`${secs}s`);

  return parts.length > 0 ? parts.join(' ') : '0s';
}

export type ItemRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic'
  | 'glacial_relic';

export interface RarityMeta {
  id: ItemRarity;
  label: string;
  hex: string;
  textClass: string;
  borderClass: string;
  bgClass: string;
  badgeClass: string;
  glowClass: string;
}

export const RARITY_ORDER: readonly ItemRarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'mythic',
  'glacial_relic',
] as const;

export const RARITY_META: Record<ItemRarity, RarityMeta> = {
  common: {
    id: 'common',
    label: 'Comun',
    hex: '#94A3B8',
    textClass: 'text-[#CBD5E1]',
    borderClass: 'border-[#94A3B8]/30',
    bgClass: 'bg-[#94A3B8]/10',
    badgeClass: 'border-[#94A3B8]/30 bg-[#94A3B8]/12 text-[#CBD5E1]',
    glowClass: 'shadow-[0_0_20px_-8px_rgba(148,163,184,0.25)]',
  },
  uncommon: {
    id: 'uncommon',
    label: 'Neobișnuit',
    hex: '#4ADE80',
    textClass: 'text-[#4ADE80]',
    borderClass: 'border-[#4ADE80]/35',
    bgClass: 'bg-[#4ADE80]/10',
    badgeClass: 'border-[#4ADE80]/35 bg-[#4ADE80]/12 text-[#86EFAC]',
    glowClass: 'shadow-[0_0_22px_-8px_rgba(74,222,128,0.3)]',
  },
  rare: {
    id: 'rare',
    label: 'Rar',
    hex: '#38BDF8',
    textClass: 'text-[#38BDF8]',
    borderClass: 'border-[#38BDF8]/40',
    bgClass: 'bg-[#38BDF8]/10',
    badgeClass: 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#7DD3FC]',
    glowClass: 'shadow-[0_0_24px_-8px_rgba(56,189,248,0.35)]',
  },
  epic: {
    id: 'epic',
    label: 'Epic',
    hex: '#C084FC',
    textClass: 'text-[#C084FC]',
    borderClass: 'border-[#C084FC]/40',
    bgClass: 'bg-[#C084FC]/10',
    badgeClass: 'border-[#C084FC]/40 bg-[#C084FC]/12 text-[#D8B4FE]',
    glowClass: 'shadow-[0_0_24px_-8px_rgba(192,132,252,0.35)]',
  },
  legendary: {
    id: 'legendary',
    label: 'Legendar',
    hex: '#FBBF24',
    textClass: 'text-[#FBBF24]',
    borderClass: 'border-[#FBBF24]/45',
    bgClass: 'bg-[#FBBF24]/10',
    badgeClass: 'border-[#FBBF24]/45 bg-[#FBBF24]/12 text-[#FDE68A]',
    glowClass: 'shadow-[0_0_26px_-8px_rgba(251,191,36,0.38)]',
  },
  mythic: {
    id: 'mythic',
    label: 'Mitic',
    hex: '#FB7185',
    textClass: 'text-[#FB7185]',
    borderClass: 'border-[#FB7185]/45',
    bgClass: 'bg-[#FB7185]/12',
    badgeClass: 'border-[#FB7185]/45 bg-[#FB7185]/14 text-[#FDA4AF]',
    glowClass: 'shadow-[0_0_28px_-8px_rgba(251,113,133,0.42)]',
  },
  glacial_relic: {
    id: 'glacial_relic',
    label: 'Relicvă Glaciară',
    hex: '#67E8F9',
    textClass: 'text-[#67E8F9]',
    borderClass: 'border-[#67E8F9]/50',
    bgClass: 'bg-[#67E8F9]/12',
    badgeClass: 'border-[#67E8F9]/50 bg-[#67E8F9]/14 text-[#A5F3FC]',
    glowClass: 'shadow-[0_0_30px_-6px_rgba(103,232,249,0.45)]',
  },
};

export function getRarityMeta(rarity: string | null | undefined): RarityMeta {
  if (!rarity) return RARITY_META.common;
  const normalized = rarity.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized in RARITY_META) {
    return RARITY_META[normalized as ItemRarity];
  }
  return RARITY_META.common;
}
