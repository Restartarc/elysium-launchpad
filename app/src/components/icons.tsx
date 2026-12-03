/** Brand and custom glyphs (lucide covers the generic UI icons). All 1em, currentColor unless branded. */
/** Public-folder URL that works under any base path (root deploys and the hosted preview). */
export const asset = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, "")}`;

type P = { className?: string; size?: number };
const s = (size?: number) => ({ width: size ?? "1em", height: size ?? "1em" });

export const XLogo = ({ className, size }: P) => (
  <svg viewBox="0 0 24 24" {...s(size)} className={className} fill="currentColor" aria-hidden="true">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

export const TelegramLogo = ({ className, size }: P) => (
  <svg viewBox="0 0 24 24" {...s(size)} className={className} fill="currentColor" aria-hidden="true">
    <path d="M21.94 4.3 18.9 19.05c-.23 1.02-.83 1.28-1.69.8l-4.66-3.44-2.25 2.17c-.25.25-.46.46-.94.46l.33-4.77 8.68-7.84c.38-.34-.08-.53-.59-.19L6.95 13.01 2.33 11.57c-1-.31-1.02-1 .21-1.48l18.04-6.95c.84-.31 1.57.19 1.36 1.16" />
  </svg>
);

export const UniswapLogo = ({ className, size }: P) => (
  <img src={asset("brand/uniswap.svg")} alt="" {...s(size)} className={className} style={{ objectFit: "contain" }} />
);

export const ElysiumLogo = ({ className, size }: P) => (
  <img src={asset("brand/elysium.svg")} alt="" {...s(size)} className={className} />
);

/** HYPE: Hyperliquid's mark, from the token's own logo file. */
export const HypeLogo = ({ className, size }: P) => (
  <img src={asset("brand/hype.png")} alt="" {...s(size)} className={`rounded-full ${className ?? ""}`} />
);

/** Equal bars used for "uniform price" (the Par idea in a glyph). */
export const EqualPrice = ({ className, size }: P) => (
  <svg viewBox="0 0 24 24" {...s(size)} className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M5 9h14M5 15h14" />
  </svg>
);

/** Two wallets joined by a link: dev-linked wallets. */
export const LinkedWallets = ({ className, size }: P) => (
  <svg viewBox="0 0 24 24" {...s(size)} className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="6.5" cy="7.5" r="3" /><circle cx="17.5" cy="16.5" r="3" /><path d="M9 9.5l6 5" /><path d="M3 19c.6-2.4 2-3.6 3.5-3.6M21 5c-.6 2.4-2 3.6-3.5 3.6" />
  </svg>
);

/** Descending ramp line: the open-fee ramp. */
export const RampDown = ({ className, size }: P) => (
  <svg viewBox="0 0 24 24" {...s(size)} className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 5c4 0 6 3 8.5 7S17 19 21 19" /><path d="M3 19h18" opacity="0.45" />
  </svg>
);
