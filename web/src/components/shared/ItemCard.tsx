import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import {
  Axe,
  BookOpen,
  Coins,
  Crown,
  Flame,
  FlaskConical,
  Gem,
  Info,
  Lock,
  Package,
  Shield,
  Sparkles,
  Sword,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  formatDurationRo,
  formatGalbeni,
  formatNumber,
  getRarityMeta,
  type ItemRarity,
} from '../../utils/format';

export type ItemIconKey =
  | 'sword'
  | 'axe'
  | 'shield'
  | 'crown'
  | 'gem'
  | 'flask'
  | 'wand'
  | 'scroll'
  | 'spark'
  | 'flame'
  | 'package';

export interface ItemAttribute {
  label: string;
  value: string;
  positive?: boolean;
}

export interface ItemEnchantment {
  name: string;
  level?: number | string;
  description?: string;
}

export interface ItemAbility {
  name: string;
  description: string;
  cooldownSeconds?: number;
  manaCost?: number;
}

export interface ItemDurability {
  current: number;
  max: number;
}

export interface ItemDefinition {
  id: string;
  customItemId?: string;
  name: string;
  rarity: ItemRarity | string;
  category?: string;
  slot?: string;
  quantity?: number;
  textureUrl?: string | null;
  icon?: ItemIconKey;
  description?: string;
  requiredLevel?: number;
  requiredClass?: string;
  attributes?: ItemAttribute[];
  enchantments?: ItemEnchantment[];
  passiveEffects?: string[];
  activeAbilities?: ItemAbility[];
  durability?: ItemDurability | null;
  priceGalbeni?: number;
  bound?: boolean;
}

const ICON_MAP: Record<ItemIconKey, ComponentType<{ className?: string }>> = {
  sword: Sword,
  axe: Axe,
  shield: Shield,
  crown: Crown,
  gem: Gem,
  flask: FlaskConical,
  wand: Wand2,
  scroll: BookOpen,
  spark: Sparkles,
  flame: Flame,
  package: Package,
};

function resolveFallbackIcon(
  icon?: ItemIconKey,
  category?: string,
): ComponentType<{ className?: string }> {
  if (icon && icon in ICON_MAP) {
    return ICON_MAP[icon];
  }
  const normalized = (category ?? '').toLowerCase();
  if (normalized.includes('armă') || normalized.includes('arma') || normalized.includes('weapon')) {
    return Sword;
  }
  if (normalized.includes('armură') || normalized.includes('armura') || normalized.includes('armor')) {
    return Shield;
  }
  if (normalized.includes('poțiune') || normalized.includes('consumabil')) {
    return FlaskConical;
  }
  if (normalized.includes('relicv') || normalized.includes('accesor')) {
    return Gem;
  }
  if (normalized.includes('magi') || normalized.includes('toiag')) {
    return Wand2;
  }
  if (normalized.includes('pergament') || normalized.includes('carte')) {
    return BookOpen;
  }
  return Package;
}

function getDurabilityPercent(durability: ItemDurability): number {
  if (durability.max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((durability.current / durability.max) * 100)));
}

function getDurabilityColor(percent: number): string {
  if (percent > 60) return 'bg-emerald-400';
  if (percent > 30) return 'bg-amber-400';
  return 'bg-rose-400';
}

