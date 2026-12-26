import { useId } from 'react';
import type { PricePoint } from '../types';
import { formatGlaci } from '../lib/api';

interface PriceSparklineProps {
  points: PricePoint[];
  height?: number;
  width?: number;
  showLabels?: boolean;
  positive?: boolean;
  tone?: 'trend' | 'gold' | 'frost';
}

export function PriceSparkline({
  points,
  height = 84,
  width = 280,
  showLabels = false,
  positive,
  tone = 'trend',
}: PriceSparklineProps) {
  const gradId = useId();

  if (points.length === 0) {
    return (
      <div
        className="rpg-panel-recessed flex items-center justify-center text-xs text-[#6B7689]"
        style={{ height }}
      >
        Fără istoric de preț înregistrat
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
  const stroke =
    tone === 'gold'
      ? '#D4AF37'
      : tone === 'frost'
        ? '#7CC6FE'
        : isUp
          ? '#D4AF37'
          : '#C83E4D';
  const dotFill = tone === 'frost' ? '#CBE8FF' : isUp ? '#F3D58D' : '#E36875';

  const padX = 6;
  const padY = 9;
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
      <div className="rpg-panel-recessed px-1.5 py-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full overflow-visible"
          style={{ height }}
          role="img"
          aria-label="Grafic evoluție preț"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.24" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle parchment-ledger horizontal gridlines */}
          {[0, 0.5, 1].map((frac) => {
            const y = padY + innerH * frac;
            return (
              <line
                key={frac}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="rgba(212, 175, 55, 0.12)"
                strokeDasharray={frac === 1 ? undefined : '2 4'}
              />
            );
          })}

          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Engraved diamond marker */}
          <path
            d={`M${lastPt.x} ${lastPt.y - 4.4} L${lastPt.x + 4.4} ${lastPt.y} L${lastPt.x} ${lastPt.y + 4.4} L${lastPt.x - 4.4} ${lastPt.y} Z`}
            fill="#0B0F17"
            stroke={stroke}
            strokeWidth="1.5"
          />
          <circle cx={lastPt.x} cy={lastPt.y} r="1.4" fill={dotFill} />
        </svg>
      </div>

      {showLabels && (
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#9EA8B8] num">
          <span>Min: {formatGlaci(minVal)} G</span>
          <span className="text-[#F3D58D]">Ultim: {formatGlaci(last)} G</span>
          <span>Max: {formatGlaci(maxVal)} G</span>
        </div>
      )}
    </div>
  );
}
