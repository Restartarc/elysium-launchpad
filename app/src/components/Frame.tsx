import type { ReactNode } from "react";

/** A junction: 1px point where borders meet, with 7px arms along them. */
export function Joint({ x, y, arms = ["up", "down", "left", "right"], className = "" }: { x: "left" | "right"; y: "top" | "bottom"; arms?: ("up" | "down" | "left" | "right")[]; className?: string }) {
  const style: React.CSSProperties = { [x]: -1, [y]: -1 };
  return (
    <span aria-hidden="true" className={`joint ${className}`} style={style}>
      {arms.map((a) => <i key={a} className={a} />)}
    </span>
  );
}

/** Bordered box with junctions at all four corners. */
export function Frame({ children, className = "", as: As = "div" }: { children: ReactNode; className?: string; as?: "div" | "section" | "nav" }) {
  return (
    <As className={`relative border border-line ${className}`}>
      <Joint x="left" y="top" arms={["up", "left"]} />
      <Joint x="right" y="top" arms={["up", "right"]} />
      <Joint x="left" y="bottom" arms={["down", "left"]} />
      <Joint x="right" y="bottom" arms={["down", "right"]} />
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
