import { useEffect, useState } from 'react';
import type { ItemCategory } from '../types';

interface IconProps {
  className?: string;
}

export function McDiamondIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="6" y="1" width="4" height="1" fill="#0B2230" />
      <rect x="4" y="2" width="2" height="1" fill="#0B2230" />
      <rect x="10" y="2" width="2" height="1" fill="#0B2230" />
      <rect x="3" y="3" width="1" height="2" fill="#0B2230" />
      <rect x="12" y="3" width="1" height="2" fill="#0B2230" />
      <rect x="2" y="5" width="1" height="6" fill="#0B2230" />
      <rect x="13" y="5" width="1" height="6" fill="#0B2230" />
      <rect x="3" y="11" width="1" height="2" fill="#0B2230" />
      <rect x="12" y="11" width="1" height="2" fill="#0B2230" />
      <rect x="4" y="13" width="2" height="1" fill="#0B2230" />
      <rect x="10" y="13" width="2" height="1" fill="#0B2230" />
      <rect x="6" y="14" width="4" height="1" fill="#0B2230" />
      {/* Base cyan */}
      <rect x="6" y="2" width="4" height="12" fill="#2CC5E8" />
      <rect x="4" y="3" width="8" height="10" fill="#2CC5E8" />
      <rect x="3" y="5" width="10" height="6" fill="#2CC5E8" />
      {/* Top/left bright highlight */}
      <rect x="6" y="2" width="3" height="2" fill="#A5F3FC" />
      <rect x="4" y="4" width="3" height="4" fill="#67E8F9" />
      <rect x="5" y="3" width="2" height="2" fill="#ECFEFF" />
      <rect x="4" y="8" width="2" height="2" fill="#67E8F9" />
      {/* Bottom/right deep shade */}
      <rect x="9" y="6" width="3" height="5" fill="#0E7490" />
      <rect x="6" y="11" width="5" height="2" fill="#0E7490" />
      <rect x="7" y="13" width="3" height="1" fill="#155E75" />
    </svg>
  );
}

export function McCrystalIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="7" y="1" width="2" height="1" fill="#0F172A" />
      <rect x="6" y="2" width="4" height="2" fill="#0F172A" />
      <rect x="5" y="4" width="6" height="2" fill="#0F172A" />
      <rect x="4" y="6" width="8" height="5" fill="#0F172A" />
      <rect x="5" y="11" width="6" height="2" fill="#0F172A" />
      <rect x="6" y="13" width="4" height="1" fill="#0F172A" />
      <rect x="7" y="14" width="2" height="1" fill="#0F172A" />
      {/* Fill */}
      <rect x="7" y="2" width="2" height="12" fill="#7DD3FC" />
      <rect x="6" y="4" width="4" height="9" fill="#38BDF8" />
      <rect x="5" y="6" width="6" height="5" fill="#0EA5E9" />
      <rect x="7" y="3" width="1" height="6" fill="#F0F9FF" />
      <rect x="6" y="5" width="1" height="4" fill="#E0F2FE" />
      <rect x="8" y="6" width="2" height="5" fill="#0369A1" />
      <rect x="9" y="7" width="1" height="3" fill="#075985" />
      {/* Floating shard pips */}
      <rect x="2" y="4" width="2" height="2" fill="#A5F3FC" />
      <rect x="12" y="9" width="2" height="2" fill="#C4B5FD" />
    </svg>
  );
}

