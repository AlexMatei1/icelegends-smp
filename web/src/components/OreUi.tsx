import { isValidElement, useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { Rarity } from '../types';
import { RARITY_CONFIG } from './RarityBadge';

/* ============================================================================
   1. OreButton — Mojang Bedrock Ore UI 3D pressable button
   ============================================================================ */

export type OreButtonVariant = 'stone' | 'ice' | 'emerald' | 'gold' | 'crimson' | 'purple';
export type OreButtonSize = 'sm' | 'md' | 'lg';

export interface OreButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: OreButtonVariant;
  size?: OreButtonSize;
  fullWidth?: boolean;
  children: ReactNode;
}

export function OreButton({
  variant = 'stone',
  size = 'md',
  fullWidth = false,
  type = 'button',
  className = '',
  children,
  ...rest
}: OreButtonProps) {
  return (
    <button
      type={type}
      className={`ore-btn ore-btn-${variant} ore-btn-${size} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ============================================================================
   2. OreSwitch — Chunky Minecraft Bedrock ON/OFF pixel toggle switch
   ============================================================================ */

export interface OreSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  showStateText?: boolean;
}

export function OreSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className = '',
  id,
  showStateText = true,
}: OreSwitchProps) {
  const autoId = useId();
  const switchId = id ?? autoId;

  const button = (
    <button
      id={switchId}
      type="button"
      role="switch"
      aria-checked={checked}
      data-checked={checked ? 'true' : 'false'}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="ore-switch"
    >
      {showStateText && (
        <span
          aria-hidden="true"
          className={`ore-switch-text ${
            checked ? 'left-2 text-[#DCFCE7]' : 'right-1.5 text-[#CBD5E1]'
          }`}
        >
          {checked ? 'ON' : 'OFF'}
        </span>
      )}
      <span aria-hidden="true" className="ore-switch-nub" />
    </button>
  );

  if (!label && !description) {
    return <span className={`inline-flex items-center ${className}`}>{button}</span>;
  }

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      {button}
      <label
        htmlFor={switchId}
        className={`flex flex-col leading-tight ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
      >
        {label && (
          <span className="font-pixel text-[10px] font-bold uppercase text-[#F1F5F9] mc-text-shadow-sm">
            {label}
          </span>
        )}
        {description && <span className="text-[10px] text-[#94A3B8]">{description}</span>}
      </label>
    </div>
  );
}

/* ============================================================================
   3. OreSlider — Chunky Minecraft Bedrock segmented quantity/amount slider
   ============================================================================ */

export type OreSliderTone = 'ice' | 'gold' | 'emerald';

export interface OreSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  tone?: OreSliderTone;
  label?: string;
  valueLabel?: ReactNode;
  segments?: number;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function OreSlider({
  value,
  min,
  max,
  step = 1,
  onChange,
  tone = 'ice',
  label,
  valueLabel,
  segments = 12,
  disabled = false,
  className = '',
  ariaLabel,
}: OreSliderProps) {
  const safeMax = Math.max(min, max);
  const clamped = Math.min(safeMax, Math.max(min, Number.isFinite(value) ? value : min));
  const span = safeMax - min;
  const pct = span > 0 ? ((clamped - min) / span) * 100 : 0;
  const safeSegments = Math.max(2, Math.min(24, Math.floor(segments)));
  const segStep = 100 / safeSegments;

  return (
    <div className={`space-y-1 ${className}`}>
      {(label || valueLabel !== undefined) && (
        <div className="flex items-center justify-between gap-2 text-[11px]">
          {label && (
            <span className="font-pixel text-[9px] font-bold uppercase tracking-wide text-[#CBD5E1] mc-text-shadow-sm">
              {label}
            </span>
          )}
          {valueLabel !== undefined && (
            <span
              className={`font-mono text-[11px] font-bold num ${
                tone === 'gold'
                  ? 'text-[#FFFF55]'
                  : tone === 'emerald'
                    ? 'text-[#55FF55]'
                    : 'text-[#55FFFF]'
              }`}
            >
              {valueLabel}
            </span>
          )}
        </div>
      )}

      <div className="ore-slider-wrap">
        <div className="ore-slider-track pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2">
          <div
            className={`ore-slider-fill ore-slider-fill-${tone}`}
            style={{ width: `${pct}%` }}
          />
          <div
            className="ore-slider-segments"
            style={{
              backgroundImage: `repeating-linear-gradient(90deg, transparent 0px, transparent calc(${segStep}% - 2px), rgba(5, 6, 8, 0.72) calc(${segStep}% - 2px), rgba(5, 6, 8, 0.72) ${segStep}%)`,
            }}
          />
        </div>
        <input
          type="range"
          min={min}
          max={safeMax}
          step={step}
          value={clamped}
          disabled={disabled || safeMax <= min}
          aria-label={ariaLabel ?? label ?? 'Slider'}
          onChange={(e) => onChange(Number(e.target.value))}
          className="ore-slider-input"
        />
      </div>
    </div>
  );
}

/* ============================================================================
   4. IceSlot — First-class reusable beveled inventory slot + hover lore card
   ============================================================================ */

export type IceSlotSize = 'sm' | 'md' | 'lg' | 'fill' | 'custom';

export interface IceSlotTooltipLine {
  label: string;
  value: string;
  color?: string;
}

export interface IceSlotTooltipData {
  title: string;
  rarity?: Rarity;
  subtitle?: string;
  lines?: IceSlotTooltipLine[];
  footer?: string;
}

export interface IceSlotProps {
  item?: ReactNode;
  stackCount?: number | string;
  showZeroCount?: boolean;
  rarity?: Rarity;
  selected?: boolean;
  glint?: boolean;
  hotkey?: string | number;
  label?: string;
  labelActive?: boolean;
  tooltip?: IceSlotTooltipData | ReactNode;
  tooltipAlign?: 'center' | 'left' | 'right';
  size?: IceSlotSize;
  empty?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
  ariaCurrent?: 'page' | 'true';
  title?: string;
}

const SLOT_SIZE_CLASS: Record<IceSlotSize, string> = {
  sm: 'h-10 w-10',
  md: 'h-12 w-12',
  lg: 'h-14 w-14',
  fill: 'aspect-square w-full',
  custom: '',
};

function isTooltipData(t: IceSlotTooltipData | ReactNode): t is IceSlotTooltipData {
  return typeof t === 'object' && t !== null && !isValidElement(t) && 'title' in t;
}

export function IceSlot({
  item,
  stackCount,
  showZeroCount = false,
  rarity,
  selected = false,
  glint = false,
  hotkey,
  label,
  labelActive = false,
  tooltip,
  tooltipAlign = 'center',
  size = 'md',
  empty = false,
  disabled = false,
  onClick,
  className = '',
  ariaLabel,
  ariaCurrent,
  title,
}: IceSlotProps) {
  const rarCfg = rarity ? RARITY_CONFIG[rarity] : null;
  const interactive = Boolean(onClick) && !disabled && !empty;
  const hasCount =
    stackCount !== undefined &&
    stackCount !== null &&
    (typeof stackCount === 'string'
      ? stackCount.length > 0
      : showZeroCount
        ? stackCount >= 0
        : stackCount > 0);

  const glowStyle =
    !selected && !empty && rarCfg
      ? {
          boxShadow: `inset 2px 2px 0 #080A0E, inset -2px -2px 0 #323A4D, inset 0 0 12px ${rarCfg.slotGlow}`,
        }
      : undefined;

  const tooltipPosClass =
    tooltipAlign === 'left'
      ? 'left-0'
      : tooltipAlign === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  const innerContent = (
    <>
      {hotkey !== undefined && (
        <span className="pointer-events-none absolute left-1 top-0.5 z-10 font-pixel text-[8px] font-bold text-[#94A3B8] mc-text-shadow-sm">
          {hotkey}
        </span>
      )}

      {!empty && item && (
        <div
          className={`relative z-10 flex items-center justify-center ${
            selected ? 'scale-105' : ''
          }`}
        >
          {item}
        </div>
      )}

      {!empty && label && (
        <span
          className={`relative z-10 mt-0.5 max-w-full truncate px-0.5 font-pixel text-[8px] font-bold tracking-tight mc-text-shadow-sm sm:text-[9px] ${
            labelActive || selected ? 'text-[#FFFF55]' : 'text-[#CBD5E1]'
          }`}
        >
          {label}
        </span>
      )}

      {!empty && hasCount && (
        <span className="mc-stack-count pointer-events-none absolute bottom-1 right-1 z-10">
          {stackCount}
        </span>
      )}

      {!empty && rarCfg && (
        <span
          aria-hidden="true"
          className="ice-slot-rarity-bar"
          style={{
            backgroundColor: rarCfg.borderHex,
            boxShadow: `0 0 4px ${rarCfg.slotGlow}`,
          }}
        />
      )}
    </>
  );

  const slotClasses = [
    'ice-slot flex flex-col items-center justify-center p-1',
    SLOT_SIZE_CLASS[size],
    glint && !empty ? 'ice-slot-glint' : '',
    interactive ? 'ice-slot-interactive' : '',
    selected ? 'ice-slot-selected' : '',
    empty ? 'opacity-80' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const tooltipNode =
    tooltip && !empty ? (
      <div
        role="tooltip"
        className={`mc-tooltip pointer-events-none absolute bottom-full z-50 mb-2 hidden w-48 max-w-[220px] p-2.5 text-left group-hover/slot:block group-focus-within/slot:block ${tooltipPosClass}`}
      >
        {isTooltipData(tooltip) ? (
          <div className="space-y-1">
            <p
              className="font-pixel text-[10px] font-bold leading-snug"
              style={{
                color: tooltip.rarity
                  ? RARITY_CONFIG[tooltip.rarity].textHex
                  : rarCfg?.textHex ?? '#FFFFFF',
              }}
            >
              {tooltip.title}
            </p>
            {tooltip.subtitle && (
              <p className="font-pixel text-[8px] uppercase text-[#94A3B8]">{tooltip.subtitle}</p>
            )}
            {tooltip.lines && tooltip.lines.length > 0 && (
              <div className="space-y-0.5 border-t border-[#5000FF]/45 pt-1 text-[10px]">
                {tooltip.lines.map((ln, idx) => (
                  <div key={`${ln.label}-${idx}`} className="flex items-center justify-between gap-2">
                    <span className="text-[#CBD5E1]">{ln.label}</span>
                    <span
                      className="font-mono font-bold num"
                      style={{ color: ln.color ?? '#F8FAFC' }}
                    >
                      {ln.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {tooltip.footer && (
              <p className="border-t border-[#5000FF]/35 pt-1 text-[9px] italic text-[#A5B4FC]">
                {tooltip.footer}
              </p>
            )}
          </div>
        ) : (
          tooltip
        )}
      </div>
    ) : null;

  return (
    <div className={`group/slot relative inline-flex ${size === 'fill' ? 'w-full' : ''}`}>
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          disabled={disabled || empty}
          className={slotClasses}
          style={glowStyle}
          aria-label={ariaLabel}
          aria-current={ariaCurrent}
          title={tooltip ? undefined : title}
        >
          {innerContent}
        </button>
      ) : (
        <div
          className={slotClasses}
          style={glowStyle}
          aria-label={ariaLabel}
          title={tooltip ? undefined : title}
        >
          {innerContent}
        </div>
      )}
      {tooltipNode}
    </div>
  );
}

/* ============================================================================
   5. McHudStatusBars — 10 Pixel Hearts + 10 Frost Armor Shields + 18-seg XP Bar
   ============================================================================ */

function PixelHeart({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg
      viewBox="0 0 9 9"
      shapeRendering="crispEdges"
      className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
      aria-hidden="true"
    >
      {/* Crisp pixel outline */}
      <rect x="2" y="0" width="2" height="1" fill="#090B10" />
      <rect x="5" y="0" width="2" height="1" fill="#090B10" />
      <rect x="1" y="1" width="1" height="1" fill="#090B10" />
      <rect x="4" y="1" width="1" height="1" fill="#090B10" />
      <rect x="7" y="1" width="1" height="1" fill="#090B10" />
      <rect x="0" y="2" width="1" height="3" fill="#090B10" />
      <rect x="8" y="2" width="1" height="3" fill="#090B10" />
      <rect x="1" y="5" width="1" height="1" fill="#090B10" />
      <rect x="7" y="5" width="1" height="1" fill="#090B10" />
      <rect x="2" y="6" width="1" height="1" fill="#090B10" />
      <rect x="6" y="6" width="1" height="1" fill="#090B10" />
      <rect x="3" y="7" width="1" height="1" fill="#090B10" />
      <rect x="5" y="7" width="1" height="1" fill="#090B10" />
      <rect x="4" y="8" width="1" height="1" fill="#090B10" />

      {/* Empty dark heart interior */}
      <rect x="2" y="1" width="2" height="1" fill="#2A1219" />
      <rect x="5" y="1" width="2" height="1" fill="#2A1219" />
      <rect x="1" y="2" width="7" height="3" fill="#2A1219" />
      <rect x="2" y="5" width="5" height="1" fill="#2A1219" />
      <rect x="3" y="6" width="3" height="1" fill="#2A1219" />
      <rect x="4" y="7" width="1" height="1" fill="#2A1219" />

      {/* Subtle empty bevel */}
      <rect x="2" y="1" width="1" height="1" fill="#3F1E28" />
      <rect x="1" y="2" width="1" height="2" fill="#3F1E28" />

      {/* Left half fill (full or half) */}
      {(state === 'full' || state === 'half') && (
        <>
          <rect x="2" y="1" width="2" height="1" fill="#FF4D5E" />
          <rect x="1" y="2" width="3" height="3" fill="#EF233C" />
          <rect x="2" y="5" width="2" height="1" fill="#DC1C34" />
          <rect x="3" y="6" width="1" height="1" fill="#B91C1C" />
          <rect x="4" y="2" width="1" height="5" fill={state === 'full' ? '#E11D38' : '#C81E32'} />
          <rect x="4" y="7" width="1" height="1" fill="#991B1B" />
          {/* Top-left bright specular pixel */}
          <rect x="2" y="2" width="1" height="1" fill="#FFE4E6" />
          <rect x="1" y="2" width="1" height="1" fill="#FF8591" />
        </>
      )}

      {/* Right half fill (full only) */}
      {state === 'full' && (
        <>
          <rect x="5" y="1" width="2" height="1" fill="#FF3B4E" />
          <rect x="5" y="2" width="3" height="2" fill="#E11D38" />
          <rect x="5" y="4" width="3" height="1" fill="#B91C1C" />
          <rect x="5" y="5" width="2" height="1" fill="#B91C1C" />
          <rect x="5" y="6" width="1" height="1" fill="#991B1B" />
          <rect x="5" y="2" width="1" height="1" fill="#FF6B78" />
        </>
      )}
    </svg>
  );
}

function PixelFrostShield({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg
      viewBox="0 0 9 9"
      shapeRendering="crispEdges"
      className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
      aria-hidden="true"
    >
      {/* Crisp heater shield outline */}
      <rect x="1" y="0" width="7" height="1" fill="#08101A" />
      <rect x="0" y="1" width="1" height="4" fill="#08101A" />
      <rect x="8" y="1" width="1" height="4" fill="#08101A" />
      <rect x="1" y="5" width="1" height="1" fill="#08101A" />
      <rect x="7" y="5" width="1" height="1" fill="#08101A" />
      <rect x="2" y="6" width="1" height="1" fill="#08101A" />
      <rect x="6" y="6" width="1" height="1" fill="#08101A" />
      <rect x="3" y="7" width="1" height="1" fill="#08101A" />
      <rect x="5" y="7" width="1" height="1" fill="#08101A" />
      <rect x="4" y="8" width="1" height="1" fill="#08101A" />

      {/* Empty slate armor interior */}
      <rect x="1" y="1" width="7" height="4" fill="#17202E" />
      <rect x="2" y="5" width="5" height="1" fill="#17202E" />
      <rect x="3" y="6" width="3" height="1" fill="#17202E" />
      <rect x="4" y="7" width="1" height="1" fill="#17202E" />
      <rect x="1" y="1" width="2" height="1" fill="#25344A" />

      {/* Left half fill (full or half) */}
      {(state === 'full' || state === 'half') && (
        <>
          <rect x="1" y="1" width="3" height="4" fill="#38BDF8" />
          <rect x="2" y="5" width="2" height="1" fill="#0EA5E9" />
          <rect x="3" y="6" width="1" height="1" fill="#0284C7" />
          <rect x="4" y="1" width="1" height="5" fill="#0284C7" />
          <rect x="4" y="6" width="1" height="2" fill="#0369A1" />
          {/* Glacial glint pixels */}
          <rect x="1" y="1" width="2" height="1" fill="#E0F2FE" />
          <rect x="1" y="2" width="1" height="2" fill="#BAE6FD" />
        </>
      )}

      {/* Right half fill (full only) */}
      {state === 'full' && (
        <>
          <rect x="5" y="1" width="3" height="2" fill="#38BDF8" />
          <rect x="5" y="3" width="3" height="2" fill="#0EA5E9" />
          <rect x="5" y="5" width="2" height="1" fill="#0284C7" />
          <rect x="5" y="6" width="1" height="1" fill="#0369A1" />
          <rect x="5" y="1" width="2" height="1" fill="#7DD3FC" />
        </>
      )}
    </svg>
  );
}

export interface McHudStatusBarsProps {
  level: number;
  xp: number;
  xpNext: number;
  /** Out of 20 half-hearts (10 pixel hearts). Derived cleanly if omitted. */
  hearts?: number;
  /** Out of 20 half-shields (10 frost armor shields). Derived from level if omitted. */
  armor?: number;
  streakDays?: number;
  muted?: boolean;
  banned?: boolean;
  className?: string;
}

export function McHudStatusBars({
  level,
  xp,
  xpNext,
  hearts,
  armor,
  streakDays = 0,
  muted = false,
  banned = false,
  className = '',
}: McHudStatusBarsProps) {
  const xpPct = Math.min(100, Math.max(0, Math.round((xp / Math.max(1, xpNext)) * 100)));

  const halfHearts = Math.min(
    20,
    Math.max(
      1,
      hearts !== undefined
        ? Math.round(hearts)
        : banned
          ? 4
          : muted
            ? 12
            : 17 + Math.min(3, Math.floor(streakDays / 2)),
    ),
  );

  const halfArmor = Math.min(
    20,
    Math.max(
      0,
      armor !== undefined ? Math.round(armor) : Math.min(20, Math.max(2, Math.round(level * 1.5))),
    ),
  );

  return (
    <div className={`w-full max-w-[420px] sm:max-w-[480px] ${className}`}>
      {/* Hearts (left) & Frost Armor Shields (right) */}
      <div className="mc-hud-status-shadow mb-1 flex items-center justify-between gap-3 px-0.5">
        <div
          className="flex items-center gap-[1px] sm:gap-[2px]"
          title={`Vitalitate Legendă: ${(halfHearts / 2).toFixed(halfHearts % 2 === 0 ? 0 : 1)} / 10`}
          aria-label={`Vitalitate ${(halfHearts / 2).toFixed(1)} din 10 inimi`}
        >
          {Array.from({ length: 10 }, (_, idx) => {
            const threshold = (idx + 1) * 2;
            const state: 'full' | 'half' | 'empty' =
              halfHearts >= threshold ? 'full' : halfHearts === threshold - 1 ? 'half' : 'empty';
            return <PixelHeart key={idx} state={state} />;
          })}
        </div>

        <div
          className="flex items-center gap-[1px] sm:gap-[2px]"
          title={`Armură Glacială: ${halfArmor} / 20 (Lv.${level})`}
          aria-label={`Armură Glacială ${halfArmor} din 20`}
        >
          {Array.from({ length: 10 }, (_, idx) => {
            // Fill right-to-left like classic Minecraft status icons
            const revIdx = 9 - idx;
            const threshold = (revIdx + 1) * 2;
            const state: 'full' | 'half' | 'empty' =
              halfArmor >= threshold ? 'full' : halfArmor === threshold - 1 ? 'half' : 'empty';
            return <PixelFrostShield key={idx} state={state} />;
          })}
        </div>
      </div>

      {/* 18-segment green Minecraft XP Bar + Outlined Lv.X */}
      <div className="relative pt-1">
        <div className="pointer-events-none absolute inset-x-0 -top-3.5 z-10 flex justify-center">
          <span
            className="font-pixel text-xs font-bold text-[#7FFF00] sm:text-sm"
            style={{
              textShadow:
                '2px 0 0 #090B10, -2px 0 0 #090B10, 0 2px 0 #090B10, 0 -2px 0 #090B10, 2px 2px 0 #090B10',
            }}
            title={`XP: ${xp.toLocaleString('ro-RO')} / ${xpNext.toLocaleString('ro-RO')} (${xpPct}%)`}
          >
            Lv.{level}
          </span>
        </div>
        <div
          className="mc-xp-track w-full"
          role="progressbar"
          aria-valuenow={xpPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Experiență nivel ${level}: ${xpPct}%`}
        >
          <div className="mc-xp-fill" style={{ width: `${xpPct}%` }} />
        </div>
      </div>
    </div>
  );
}
