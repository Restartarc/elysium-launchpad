import { hash } from "../lib/format";

/** 5x5 mirrored identicon from an address: a stable, recognisable mark for wallets (not a placeholder). */
export function Identicon({ address, size = 14, className = "" }: { address: string; size?: number; className?: string }) {
  const h = hash(address.toLowerCase());
  const hue = h % 360;
  const fg = `hsl(${hue} 70% 62%)`, bg = `hsl(${(hue + 180) % 360} 25% 16%)`;
  const cells: [number, number][] = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) {
    if ((hash(`${address}:${x}:${y}`) & 1) === 1) { cells.push([x, y]); if (x < 2) cells.push([4 - x, y]); }
  }
  return (
    <svg width={size} height={size} viewBox="0 0 5 5" className={`shrink-0 rounded-[3px] ${className}`} aria-hidden="true" shapeRendering="crispEdges">
      <rect width="5" height="5" fill={bg} />
      {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={fg} />)}
    </svg>
  );
}