export function McSwordIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      {/* Blade tip */}
      <rect x="12" y="1" width="3" height="1" fill="#09202B" />
      <rect x="14" y="1" width="1" height="3" fill="#09202B" />
      <rect x="11" y="2" width="3" height="2" fill="#E0F2FE" />
      <rect x="10" y="3" width="3" height="2" fill="#67E8F9" />
      <rect x="9" y="4" width="3" height="2" fill="#22D3EE" />
      <rect x="8" y="5" width="3" height="2" fill="#06B6D4" />
      <rect x="7" y="6" width="3" height="2" fill="#06B6D4" />
      <rect x="6" y="7" width="3" height="2" fill="#0891B2" />
      {/* Edge outline */}
      <rect x="10" y="2" width="1" height="1" fill="#09202B" />
      <rect x="9" y="3" width="1" height="1" fill="#09202B" />
      <rect x="8" y="4" width="1" height="1" fill="#09202B" />
      <rect x="7" y="5" width="1" height="1" fill="#09202B" />
      <rect x="6" y="6" width="1" height="1" fill="#09202B" />
      <rect x="13" y="4" width="1" height="1" fill="#09202B" />
      <rect x="12" y="5" width="1" height="1" fill="#09202B" />
      <rect x="11" y="6" width="1" height="1" fill="#09202B" />
      <rect x="10" y="7" width="1" height="1" fill="#09202B" />
      <rect x="9" y="8" width="1" height="1" fill="#09202B" />
      {/* Guard */}
      <rect x="3" y="7" width="2" height="2" fill="#1E3A5F" />
      <rect x="4" y="8" width="2" height="2" fill="#38BDF8" />
      <rect x="5" y="9" width="2" height="2" fill="#38BDF8" />
      <rect x="6" y="10" width="2" height="2" fill="#0E7490" />
      <rect x="7" y="11" width="2" height="2" fill="#1E3A5F" />
      {/* Handle */}
      <rect x="3" y="11" width="2" height="2" fill="#78350F" />
      <rect x="2" y="12" width="2" height="2" fill="#92400E" />
      {/* Pommel */}
      <rect x="1" y="13" width="2" height="2" fill="#22D3EE" />
      <rect x="1" y="14" width="1" height="1" fill="#09202B" />
    </svg>
  );
}

export function McChestIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      {/* Outer outline */}
      <rect x="1" y="2" width="14" height="12" fill="#1F1208" />
      {/* Lid */}
      <rect x="2" y="3" width="12" height="4" fill="#A16228" />
      <rect x="2" y="3" width="12" height="1" fill="#C98A42" />
      {/* Trim divider */}
      <rect x="2" y="7" width="12" height="1" fill="#2A180A" />
      {/* Body */}
      <rect x="2" y="8" width="12" height="5" fill="#8C5320" />
      <rect x="2" y="12" width="12" height="1" fill="#5E3512" />
      {/* Iron corner bands */}
      <rect x="2" y="3" width="1" height="10" fill="#4A2B11" />
      <rect x="13" y="3" width="1" height="10" fill="#4A2B11" />
      {/* Gold latch */}
      <rect x="7" y="6" width="2" height="3" fill="#EAB308" />
      <rect x="7" y="6" width="2" height="1" fill="#FEF08A" />
      <rect x="7" y="8" width="2" height="1" fill="#A16207" />
    </svg>
  );
}

export function McBankChestIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="1" y="2" width="14" height="12" fill="#0A171C" />
      <rect x="2" y="3" width="12" height="4" fill="#164E63" />
      <rect x="2" y="3" width="12" height="1" fill="#22D3EE" />
      <rect x="2" y="7" width="12" height="1" fill="#082F49" />
      <rect x="2" y="8" width="12" height="5" fill="#0E3B4D" />
      <rect x="2" y="12" width="12" height="1" fill="#082430" />
      <rect x="7" y="6" width="2" height="3" fill="#FACC15" />
      <rect x="7" y="6" width="2" height="1" fill="#FEF9C3" />
      <rect x="4" y="9" width="2" height="2" fill="#67E8F9" />
      <rect x="10" y="9" width="2" height="2" fill="#67E8F9" />
    </svg>
  );
}

