import { useId } from "react";

/** Par: "every buyer pays par." One clearing price for the whole sale.
 *  The mark is an equals sign: two bars of equal length, the top one lit. */
export const BRAND = {
  name: "Par",
  tagline: "Every buyer pays par.",
  description: "Fair launches on Elysium. One clearing price for every buyer, a fee ramp at open, liquidity locked for good, and the dev's wallets in plain sight.",
};

export function ParMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  // unique gradient ids per instance: a shared id breaks when the first instance is display:none
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`lit${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb07a" />
          <stop offset="1" stopColor="#ff6a1a" />
        </linearGradient>
        <linearGradient id={`tile${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b1c1f" />
          <stop offset="1" stopColor="#0c0d0f" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="31" height="31" rx="8" fill={`url(#tile${uid})`} stroke="#2a2b30" />
      <rect x="7" y="10" width="18" height="4.5" rx="2.25" fill={`url(#lit${uid})`} />
      <rect x="7" y="17.5" width="18" height="4.5" rx="2.25" fill="#eef0f3" opacity="0.92" />
    </svg>
  );
}

export function ParLogo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <ParMark size={size} />
      <span className="text-[17px] font-semibold tracking-[-0.02em] text-fg">{BRAND.name}</span>
    </span>
  );
}
