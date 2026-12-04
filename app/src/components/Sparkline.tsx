import type { Candle } from "../data/types";

/** Price line. `fluid` stretches it to the width of its box instead of a fixed pixel width. */
export function Sparkline({ candles, width = 120, height = 34, fluid = false }: { candles: Candle[]; width?: number; height?: number; fluid?: boolean }) {
  const pts = candles.slice(-72).map((c) => c[4]);
  if (pts.length < 2) return <div style={{ width: fluid ? "100%" : width, height }} />;
  const min = Math.min(...pts), max = Math.max(...pts), span = max - min || 1;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${((i / (pts.length - 1)) * width).toFixed(1)},${(height - 2 - ((p - min) / span) * (height - 4)).toFixed(1)}`).join("");
  const up = pts[pts.length - 1] >= pts[0];
  const color = up ? "var(--color-positive)" : "var(--color-negative)";
  return (
    <svg width={fluid ? "100%" : width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio={fluid ? "none" : undefined} className={fluid ? "block w-full" : "overflow-visible"} aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