export function McCoinIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="5" y="1" width="6" height="1" fill="#3B2304" />
      <rect x="3" y="2" width="2" height="1" fill="#3B2304" />
      <rect x="11" y="2" width="2" height="1" fill="#3B2304" />
      <rect x="2" y="3" width="1" height="2" fill="#3B2304" />
      <rect x="13" y="3" width="1" height="2" fill="#3B2304" />
      <rect x="1" y="5" width="1" height="6" fill="#3B2304" />
      <rect x="14" y="5" width="1" height="6" fill="#3B2304" />
      <rect x="2" y="11" width="1" height="2" fill="#3B2304" />
      <rect x="13" y="11" width="1" height="2" fill="#3B2304" />
      <rect x="3" y="13" width="2" height="1" fill="#3B2304" />
      <rect x="11" y="13" width="2" height="1" fill="#3B2304" />
      <rect x="5" y="14" width="6" height="1" fill="#3B2304" />
      {/* Gold body */}
      <rect x="5" y="2" width="6" height="12" fill="#F59E0B" />
      <rect x="3" y="3" width="10" height="10" fill="#F59E0B" />
      <rect x="2" y="5" width="12" height="6" fill="#F59E0B" />
      {/* Inner rim */}
      <rect x="5" y="3" width="6" height="10" fill="#FACC15" />
      <rect x="4" y="4" width="8" height="8" fill="#FACC15" />
      {/* Shine */}
      <rect x="5" y="3" width="4" height="1" fill="#FEF9C3" />
      <rect x="4" y="4" width="2" height="2" fill="#FEF08A" />
      {/* Center G mark */}
      <rect x="6" y="5" width="4" height="1" fill="#92400E" />
      <rect x="6" y="6" width="1" height="4" fill="#92400E" />
      <rect x="6" y="10" width="4" height="1" fill="#92400E" />
      <rect x="9" y="8" width="1" height="2" fill="#92400E" />
      <rect x="8" y="8" width="2" height="1" fill="#92400E" />
      {/* Shade */}
      <rect x="9" y="11" width="3" height="2" fill="#B45309" />
    </svg>
  );
}

export function McGoldIngotIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="4" y="5" width="8" height="1" fill="#3B2304" />
      <rect x="2" y="6" width="2" height="1" fill="#3B2304" />
      <rect x="12" y="6" width="2" height="1" fill="#3B2304" />
      <rect x="1" y="7" width="1" height="4" fill="#3B2304" />
      <rect x="14" y="7" width="1" height="4" fill="#3B2304" />
      <rect x="2" y="11" width="12" height="1" fill="#3B2304" />
      {/* Top face */}
      <rect x="4" y="6" width="8" height="2" fill="#FEF08A" />
      <rect x="3" y="7" width="10" height="2" fill="#FACC15" />
      {/* Front face */}
      <rect x="2" y="9" width="12" height="2" fill="#D97706" />
      <rect x="2" y="9" width="5" height="2" fill="#F59E0B" />
      <rect x="5" y="6" width="3" height="1" fill="#FEFCE8" />
    </svg>
  );
}

export function McBookIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" fill="#170E24" />
      <rect x="3" y="3" width="10" height="10" fill="#5B21B6" />
      <rect x="3" y="3" width="2" height="10" fill="#3B0764" />
      <rect x="5" y="3" width="8" height="8" fill="#7C3AED" />
      {/* Pages */}
      <rect x="4" y="11" width="9" height="2" fill="#FEF3C7" />
      <rect x="4" y="12" width="9" height="1" fill="#D6D3D1" />
      {/* Gold clasp & runes */}
      <rect x="7" y="5" width="4" height="1" fill="#67E8F9" />
      <rect x="6" y="7" width="5" height="1" fill="#FDE047" />
      <rect x="8" y="9" width="2" height="1" fill="#67E8F9" />
      <rect x="11" y="10" width="2" height="2" fill="#FACC15" />
    </svg>
  );
}

export function McCompassIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="5" y="2" width="6" height="12" fill="#0F172A" />
      <rect x="3" y="3" width="10" height="10" fill="#0F172A" />
      <rect x="2" y="5" width="12" height="6" fill="#0F172A" />
      {/* Iron casing */}
      <rect x="5" y="3" width="6" height="10" fill="#94A3B8" />
      <rect x="3" y="5" width="10" height="6" fill="#94A3B8" />
      <rect x="4" y="4" width="8" height="8" fill="#CBD5E1" />
      {/* Dial face */}
      <rect x="5" y="5" width="6" height="6" fill="#1E293B" />
      <rect x="4" y="6" width="8" height="4" fill="#1E293B" />
      {/* Red/Cyan needle */}
      <rect x="8" y="5" width="2" height="2" fill="#EF4444" />
      <rect x="7" y="7" width="2" height="2" fill="#F8FAFC" />
      <rect x="6" y="9" width="2" height="2" fill="#38BDF8" />
    </svg>
  );
}

