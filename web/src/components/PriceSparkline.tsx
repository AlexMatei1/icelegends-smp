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
  if (points.length === 0) {
    return (
      <div
        className="mc-slot flex items-center justify-center font-pixel text-[10px] text-[#64748B]"
        style={{ height }}
      >
        Fără date preț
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
      ? '#FFAA00'
      : tone === 'frost'
        ? '#55FFFF'
        : isUp
          ? '#55FF55'
          : '#FF5555';

  const padX = 8;
  const padY = 10;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = values.map((v, idx) => {
    const x =
      values.length === 1 ? padX + innerW / 2 : padX + (idx / (values.length - 1)) * innerW;
    const y = padY + innerH - ((v - minVal) / range) * innerH;
    return { x, y };
  });

  // Crisp Minecraft stepped/angular pixel line path
  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${Math.round(pt.x)},${Math.round(pt.y)}`)
    .join(' ');

  const areaPath = `${linePath} L${Math.round(coords[coords.length - 1].x)},${height - padY} L${Math.round(coords[0].x)},${height - padY} Z`;
  const lastPt = coords[coords.length - 1];

  return (
    <div className="w-full">
      <div className="mc-slot p-1.5 bg-[#0A0C12]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full"
          style={{ height }}
          shapeRendering="crispEdges"
          role="img"
          aria-label="Grafic evoluție preț"
        >
          {/* Crisp pixel gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = Math.round(padY + innerH * frac);
            return (
              <line
                key={`h-${frac}`}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#1E2638"
                strokeWidth="1"
              />
            );
          })}
          {[0.25, 0.5, 0.75].map((frac) => {
            const x = Math.round(padX + innerW * frac);
            return (
              <line
                key={`v-${frac}`}
                x1={x}
                y1={padY}
                x2={x}
                y2={height - padY}
                stroke="#192030"
                strokeWidth="1"
              />
            );
          })}

          <path d={areaPath} fill={stroke} fillOpacity="0.16" />
          <path d={linePath} fill="none" stroke={stroke} strokeWidth="2.5" strokeLinejoin="miter" />
          {/* Pixel square endpoint */}
          <rect
            x={Math.round(lastPt.x) - 3}
            y={Math.round(lastPt.y) - 3}
            width="6"
            height="6"
            fill="#090B10"
          />
          <rect
            x={Math.round(lastPt.x) - 2}
            y={Math.round(lastPt.y) - 2}
            width="4"
            height="4"
            fill={stroke}
          />
        </svg>
      </div>

      {showLabels && (
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#94A3B8] num">
          <span>Min: {formatGlaci(minVal)} G</span>
          <span style={{ color: stroke }} className="font-bold">
            Ultim: {formatGlaci(last)} G
          </span>
          <span>Max: {formatGlaci(maxVal)} G</span>
        </div>
      )}
    </div>
  );
}
