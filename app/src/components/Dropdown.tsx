import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type Option<T> = { v: T; l: ReactNode; hint?: ReactNode };

/** Listbox in place of a native select: even padding, a chevron with room, a menu in the house style.
 *  Arrow keys move, Enter or Space picks, Escape or a click outside closes. */
export function Dropdown<T extends string | number>({ value, onChange, options, label, className = "" }: {
  value: T; onChange: (v: T) => void; options: Option<T>[]; label: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const cur = options.find((o) => o.v === value);

  useEffect(() => {
    if (!open) return;
    setHi(Math.max(0, options.findIndex((o) => o.v === value)));
    const off = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [open, options, value]);

  const pick = (v: T) => { onChange(v); setOpen(false); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { if (open) { e.stopPropagation(); setOpen(false); } return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      setHi((h) => (h + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    }
    if ((e.key === "Enter" || e.key === " ") && open) { e.preventDefault(); pick(options[hi].v); }
  };

  return (
    <div ref={root} className={`relative ${className}`} onKeyDown={onKey}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} aria-controls={id} aria-label={label}
        className={`flex h-11 w-full items-center gap-2 rounded-md border bg-surface pl-3.5 pr-3 text-left text-[14.5px] transition-colors ${open ? "border-brand/70" : "border-line-strong hover:border-fg/25"}`}>
        <span className="min-w-0 flex-1 truncate">{cur?.l}</span>
        <ChevronDown className={`size-4 shrink-0 text-muted-2 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul id={id} role="listbox" aria-label={label}
          className="pop absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-64 min-w-[160px] overflow-y-auto rounded-lg border border-line-strong bg-bg p-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.85)]"
          style={{ "--origin": "50% 0%" } as React.CSSProperties}>
          {options.map((o, i) => (
            <li key={String(o.v)} role="option" aria-selected={o.v === value}
              onPointerEnter={() => setHi(i)} onClick={() => pick(o.v)}
              className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2.5 text-[14px] ${i === hi ? "bg-surface-2" : ""}`}>
              <span className="min-w-0 flex-1 truncate">{o.l}{o.hint && <span className="ml-2 text-muted-2">{o.hint}</span>}</span>
              {o.v === value && <Check className="size-4 shrink-0 text-brand" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