export function McCrownIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="1" y="4" width="2" height="8" fill="#2A1903" />
      <rect x="13" y="4" width="2" height="8" fill="#2A1903" />
      <rect x="7" y="2" width="2" height="10" fill="#2A1903" />
      <rect x="1" y="11" width="14" height="2" fill="#2A1903" />
      <rect x="2" y="6" width="12" height="6" fill="#2A1903" />
      {/* Gold body */}
      <rect x="2" y="5" width="2" height="6" fill="#FACC15" />
      <rect x="12" y="5" width="2" height="6" fill="#F59E0B" />
      <rect x="7" y="3" width="2" height="8" fill="#FEF08A" />
      <rect x="4" y="7" width="8" height="4" fill="#FACC15" />
      <rect x="2" y="10" width="12" height="2" fill="#D97706" />
      {/* Jewels */}
      <rect x="7" y="7" width="2" height="2" fill="#38BDF8" />
      <rect x="3" y="8" width="1" height="2" fill="#EF4444" />
      <rect x="12" y="8" width="1" height="2" fill="#EF4444" />
    </svg>
  );
}

export function McFurnaceIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="1" y="1" width="14" height="14" fill="#0D0F14" />
      <rect x="2" y="2" width="12" height="12" fill="#525B6B" />
      <rect x="2" y="2" width="12" height="2" fill="#6E788A" />
      <rect x="2" y="12" width="12" height="2" fill="#353C47" />
      {/* Top vent */}
      <rect x="4" y="4" width="8" height="3" fill="#1F242D" />
      <rect x="5" y="5" width="6" height="1" fill="#0B0D12" />
      {/* Lower firebox */}
      <rect x="4" y="8" width="8" height="5" fill="#1A110C" />
      <rect x="5" y="10" width="6" height="3" fill="#EA580C" />
      <rect x="6" y="9" width="4" height="3" fill="#F97316" />
      <rect x="7" y="10" width="2" height="2" fill="#FEF08A" />
      <rect x="6" y="12" width="4" height="1" fill="#FACC15" />
    </svg>
  );
}

export function McShieldIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="2" y="1" width="12" height="9" fill="#0B0E14" />
      <rect x="3" y="10" width="10" height="2" fill="#0B0E14" />
      <rect x="4" y="12" width="8" height="2" fill="#0B0E14" />
      <rect x="6" y="14" width="4" height="1" fill="#0B0E14" />
      {/* Iron rim */}
      <rect x="3" y="2" width="10" height="8" fill="#94A3B8" />
      <rect x="4" y="10" width="8" height="2" fill="#64748B" />
      <rect x="5" y="12" width="6" height="1" fill="#64748B" />
      <rect x="7" y="13" width="2" height="1" fill="#475569" />
      {/* Inner wood/glacial face */}
      <rect x="4" y="3" width="8" height="7" fill="#1E3A5F" />
      <rect x="5" y="10" width="6" height="2" fill="#1E3A5F" />
      {/* Frost cross */}
      <rect x="7" y="3" width="2" height="8" fill="#55FFFF" />
      <rect x="4" y="6" width="8" height="2" fill="#55FFFF" />
      <rect x="7" y="6" width="2" height="2" fill="#FEF08A" />
    </svg>
  );
}

export function McAnvilIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="1" y="3" width="14" height="4" fill="#090B10" />
      <rect x="3" y="7" width="10" height="2" fill="#090B10" />
      <rect x="5" y="9" width="6" height="2" fill="#090B10" />
      <rect x="3" y="11" width="10" height="3" fill="#090B10" />
      {/* Top metal */}
      <rect x="2" y="4" width="12" height="2" fill="#64748B" />
      <rect x="2" y="4" width="12" height="1" fill="#94A3B8" />
      <rect x="4" y="6" width="8" height="2" fill="#475569" />
      {/* Stem */}
      <rect x="6" y="8" width="4" height="3" fill="#334155" />
      {/* Base */}
      <rect x="4" y="11" width="8" height="2" fill="#475569" />
      <rect x="4" y="11" width="8" height="1" fill="#64748B" />
    </svg>
  );
}

