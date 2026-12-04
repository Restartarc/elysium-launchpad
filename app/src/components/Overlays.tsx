import { TokenImage } from "./TokenImage";
import { ArrowRight, LogOut, Search, Wallet, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { CHAIN } from "../chain/config";
import { useWallet } from "../chain/wallet";
import { useData } from "../data/store";
import { stateAt } from "../data/types";
import { short, usd } from "../lib/format";
import { Frame } from "./Frame";
import { Identicon } from "./Identicon";

/** Modal: centred card on desktop, bottom sheet on mobile. Escape and backdrop close it; focus moves in. */
export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    window.setTimeout(() => box.current?.querySelector<HTMLElement>("input,button,[tabindex]")?.focus(), 30);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-start sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fade absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div ref={box} className={`pb-safe relative w-full ${wide ? "max-w-[600px]" : "max-w-[440px]"} animate-[sheet_.32s_var(--ease-out-quart)] sm:animate-[pop_.18s_var(--ease-out-quart)]`}>
        <Frame className="rounded-t-2xl bg-bg shadow-[0_40px_120px_-30px_rgb(0_0_0/0.9)] sm:rounded-none">{children}</Frame>
      </div>
    </div>,
    document.body,
  );
}

export function WalletPicker() {
  const { wallets, pickerOpen, closePicker, connect, connecting, error, address, wallet, chainId, disconnect, ensureChain } = useWallet();
  return (
    <Modal open={pickerOpen} onClose={closePicker} title={address ? "Wallet" : "Connect a wallet"}>
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <span className="label">{address ? "Wallet" : "Connect a wallet"}</span>
        <button onClick={closePicker} className="press grid size-8 place-items-center rounded-full text-muted hover:text-fg" aria-label="Close"><X className="size-4" /></button>
      </div>
      {address ? (
        <div className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <Identicon address={address} size={36} />
            <div><div className="font-mono text-[14px]">{short(address, 6)}</div><div className="text-[13px] text-muted">via {wallet?.name}</div></div>
          </div>
          {chainId !== CHAIN.id && (
            <button onClick={() => ensureChain()} className="btn-brand press flex h-11 w-full items-center justify-center rounded-full text-[14px] font-medium">Switch to {CHAIN.name}</button>
          )}
          <button onClick={() => { disconnect(); closePicker(); }} className="press flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line-strong text-[14px] text-muted hover:text-fg"><LogOut className="size-4" />Disconnect</button>
        </div>
      ) : (
        <div className="p-3">
          {wallets.length === 0 && (
            <div className="p-4 text-[14px] text-muted">
              <Wallet className="mb-3 size-6 text-muted-2" />
              No wallet found in this browser. Install one that supports Elysium (any EVM wallet works, such as Rabby or MetaMask), then reload.
            </div>
          )}
          <ul className="space-y-1">
            {wallets.map((w) => (
              <li key={w.uuid}>
                <button disabled={connecting} onClick={() => connect(w)} className="press group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-surface-2 disabled:opacity-50">
                  <img src={w.icon} alt="" className="size-8 rounded-lg" />
                  <span className="flex-1 text-[15px]">{w.name}</span>
                  <ArrowRight className="size-4 -translate-x-1 text-muted-2 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                </button>
              </li>
            ))}
          </ul>
          {error && <p className="px-3 pb-2 pt-3 text-[13px] text-negative">{error}</p>}
          <p className="px-3 pb-2 pt-3 text-[12px] text-muted-2">Par never holds your funds. Every action is a transaction you sign.</p>
        </div>
      )}
    </Modal>
  );
}

export function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { launches, now } = useData();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  useEffect(() => { if (open) { setQ(""); setI(0); } }, [open]);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    return launches.filter((l) => !s || l.name.toLowerCase().includes(s) || l.symbol.toLowerCase().includes(s) || l.token.toLowerCase().includes(s) || l.id.toLowerCase().includes(s)).slice(0, 8);
  }, [q, launches]);
  const go = (id: string) => { onClose(); nav(`/app/t/${id}`); };
  return (
    <Modal open={open} onClose={onClose} title="Search launches" wide>
      <label className="flex h-16 items-center gap-3 border-b border-line px-5">
        <Search className="size-[18px] shrink-0 text-muted-2" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Search by name, ticker or address"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(x + 1, results.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
            if (e.key === "Enter" && results[i]) go(results[i].id);
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-2" aria-label="Search launches" />
        <kbd className="grid h-6 shrink-0 place-items-center rounded-md border border-line-strong px-2 font-mono text-[11px] text-muted-2">esc</kbd>
      </label>
      <div className="flex items-center justify-between px-5 pb-1 pt-3.5"><span className="label">{q.trim() ? `${results.length} match${results.length === 1 ? "" : "es"}` : "Launches"}</span></div>
      <ul className="max-h-[min(52vh,420px)] overflow-y-auto px-2 pb-2" role="listbox" aria-label="Results">
        {results.map((l, k) => (
          <li key={l.id} role="option" aria-selected={k === i}>
            <button onMouseEnter={() => setI(k)} onClick={() => go(l.id)} className={`flex w-full items-center gap-3.5 rounded-lg px-3 py-2.5 text-left transition-colors ${k === i ? "bg-surface-2" : ""}`}>
              <TokenImage src={l.image} symbol={l.symbol} seed={l.token} className="size-9 shrink-0 rounded-lg border border-line" />
              <span className="min-w-0 flex-1 truncate text-[15px]">{l.name} <span className="text-muted-2">{l.symbol}</span></span>
              {stateAt(l, now) === "sale"
                ? <span className="shrink-0 rounded-full border border-brand/40 px-2 py-0.5 text-[12px] text-brand">In sale</span>
                : <span className="shrink-0 tabular text-[14px] text-muted">{usd(l.mcapUsd)}</span>}
            </button>
          </li>
        ))}
        {!results.length && <li className="px-3 py-10 text-center text-[14px] text-muted">No launches match “{q}”.</li>}
      </ul>
      <div className="flex items-center gap-4 border-t border-line px-5 py-3 font-mono text-[11px] text-muted-2 max-sm:hidden">
        <span className="inline-flex items-center gap-1.5"><kbd className="rounded border border-line-strong px-1.5">↑</kbd><kbd className="rounded border border-line-strong px-1.5">↓</kbd>move</span>
        <span className="inline-flex items-center gap-1.5"><kbd className="rounded border border-line-strong px-1.5">↵</kbd>open</span>
      </div>
    </Modal>
  );
}