export interface ItemIconProps {
  item: Pick<ItemDefinition, 'name' | 'rarity' | 'textureUrl' | 'icon' | 'category' | 'quantity'>;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ItemIcon({ item, size = 'md', className = '' }: ItemIconProps) {
  const [imgError, setImgError] = useState(false);
  const rarity = getRarityMeta(item.rarity);
  const FallbackIcon = resolveFallbackIcon(item.icon, item.category);

  useEffect(() => {
    setImgError(false);
  }, [item.textureUrl]);

  const sizeClass =
    size === 'sm'
      ? 'h-10 w-10 rounded-lg'
      : size === 'lg'
        ? 'h-14 w-14 rounded-xl'
        : 'h-12 w-12 rounded-xl';

  const iconSizeClass = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center border bg-[#0C0E12] ${sizeClass} ${rarity.borderClass} ${className}`}
      style={{
        boxShadow: `inset 0 0 18px -10px ${rarity.hex}`,
      }}
    >
      {item.textureUrl && !imgError ? (
        <img
          src={item.textureUrl}
          alt={item.name}
          onError={() => setImgError(true)}
          className="h-3/4 w-3/4 object-contain [image-rendering:pixelated]"
        />
      ) : (
        <FallbackIcon className={`${iconSizeClass} ${rarity.textClass}`} />
      )}

      {typeof item.quantity === 'number' && item.quantity > 1 && (
        <span className="absolute -bottom-1 -right-1 rounded-md border border-white/[0.14] bg-[#13161D] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[#F8FAFC]">
          ×{formatNumber(item.quantity)}
        </span>
      )}
    </div>
  );
}

export interface ItemTooltipContentProps {
  item: ItemDefinition;
  compactHeader?: boolean;
}

export function ItemTooltipContent({ item, compactHeader = false }: ItemTooltipContentProps) {
  const rarity = getRarityMeta(item.rarity);
  const durabilityPct = item.durability ? getDurabilityPercent(item.durability) : null;

  return (
    <div className="space-y-3.5 text-left">
      <div className="flex items-start gap-3">
        <ItemIcon item={item} size={compactHeader ? 'md' : 'lg'} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${rarity.badgeClass}`}
            >
              {rarity.label}
            </span>
            {item.category && (
              <span className="rounded-md border border-white/[0.08] bg-[#1A1E28] px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1]">
                {item.category}
              </span>
            )}
            {item.slot && (
              <span className="rounded-md border border-white/[0.08] bg-[#0C0E12] px-2 py-0.5 text-[10px] text-[#94A3B8]">
                {item.slot}
              </span>
            )}
            {item.bound && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-200">
                <Lock className="h-2.5 w-2.5" />
                Legat
              </span>
            )}
          </div>

          <h4 className="mt-1.5 font-display text-base font-bold leading-snug text-[#F8FAFC]">
            {item.name}
          </h4>

          {(item.requiredLevel !== undefined || item.requiredClass) && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]">
              {item.requiredLevel !== undefined && (
                <span>
                  Nivel necesar:{' '}
                  <strong className="font-mono text-[#E2E8F0]">{item.requiredLevel}</strong>
                </span>
              )}
              {item.requiredClass && (
                <span>
                  Clasă:{' '}
                  <strong className="text-[#E2E8F0]">{item.requiredClass}</strong>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {item.description && (
        <p className="text-xs leading-relaxed text-[#CBD5E1]">{item.description}</p>
      )}

      {item.attributes && item.attributes.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-[#0C0E12]/80 p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Atribute
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {item.attributes.map((attr, idx) => (
              <div
                key={`${attr.label}-${idx}`}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-[#94A3B8]">{attr.label}</span>
                <span
                  className={`font-mono font-semibold ${
                    attr.positive === false ? 'text-rose-300' : 'text-[#F8FAFC]'
                  }`}
                >
                  {attr.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {item.enchantments && item.enchantments.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Vrăji (Enchantments)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {item.enchantments.map((ench, idx) => (
              <span
                key={`${ench.name}-${idx}`}
                title={ench.description}
                className="inline-flex items-center gap-1 rounded-lg border border-[#C084FC]/30 bg-[#C084FC]/10 px-2 py-1 text-[11px] font-medium text-[#E9D5FF]"
              >
                <Sparkles className="h-3 w-3 text-[#C084FC]" />
                <span>
                  {ench.name}
                  {ench.level !== undefined ? ` ${ench.level}` : ''}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {item.passiveEffects && item.passiveEffects.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Efecte pasive
          </div>
          <ul className="space-y-1 text-xs text-[#CBD5E1]">
            {item.passiveEffects.map((effect, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]" />
                <span>{effect}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {item.activeAbilities && item.activeAbilities.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Abilități active
          </div>
          <div className="space-y-1.5">
            {item.activeAbilities.map((ability, idx) => (
              <div
                key={`${ability.name}-${idx}`}
                className="rounded-xl border border-[#38BDF8]/20 bg-[#38BDF8]/[0.06] p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC]">
                    <Zap className="h-3.5 w-3.5 text-[#38BDF8]" />
                    {ability.name}
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[10px] text-[#94A3B8]">
                    {ability.manaCost !== undefined && (
                      <span className="text-[#7DD3FC]">{ability.manaCost} Mana</span>
                    )}
                    {ability.cooldownSeconds !== undefined && (
                      <span>Recărcare {formatDurationRo(ability.cooldownSeconds)}</span>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]">
                  {ability.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {item.durability && durabilityPct !== null && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#94A3B8]">Durabilitate</span>
            <span className="font-mono text-[#E2E8F0]">
              {formatNumber(item.durability.current)} / {formatNumber(item.durability.max)} (
              {durabilityPct}%)
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full rounded-full transition-all ${getDurabilityColor(durabilityPct)}`}
              style={{ width: `${durabilityPct}%` }}
            />
          </div>
        </div>
      )}

      {(item.customItemId || item.priceGalbeni !== undefined) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5 text-[11px]">
          {item.customItemId ? (
            <code className="rounded bg-[#0C0E12] px-2 py-0.5 font-mono text-[10px] text-[#94A3B8]">
              {item.customItemId}
            </code>
          ) : (
            <span />
          )}
          {item.priceGalbeni !== undefined && (
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#FBBF24]">
              <Coins className="h-3.5 w-3.5" />
              {formatGalbeni(item.priceGalbeni)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export interface ItemTooltipModalProps {
  item: ItemDefinition | null;
  onClose: () => void;
  footer?: ReactNode;
}

export function ItemTooltipModal({ item, onClose, footer }: ItemTooltipModalProps) {
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const rarity = getRarityMeta(item.rarity);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detalii obiect: ${item.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-md animate-modal-in rounded-2xl border bg-[#13161D] p-5 shadow-2xl ${rarity.borderClass} ${rarity.glowClass}`}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Închide fereastra"
          className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#1A1E28] text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-6">
          <ItemTooltipContent item={item} />
        </div>

        {footer && (
          <div className="mt-4 border-t border-white/[0.08] pt-3.5">{footer}</div>
        )}
      </div>
    </div>
  );
}

export interface ItemCardProps {
  item: ItemDefinition;
  variant?: 'compact' | 'full';
  footer?: ReactNode;
  onSelect?: (item: ItemDefinition) => void;
  enableModal?: boolean;
  className?: string;
}

export function ItemCard({
  item,
  variant = 'full',
  footer,
  onSelect,
  enableModal = true,
  className = '',
}: ItemCardProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const rarity = getRarityMeta(item.rarity);
  const durabilityPct = item.durability ? getDurabilityPercent(item.durability) : null;

  const handleOpenDetails = () => {
    if (onSelect) {
      onSelect(item);
      return;
    }
    if (enableModal) {
      setModalOpen(true);
    }
  };

  if (variant === 'compact') {
    return (
      <>
        <div className={`group relative ${className}`}>
          <button
            type="button"
            onClick={handleOpenDetails}
            className={`flex w-full items-center gap-3 rounded-xl border bg-[#13161D] p-2.5 text-left transition-all hover:bg-[#1A1E28] ${rarity.borderClass}`}
          >
            <ItemIcon item={item} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-xs font-semibold text-[#F8FAFC]">
                {item.name}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                <span className={`font-medium ${rarity.textClass}`}>{rarity.label}</span>
                {item.slot && (
                  <>
                    <span className="text-[#64748B]">·</span>
                    <span className="truncate text-[#94A3B8]">{item.slot}</span>
                  </>
                )}
              </div>
              {durabilityPct !== null && (
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className={`h-full rounded-full ${getDurabilityColor(durabilityPct)}`}
                    style={{ width: `${durabilityPct}%` }}
                  />
                </div>
              )}
            </div>
          </button>

          {/* Desktop hover preview */}
          <div className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 hidden w-72 -translate-x-1/2 rounded-xl border border-white/[0.12] bg-[#13161D]/98 p-3.5 opacity-0 shadow-2xl transition-opacity duration-150 group-hover:opacity-100 lg:block">
            <ItemTooltipContent item={item} compactHeader />
          </div>
        </div>

        {enableModal && modalOpen && (
          <ItemTooltipModal
            item={item}
            onClose={() => setModalOpen(false)}
            footer={footer}
          />
        )}
      </>
    );
  }

  return (
    <>
      <article
        className={`flex flex-col justify-between rounded-2xl border bg-[#13161D] p-4 transition-colors hover:bg-[#171B24] ${rarity.borderClass} ${className}`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <ItemIcon item={item} size="md" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${rarity.badgeClass}`}
                  >
                    {rarity.label}
                  </span>
                  {item.category && (
                    <span className="text-[11px] text-[#94A3B8]">{item.category}</span>
                  )}
                </div>
                <h3 className="mt-1 truncate font-display text-sm font-bold text-[#F8FAFC]">
                  {item.name}
                </h3>
                {(item.requiredLevel !== undefined || item.requiredClass) && (
                  <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                    {item.requiredLevel !== undefined ? `Niv. ${item.requiredLevel}` : ''}
                    {item.requiredLevel !== undefined && item.requiredClass ? ' · ' : ''}
                    {item.requiredClass ?? ''}
                  </p>
                )}
              </div>
            </div>

            {enableModal && (
              <button
                type="button"
                onClick={handleOpenDetails}
                aria-label={`Inspectează ${item.name}`}
                title="Detalii complete"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#1A1E28] text-[#94A3B8] transition-colors hover:border-[#38BDF8]/40 hover:text-[#F8FAFC]"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {item.description && (
            <p className="line-clamp-2 text-xs leading-relaxed text-[#CBD5E1]">
              {item.description}
            </p>
          )}

          {item.attributes && item.attributes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {item.attributes.slice(0, 4).map((attr, idx) => (
                <span
                  key={`${attr.label}-${idx}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/[0.07] bg-[#0C0E12] px-2 py-1 text-[11px]"
                >
                  <span className="font-mono font-semibold text-[#F8FAFC]">{attr.value}</span>
                  <span className="text-[#94A3B8]">{attr.label}</span>
                </span>
              ))}
            </div>
          )}

          {((item.enchantments && item.enchantments.length > 0) ||
            (item.activeAbilities && item.activeAbilities.length > 0)) && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]">
              {item.enchantments && item.enchantments.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[#D8B4FE]">
                  <Sparkles className="h-3 w-3 text-[#C084FC]" />
                  {item.enchantments.length}{' '}
                  {item.enchantments.length === 1 ? 'vrajă' : 'vrăji'}
                </span>
              )}
              {item.activeAbilities && item.activeAbilities.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[#7DD3FC]">
                  <Zap className="h-3 w-3 text-[#38BDF8]" />
                  {item.activeAbilities[0].name}
                </span>
              )}
            </div>
          )}

          {item.durability && durabilityPct !== null && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-[#94A3B8]">
                <span>Durabilitate</span>
                <span className="font-mono text-[#CBD5E1]">
                  {formatNumber(item.durability.current)}/{formatNumber(item.durability.max)}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className={`h-full rounded-full ${getDurabilityColor(durabilityPct)}`}
                  style={{ width: `${durabilityPct}%` }}
                />
              </div>
            </div>
          )}

          {item.customItemId && (
            <code className="inline-block max-w-full truncate rounded bg-[#0C0E12] px-2 py-0.5 font-mono text-[10px] text-[#94A3B8]">
              {item.customItemId}
            </code>
          )}
        </div>

        {footer && (
          <div className="mt-4 border-t border-white/[0.08] pt-3">{footer}</div>
        )}
      </article>

      {enableModal && modalOpen && (
        <ItemTooltipModal
          item={item}
          onClose={() => setModalOpen(false)}
          footer={footer}
        />
      )}
    </>
  );
}