export function McCommandBlockIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="1" y="1" width="14" height="14" fill="#0B070C" />
      <rect x="2" y="2" width="12" height="12" fill="#7C3AED" />
      <rect x="2" y="2" width="12" height="1" fill="#C4B5FD" />
      <rect x="2" y="13" width="12" height="1" fill="#4C1D95" />
      {/* Frame studs */}
      <rect x="2" y="2" width="2" height="2" fill="#F59E0B" />
      <rect x="12" y="2" width="2" height="2" fill="#F59E0B" />
      <rect x="2" y="12" width="2" height="2" fill="#F59E0B" />
      <rect x="12" y="12" width="2" height="2" fill="#F59E0B" />
      {/* Inner terminal panel */}
      <rect x="5" y="5" width="6" height="6" fill="#18121E" />
      {/* Blinking rune buttons */}
      <rect x="6" y="6" width="1" height="1" fill="#55FFFF" />
      <rect x="9" y="6" width="1" height="1" fill="#55FF55" />
      <rect x="7" y="8" width="2" height="1" fill="#FF5555" />
      <rect x="6" y="9" width="1" height="1" fill="#FFFF55" />
      <rect x="9" y="9" width="1" height="1" fill="#55FFFF" />
    </svg>
  );
}

export function McPotionIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="6" y="1" width="4" height="2" fill="#92400E" />
      <rect x="6" y="3" width="4" height="2" fill="#CBD5E1" />
      <rect x="4" y="5" width="8" height="2" fill="#0F172A" />
      <rect x="3" y="7" width="10" height="6" fill="#0F172A" />
      <rect x="4" y="13" width="8" height="2" fill="#0F172A" />
      {/* Glass */}
      <rect x="5" y="6" width="6" height="2" fill="#E2E8F0" />
      {/* Glowing liquid */}
      <rect x="4" y="8" width="8" height="5" fill="#06B6D4" />
      <rect x="5" y="12" width="6" height="2" fill="#0891B2" />
      <rect x="5" y="8" width="2" height="3" fill="#A5F3FC" />
      <rect x="9" y="9" width="1" height="1" fill="#ECFEFF" />
    </svg>
  );
}

export function McPickaxeIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      {/* Head */}
      <rect x="4" y="2" width="7" height="2" fill="#0B2230" />
      <rect x="5" y="3" width="6" height="1" fill="#22D3EE" />
      <rect x="9" y="3" width="2" height="1" fill="#A5F3FC" />
      <rect x="11" y="4" width="2" height="2" fill="#06B6D4" />
      <rect x="12" y="6" width="2" height="5" fill="#0891B2" />
      <rect x="11" y="4" width="1" height="1" fill="#ECFEFF" />
      <rect x="13" y="10" width="1" height="2" fill="#0B2230" />
      {/* Handle */}
      <rect x="9" y="5" width="2" height="2" fill="#92400E" />
      <rect x="7" y="7" width="2" height="2" fill="#78350F" />
      <rect x="5" y="9" width="2" height="2" fill="#92400E" />
      <rect x="3" y="11" width="2" height="2" fill="#78350F" />
      <rect x="2" y="12" width="2" height="2" fill="#451A03" />
    </svg>
  );
}

export function McEmeraldIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="5" y="2" width="6" height="12" fill="#05200E" />
      <rect x="4" y="3" width="8" height="10" fill="#05200E" />
      <rect x="5" y="3" width="6" height="10" fill="#22C55E" />
      <rect x="6" y="4" width="4" height="8" fill="#4ADE80" />
      <rect x="6" y="4" width="2" height="4" fill="#BBF7D0" />
      <rect x="8" y="8" width="2" height="4" fill="#15803D" />
    </svg>
  );
}

