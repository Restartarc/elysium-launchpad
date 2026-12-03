import { cloneElement, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Side = "top" | "bottom" | "right" | "left";

/** Custom tooltip: appears on hover (after a short intent delay) and on keyboard focus; on touch it
 *  opens on long-press. Positioned in a portal so it is never clipped, flips if it would leave the
 *  viewport, and animates in from its trigger. */
export function Tooltip({ content, side = "top", children, delay = 220 }: { content: ReactNode; side?: Side; children: ReactElement; delay?: number }) {
  const id = useId();
  const ref = useRef<HTMLElement | null>(null);
  const tip = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number; side: Side } | null>(null);

  const show = useCallback((now = false) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), now ? 0 : delay);
  }, [delay]);
  const hide = useCallback(() => { window.clearTimeout(timer.current); setOpen(false); setPos(null); }, []);

  useLayoutEffect(() => {
    if (!open || !ref.current || !tip.current) return;
    const r = ref.current.getBoundingClientRect();
    const t = tip.current.getBoundingClientRect();
    const gap = 8, vw = window.innerWidth, vh = window.innerHeight;
    let s: Side = side;
    if (s === "top" && r.top - t.height - gap < 4) s = "bottom";
    else if (s === "bottom" && r.bottom + t.height + gap > vh - 4) s = "top";
    else if (s === "right" && r.right + t.width + gap > vw - 4) s = "left";
    let x = s === "right" ? r.right + gap : s === "left" ? r.left - gap - t.width : r.left + r.width / 2 - t.width / 2;
    let y = s === "top" ? r.top - gap - t.height : s === "bottom" ? r.bottom + gap : r.top + r.height / 2 - t.height / 2;
    x = Math.max(6, Math.min(x, vw - t.width - 6));
    y = Math.max(6, Math.min(y, vh - t.height - 6));
    setPos({ x, y, side: s });
  }, [open, side, content]);

  useEffect(() => {
    if (!open) return;
    const close = () => hide();
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open, hide]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!isValidElement(children)) return children;
  const child = children as ReactElement<Record<string, unknown>>;
  const cp = child.props as Record<string, ((...a: unknown[]) => void) | undefined> & { ref?: unknown };
  const origin = { top: "50% 100%", bottom: "50% 0%", right: "0% 50%", left: "100% 50%" }[pos?.side ?? side];
  const chain = (name: string, fn: (...a: unknown[]) => void) => (...a: unknown[]) => { cp[name]?.(...a); fn(...a); };

  return (
    <>
      {cloneElement(child, {
        ref: (el: HTMLElement | null) => {
          ref.current = el;
          const r = cp.ref as ((e: HTMLElement | null) => void) | { current: HTMLElement | null } | undefined;
          if (typeof r === "function") r(el); else if (r && typeof r === "object") r.current = el;
        },
        "aria-describedby": open ? id : undefined,
        onMouseEnter: chain("onMouseEnter", () => show()),
        onMouseLeave: chain("onMouseLeave", hide),
        onFocus: chain("onFocus", () => show(true)),
        onBlur: chain("onBlur", hide),
        onTouchStart: chain("onTouchStart", () => { timer.current = window.setTimeout(() => setOpen(true), 380); }),
        onTouchEnd: chain("onTouchEnd", () => window.setTimeout(hide, 1600)),
        onClick: chain("onClick", hide),
      })}
      {open && createPortal(
        <div
          ref={tip}
          id={id}
          role="tooltip"
          style={{ left: pos?.x ?? -9999, top: pos?.y ?? -9999, "--origin": origin } as React.CSSProperties}
          className={`pointer-events-none fixed z-[100] max-w-[260px] rounded-lg border border-line-strong bg-[#1a1612]/95 px-2.5 py-1.5 text-[12px] leading-snug text-fg shadow-[0_10px_30px_-10px_rgb(0_0_0/0.8)] backdrop-blur ${pos ? "pop" : "opacity-0"}`}
        >
          {content}
        </div>,
        document.body,
      )}
    </>
  );
}
