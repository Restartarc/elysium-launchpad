import { BookOpen, Plus, Rocket, Search, ShieldCheck, Ticket, Wallet } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ParMark } from "../brand";
import { useWallet } from "../chain/wallet";
import { Identicon } from "./Identicon";
import { Frame } from "./Frame";
import { Tooltip } from "./Tooltip";
import { short } from "../lib/format";

export const NAV = [
  { to: "/app/launch", label: "Launch", tip: "Launch a token", icon: Plus },
  { to: "/app", label: "Launches", tip: "All launches", icon: Rocket },
  { to: "/app/claims", label: "Claims", tip: "Your commitments and claims", icon: Ticket },
  { to: "/app/guide", label: "Guide", tip: "How Par works", icon: BookOpen },
  { to: "/app/verify", label: "Verify", tip: "Check the code and the chain", icon: ShieldCheck },
] as const;

const isActive = (to: string, path: string) => (to === "/app" ? path === "/app" || path.startsWith("/app/t/") : path.startsWith(to));

/** Desktop: a floating rail on the left, framed, active item marked by a sliding bar. */
export function Rail({ onSearch }: { onSearch: () => void }) {
  const { pathname } = useLocation();
  const { address, openPicker } = useWallet();
  const items = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [bar, setBar] = useState<{ y: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const active = NAV.find((n) => isActive(n.to, pathname));
    const el = active && items.current[active.to];
    setBar(el ? { y: el.offsetTop, h: el.offsetHeight } : null);
  }, [pathname]);

  const btn = "press grid size-11 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg";
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[92px] flex-col items-center justify-between py-5 md:flex">
      <Frame as="nav" className="flex flex-col items-center bg-bg/70 backdrop-blur-md">
        <Tooltip content="About Par" side="right">
          <NavLink to="/" className="grid size-[62px] place-items-center border-b border-line" aria-label="Par home"><ParMark size={30} /></NavLink>
        </Tooltip>
        <div className="relative flex flex-col items-center gap-1 p-2">
          {bar && <span aria-hidden="true" className="absolute left-[-1px] w-[2px] rounded-full bg-brand shadow-[0_0_10px_var(--color-brand)] transition-all duration-300 ease-[var(--ease-out-quart)]" style={{ top: bar.y + 10, height: bar.h - 20 }} />}
          <Tooltip content={<span>Search <kbd className="ml-1 rounded border border-line-strong px-1 font-mono text-[10px] text-muted">⌘K</kbd></span>} side="right">
            <button className={btn} onClick={onSearch} aria-label="Search"><Search className="size-[18px]" /></button>
          </Tooltip>
          {NAV.map((n) => {
            const on = isActive(n.to, pathname);
            return (
              <Tooltip key={n.to} content={n.tip} side="right">
                <NavLink ref={(el) => { items.current[n.to] = el; }} to={n.to} aria-label={n.label} aria-current={on ? "page" : undefined}
                  className={`${btn} ${on ? "bg-surface-2 text-fg" : ""}`}>
                  <n.icon className={`size-[18px] transition-colors ${on ? "text-brand" : ""}`} />
                </NavLink>
              </Tooltip>
            );
          })}
        </div>
      </Frame>
      <Frame className="bg-bg/70 p-2 backdrop-blur-md">
        <Tooltip content={address ? `Wallet ${short(address)}` : "Connect a wallet"} side="right">
          <button className={btn} onClick={openPicker} aria-label={address ? "Wallet" : "Connect wallet"}>
            {address ? <Identicon address={address} size={20} /> : <Wallet className="size-[18px]" />}
          </button>
        </Tooltip>
      </Frame>
    </aside>
  );
}

/** Mobile: compact top bar plus a bottom tab bar. */
export function MobileTop({ onSearch }: { onSearch: () => void }) {
  const { address, openPicker } = useWallet();
  return (
    <header className="pt-safe sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-md md:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <NavLink to="/" className="flex h-10 items-center gap-2" aria-label="About Par"><ParMark size={26} /><span className="text-[16px] font-semibold tracking-[-0.02em]">Par</span></NavLink>
        <div className="flex items-center gap-2">
          <button onClick={onSearch} className="press grid size-10 place-items-center rounded-full text-muted hover:text-fg" aria-label="Search"><Search className="size-[18px]" /></button>
          <button onClick={openPicker} className="press flex h-9 items-center gap-2 rounded-full bg-fg px-3.5 text-[13px] font-medium text-bg">
            {address ? <><Identicon address={address} size={16} />{short(address, 3)}</> : <><Wallet className="size-4" />Connect</>}
          </button>
        </div>
      </div>
    </header>
  );
}

export function MobileTabs() {
  const { pathname } = useLocation();
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-md md:hidden" aria-label="Main">
      <div className="grid grid-cols-5">
        {NAV.map((n) => {
          const on = isActive(n.to, pathname);
          return (
            <NavLink key={n.to} to={n.to} aria-current={on ? "page" : undefined} className="press relative flex h-16 flex-col items-center justify-center gap-1 text-[11px]">
              <span className={`absolute top-0 h-[2px] w-8 rounded-full bg-brand transition-all duration-300 ${on ? "opacity-100" : "scale-x-0 opacity-0"}`} />
              <n.icon className={`size-5 transition-colors ${on ? "text-brand" : "text-muted"}`} />
              <span className={on ? "text-fg" : "text-muted"}>{n.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