export function McLanternIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="7" y="1" width="2" height="3" fill="#475569" />
      <rect x="4" y="4" width="8" height="2" fill="#1E293B" />
      <rect x="4" y="6" width="8" height="7" fill="#0F172A" />
      <rect x="5" y="6" width="6" height="6" fill="#38BDF8" />
      <rect x="6" y="7" width="4" height="4" fill="#A5F3FC" />
      <rect x="7" y="8" width="2" height="2" fill="#FFFFFF" />
      <rect x="3" y="12" width="10" height="2" fill="#1E293B" />
    </svg>
  );
}

export function McGavelIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      {/* Mallet head */}
      <rect x="2" y="2" width="7" height="4" fill="#1A0F06" />
      <rect x="3" y="3" width="5" height="2" fill="#B45309" />
      <rect x="3" y="3" width="5" height="1" fill="#FACC15" />
      {/* Handle */}
      <rect x="6" y="6" width="2" height="2" fill="#78350F" />
      <rect x="8" y="8" width="2" height="2" fill="#92400E" />
      <rect x="10" y="10" width="2" height="2" fill="#78350F" />
      <rect x="11" y="11" width="2" height="2" fill="#451A03" />
      {/* Sound block */}
      <rect x="2" y="12" width="7" height="2" fill="#3B1D0A" />
      <rect x="3" y="12" width="5" height="1" fill="#92400E" />
    </svg>
  );
}

export function McSkullIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="3" y="2" width="10" height="10" fill="#0F172A" />
      <rect x="5" y="12" width="6" height="2" fill="#0F172A" />
      <rect x="4" y="3" width="8" height="8" fill="#E2E8F0" />
      <rect x="4" y="3" width="8" height="2" fill="#F8FAFC" />
      <rect x="5" y="6" width="2" height="2" fill="#DC2626" />
      <rect x="9" y="6" width="2" height="2" fill="#DC2626" />
      <rect x="7" y="9" width="2" height="1" fill="#334155" />
      <rect x="6" y="11" width="4" height="2" fill="#CBD5E1" />
      <rect x="7" y="12" width="1" height="1" fill="#0F172A" />
      <rect x="9" y="12" width="1" height="1" fill="#0F172A" />
    </svg>
  );
}

export function McScrollIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="2" y="2" width="12" height="2" fill="#78350F" />
      <rect x="3" y="4" width="10" height="8" fill="#FEF3C7" />
      <rect x="3" y="4" width="1" height="8" fill="#D6D3D1" />
      <rect x="12" y="4" width="1" height="8" fill="#E7E5E4" />
      <rect x="5" y="5" width="6" height="1" fill="#78716C" />
      <rect x="5" y="7" width="6" height="1" fill="#78716C" />
      <rect x="5" y="9" width="4" height="1" fill="#DC2626" />
      <rect x="2" y="12" width="12" height="2" fill="#78350F" />
    </svg>
  );
}

export function McMapIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="1" y="2" width="14" height="12" fill="#3B230A" />
      <rect x="2" y="3" width="12" height="10" fill="#E6D5B8" />
      {/* Ice biome patch */}
      <rect x="3" y="4" width="5" height="4" fill="#BAE6FD" />
      <rect x="4" y="5" width="3" height="2" fill="#FFFFFF" />
      {/* Frozen river */}
      <rect x="8" y="4" width="2" height="8" fill="#38BDF8" />
      <rect x="6" y="10" width="4" height="2" fill="#38BDF8" />
      {/* Citadel pin */}
      <rect x="6" y="6" width="2" height="2" fill="#EF4444" />
      <rect x="10" y="7" width="3" height="3" fill="#4ADE80" />
    </svg>
  );
}

export function McTrophyIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="4" y="2" width="8" height="6" fill="#3B2304" />
      <rect x="2" y="3" width="2" height="3" fill="#D97706" />
      <rect x="12" y="3" width="2" height="3" fill="#D97706" />
      <rect x="5" y="3" width="6" height="4" fill="#FACC15" />
      <rect x="5" y="3" width="2" height="2" fill="#FEF9C3" />
      <rect x="6" y="7" width="4" height="2" fill="#F59E0B" />
      <rect x="7" y="9" width="2" height="3" fill="#D97706" />
      <rect x="4" y="12" width="8" height="2" fill="#451A03" />
      <rect x="5" y="12" width="6" height="1" fill="#FACC15" />
    </svg>
  );
}

