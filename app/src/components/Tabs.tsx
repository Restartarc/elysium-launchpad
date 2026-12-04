import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Underline tabs whose indicator slides (and resizes) to the active tab. Arrow keys move between tabs. */
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [ind, setInd] = useState({ x: 0, w: 0, ready: false });
  useLayoutEffect(() => {
    const el = refs.current[value];
    if (el) setInd((p) => ({ x: el.offsetLeft, w: el.offsetWidth, ready: p.ready || p.w > 0 }));
  }, [value, tabs.length]);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => { const el = refs.current[value]; if (el) setInd({ x: el.offsetLeft, w: el.offsetWidth, ready: true }); });
    Object.values(refs.current).forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [value]);
  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next = e.key === "ArrowRight" ? tabs[(i + 1) % tabs.length] : e.key === "ArrowLeft" ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
    if (next) { e.preventDefault(); onChange(next.id); refs.current[next.id]?.focus(); }
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKey} className="relative flex gap-6 overflow-x-auto [scrollbar-width:none]">
      {tabs.map((t) => (
        <button
          key={t.id}
          ref={(el) => { refs.current[t.id] = el; }}
          role="tab"
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          onClick={() => onChange(t.id)}
          className={`press relative min-w-8 shrink-0 whitespace-nowrap pb-3 pt-1 text-center text-[15px] ${t.id === value ? "text-fg" : "text-muted hover:text-fg"}`}
        >
          {t.label}
        </button>
      ))}
      <span
        aria-hidden="true"
        className="absolute bottom-0 h-[2px] rounded-full bg-brand shadow-[0_0_12px_var(--color-brand)]"
        style={{ transform: `translateX(${ind.x}px)`, width: ind.w, transition: ind.ready ? "transform .35s var(--ease-out-quart), width .35s var(--ease-out-quart)" : "none" }}
      />
    </div>
  );
}

/** Pill segmented control with a sliding thumb. */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: ReactNode; title: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const i = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div role="radiogroup" aria-label={label} className="relative grid rounded-full border border-line bg-surface p-0.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span aria-hidden="true" className="absolute inset-y-0.5 left-0.5 rounded-full bg-surface-2 ring-1 ring-line-strong transition-transform duration-300 ease-[var(--ease-out-quart)]"
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${i * 100}%)` }} />
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={o.id === value} aria-label={o.title} onClick={() => onChange(o.id)}
          className={`press relative z-10 grid h-8 min-w-9 place-items-center rounded-full px-2.5 ${o.id === value ? "text-fg" : "text-muted-2 hover:text-fg"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
