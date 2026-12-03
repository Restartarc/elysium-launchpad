import { useState } from "react";
import { hash } from "../lib/format";

/** Token image; launches created without metadata (or whose image fails to load) get a generated
 *  mark: the ticker on a two-tone field derived from the token address. */
export function TokenImage({ src, symbol, seed, className = "", alt = "" }: { src?: string; symbol: string; seed: string; className?: string; alt?: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
  const h = hash(seed.toLowerCase()) % 360;
  return (
    <span role="img" aria-label={alt || symbol} className={`grid place-items-center overflow-hidden font-mono font-medium tracking-tight text-white/90 [container-type:size] ${className}`}
      style={{ background: `linear-gradient(135deg, hsl(${h} 55% 38%), hsl(${(h + 48) % 360} 60% 22%))` }}>
      <span style={{ fontSize: "clamp(8px, 28cqw, 64px)" }}>{symbol.slice(0, 5)}</span>
    </span>
  );
}