export function McGiftChestIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="2" y="4" width="12" height="10" fill="#1F0808" />
      <rect x="3" y="5" width="10" height="8" fill="#DC2626" />
      <rect x="3" y="5" width="10" height="2" fill="#EF4444" />
      {/* Gold ribbon */}
      <rect x="7" y="4" width="2" height="10" fill="#FACC15" />
      <rect x="3" y="8" width="10" height="2" fill="#FACC15" />
      {/* Bow */}
      <rect x="5" y="2" width="2" height="2" fill="#FEF08A" />
      <rect x="9" y="2" width="2" height="2" fill="#FEF08A" />
      <rect x="7" y="3" width="2" height="2" fill="#F59E0B" />
    </svg>
  );
}

export function McSignIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="1" y="2" width="14" height="8" fill="#1F1208" />
      <rect x="2" y="3" width="12" height="6" fill="#A16228" />
      <rect x="2" y="3" width="12" height="1" fill="#C98A42" />
      <rect x="4" y="5" width="8" height="1" fill="#2A180A" />
      <rect x="5" y="7" width="6" height="1" fill="#2A180A" />
      <rect x="7" y="10" width="2" height="5" fill="#5E3512" />
    </svg>
  );
}

interface McItemIconProps {
  iconKey?: string;
  category?: ItemCategory;
  itemId?: string;
  className?: string;
}

export function McItemIcon({ iconKey = '', category, itemId = '', className = 'w-7 h-7' }: McItemIconProps) {
  const hint = `${iconKey} ${itemId}`.toLowerCase();

  if (hint.includes('sword') || hint.includes('blade') || hint.includes('sabie') || hint.includes('spear')) {
    return <McSwordIcon className={className} />;
  }
  if (hint.includes('crown') || hint.includes('coroana')) {
    return <McCrownIcon className={className} />;
  }
  if (hint.includes('shield') || hint.includes('scut') || hint.includes('armor')) {
    return <McShieldIcon className={className} />;
  }
  if (hint.includes('gold') || hint.includes('ingot') || hint.includes('aur')) {
    return <McGoldIngotIcon className={className} />;
  }
  if (hint.includes('emerald') || hint.includes('smarald')) {
    return <McEmeraldIcon className={className} />;
  }
  if (hint.includes('book') || hint.includes('tome') || hint.includes('codex')) {
    return <McBookIcon className={className} />;
  }
  if (hint.includes('potion') || hint.includes('elixir') || hint.includes('vial')) {
    return <McPotionIcon className={className} />;
  }
  if (hint.includes('pick') || hint.includes('ore') || hint.includes('cryo') || hint.includes('minereu')) {
    return <McDiamondIcon className={className} />;
  }
  if (hint.includes('crystal') || hint.includes('shard') || hint.includes('frost') || hint.includes('aurora')) {
    return <McCrystalIcon className={className} />;
  }

  switch (category) {
    case 'ore':
      return <McDiamondIcon className={className} />;
    case 'essence':
      return <McCrystalIcon className={className} />;
    case 'relic':
      return <McBookIcon className={className} />;
    case 'gear':
      return <McSwordIcon className={className} />;
    case 'consumable':
      return <McPotionIcon className={className} />;
    default:
      return <McCrystalIcon className={className} />;
  }
}

interface McPlayerHeadProps {
  username: string;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
}

export function McPlayerHead({ username, avatarUrl, size = 32, className = '' }: McPlayerHeadProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [username, avatarUrl]);

  const src = avatarUrl || `https://mc-heads.net/avatar/${encodeURIComponent(username)}/${size * 2}`;

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#0E1118] border-2 border-[#090B10] shadow-[inset_1px_1px_0_#394256] ${className}`}
      style={{ width: size, height: size }}
    >
      {!failed ? (
        <img
          src={src}
          alt={username}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover pixelated"
        />
      ) : (
        <span className="font-pixel text-[10px] font-bold text-[#55FFFF]">
          {username.slice(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  );
}
