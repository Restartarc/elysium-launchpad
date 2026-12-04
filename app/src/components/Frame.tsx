import type { ReactNode } from "react";

/** Bordered box. */
export function Frame({ children, className = "", as: As = "div" }: { children: ReactNode; className?: string; as?: "div" | "section" | "nav" }) {
  return (
    <As className={`relative border border-line ${className}`}>
      {children}
    </As>
  );
}

/** Two-tone headline: bright lead, muted continuation. */
export function Headline({ lead, rest, className = "" }: { lead: string; rest?: string; className?: string }) {
  return (
    <h1 className={`text-balance font-normal tracking-[-0.035em] text-fg ${className}`}>
      {lead}
      {rest && <span className="text-muted"> {rest}</span>}
    </h1>
  );
}
