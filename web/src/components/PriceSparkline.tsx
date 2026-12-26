import { useId } from 'react';
import type { PricePoint } from '../types';
import { formatGlaci } from '../lib/api';

interface PriceSparklineProps {
  points: PricePoint[];
  height?: number;
  width?: number;
  showLabels?: boolean;
  positive?: boolean;
}

export function PriceSparkline({
  points,
  height = 84,
  width = 280,
  showLabels = false,
  positive,
}: PriceSparklineProps) {
  const gradId = useId();

  if (points.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-[#64DFDF]/10 bg-[#020810]/50 text-xs text-[#94A3B8]"
        style={{ height }}
      >
        Fără istoric de preț disponibil
      </div>
    );
  }

  const values = points.map((p) => p.buyPrice);
  const first = values[0];
  const last = values[values.length - 1];
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = Math.max(1, maxVal - minVal);

  const isUp = positive ?? last >= first;
  const stroke = isUp ? '#64FFDA' : '#FF5E7E';

  const padX = 6;
  const padY = 8;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = values.map((v, idx) => {
    const x =
      values.length === 1 ? padX + innerW / 2 : padX + (idx / (values.length - 1)) * innerW;
    const y = padY + innerH - ((v - minVal) / range) * innerH;
    return { x, y };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(height - padY).toFixed(1)} L${coords[0].x.toFixed(1)},${(height - padY).toFixed(1)} Z`;

  const lastPt = coords[coords.length - 1];

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        role="img"
        aria-label="Grafic evoluție preț"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        <line
          x1={padX}
          y1={padY + innerH / 2}
          x2={width - padX}
          y2={padY + innerH / 2}
          stroke="rgba(148, 163, 184, 0.14)"
          strokeDasharray="3 4"
        />

        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={lastPt.x} cy={lastPt.y} r="3.4" fill={stroke} />
        <circle cx={lastPt.x} cy={lastPt.y} r="7" fill={stroke} opacity="0.22" />
      </svg>

      {showLabels && (
        <div className="mt-1 flex items-center justify-between text-[11px] text-[#94A3B8] num">
          <span>Min: {formatGlaci(minVal)} G</span>
          <span>Ultim: {formatGlaci(last)} G</span>
          <span>Max: {formatGlaci(maxVal)} G</span>
        </div>
      )}
    </div>
  );
}
