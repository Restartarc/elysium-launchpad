import type { Candle } from "../data/types";

export function Sparkline({ candles, width = 120, height = 34 }: { candles: Candle[]; width?: number; height?: number }) {
  const pts = candles.slice(-72).map((c) => c[4]);
  if (pts.length < 2) return <div style={{ width, height }} />;
  const min = Math.min(...pts), max = Math.max(...pts), span = max - min || 1;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${((i / (pts.length - 1)) * width).toFixed(1)},${(height - 2 - ((p - min) / span) * (height - 4)).toFixed(1)}`).join("");
  const up = pts[pts.length - 1] >= pts[0];
  const color = up ? "var(--color-positive)" : "var(--color-negative)";
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
