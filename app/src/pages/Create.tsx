import { ImagePlus, Info, Plus, Rocket, Trash2 } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { isAddress, parseEther, type Address } from "viem";
import { DevBadge, LockBadge, TaxBadge } from "../components/Badges";
import { Frame, Headline } from "../components/Frame";
import { HypeLogo, TelegramLogo, XLogo } from "../components/icons";
import { Tooltip } from "../components/Tooltip";
import { FACTORY, SAMPLE_MODE } from "../chain/config";
import * as tx from "../chain/tx";
import { useWallet } from "../chain/wallet";
import { useData } from "../data/store";
import type { Launch } from "../data/types";
import { feePct, pct } from "../lib/format";

const BURN = "0x000000000000000000000000000000000000dEaD";
const DURATIONS = [{ s: 300, l: "5 min" }, { s: 900, l: "15 min" }, { s: 3600, l: "1 hour" }, { s: 6 * 3600, l: "6 hours" }, { s: 86400, l: "24 hours" }];
type Row = { to: string; bps: number; isTeam: boolean; label: string };

async function toWebpDataUrl(file: File, size = 256): Promise<string> {
  const bmp = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const ctx = c.getContext("2d")!;
  const s = Math.min(bmp.width, bmp.height);
  ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    const url = c.toDataURL("image/webp", q);
    if (url.length < 36_000) return url;
  }
  throw new Error("That image is too detailed to store on-chain even at low quality. Try a simpler one.");
}

export default function Create() {
  const nav = useNavigate();
  const { address, client, openPicker, ensureChain } = useWallet();
  const { refresh, now } = useData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [f, setF] = useState({
    name: "", symbol: "", description: "", image: "", x: "", telegram: "", website: "",
    saleBps: 5000, devBps: 1000, saleDuration: 900, minRaise: "1", maxRaise: "", lpShareBps: 8000,
    rampDuration: 300, startFee: 300_000, floorFee: 10_000, devCliffH: 24, devVestingD: 30, treasury: "",
  });
  const [tax, setTax] = useState<Row[]>([{ to: BURN, bps: 6000, isTeam: false, label: "Burn" }, { to: "", bps: 4000, isTeam: true, label: "Team" }]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const lpBps = 10000 - f.saleBps - f.devBps;

  const resolvedTax = tax.map((r) => ({ ...r, to: r.isTeam && !r.to ? address ?? "" : r.to }));
  const problems = useMemo(() => {
    const p: string[] = [];
    if (!f.name.trim()) p.push("Give the token a name.");
    if (!/^[A-Z0-9]{2,10}$/.test(f.symbol)) p.push("Ticker: 2–10 letters or digits.");
    if (!f.image) p.push("Add an image.");
    if (lpBps < 500) p.push("Leave at least 5% of supply for liquidity.");
    if (!(Number(f.minRaise) >= 0.01)) p.push("Minimum raise must be at least 0.01 HYPE.");
    if (f.maxRaise && Number(f.maxRaise) < Number(f.minRaise)) p.push("The cap can't be below the minimum.");
    if (f.floorFee > f.startFee) p.push("The opening fee must be at least the tax.");
    const sum = tax.reduce((s, r) => s + r.bps, 0);
    if (sum !== 10000) p.push(`Tax split must add up to 100% (now ${pct(sum / 100, 0)}).`);
    if (resolvedTax.some((r) => !isAddress(r.to))) p.push(address ? "Every tax recipient needs a valid address." : "Connect a wallet to fill in the team address.");
    if (f.treasury && !isAddress(f.treasury)) p.push("Treasury must be a valid address.");
    return p;
  }, [f, tax, lpBps, resolvedTax, address]);

  const preview: Launch = {
    id: "preview", token: "0x", name: f.name || "Your token", symbol: f.symbol || "TICKER", image: f.image, creator: address ?? "0x0000000000000000000000000000000000000000",
    createdAt: now, state: "live", saleStart: now, saleEnd: now, openTime: now - 1, rampDuration: f.rampDuration, startFee: f.startFee, floorFee: f.floorFee,
    devCliff: f.devCliffH * 3600, devVesting: f.devVestingD * 86400, minRaise: Number(f.minRaise) || 0, maxRaise: Number(f.maxRaise) || 0,
    committed: 0, accepted: 0, totalSupply: 1e9, priceUsd: 0, priceHype: 0, mcapUsd: 0, change24h: 0, volume24h: 0, volume1h: 0, trades24h: 0, liquidityUsd: 0, candles: [],
    fairness: { devShareBps: f.devBps, saleShareBps: f.saleBps, lpShareBps: lpBps, raiseToPoolBps: f.lpShareBps, teamTaxBps: tax.filter((r) => r.isTeam).reduce((s, r) => s + r.bps, 0) },
    tax: resolvedTax, sample: false,
  };

  async function onImage(file?: File) {
    if (!file) return;
    setErr(undefined);
    try { set("image", await toWebpDataUrl(file)); } catch (e) { setErr((e as Error).message); }
  }

  async function submit() {
    if (!client) return openPicker();
    if (problems.length) return setErr(problems[0]);
    setBusy(true); setErr(undefined);
    try {
      await ensureChain();
      const meta = { name: f.name.trim(), symbol: f.symbol, description: f.description.trim() || undefined, image: f.image, x: f.x || undefined, telegram: f.telegram || undefined, website: f.website || undefined };
      const uri = "data:application/json;base64," + btoa(unescape(encodeURIComponent(JSON.stringify(meta))));
      if (uri.length > 48_000) throw new Error("Image and description are too large together. Use a simpler image.");
      const params = {
        name: f.name.trim(), symbol: f.symbol, totalSupply: parseEther("1000000000"), saleBps: f.saleBps, lpBps, devBps: f.devBps,
        saleStart: 0n, saleDuration: f.saleDuration, minRaise: parseEther(f.minRaise), maxRaise: f.maxRaise ? parseEther(f.maxRaise) : 0n,
        lpShareBps: f.lpShareBps, treasury: (f.treasury || address) as Address, rampDuration: f.rampDuration, startFee: f.startFee, floorFee: f.floorFee,
        tickSpacing: 60, devCliff: f.devCliffH * 3600, devVesting: f.devVestingD * 86400,
      };
      const { launch } = await tx.createLaunch(client, params, resolvedTax.map((r) => ({ to: r.to as Address, bps: r.bps, isTeam: r.isTeam })), uri);
      await refresh();
      nav(`/app/t/${launch}`);
    } catch (e) { setErr(tx.errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-12">
      <header className="rise max-w-[760px]">
        <span className="label inline-flex h-6 items-center rounded-full border border-line-strong px-2.5">Launch</span>
        <Headline lead="Launch a token" rest="everyone buys at the same price." className="mt-4 text-[38px] leading-[1.05] sm:text-[52px]" />
        <p className="mt-4 text-[15px] leading-relaxed text-muted">Pick the sale window and the split. Par runs the sale, opens the pool at the clearing price behind a fee ramp, locks the liquidity and vests your allocation in public. Nothing here can be changed after launch.</p>
      </header>
      {SAMPLE_MODE && <p className="rise mt-6 border-l-2 border-warning/80 py-1 pl-4 text-[13.5px] text-muted"><span className="text-fg">Not live on this network yet.</span> The form works and previews your launch; submitting needs a deployed Par factory.</p>}

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-10">
          <Section n="01" title="Token" hint="Name, ticker, image and links are written on-chain once, in the launch transaction.">
            <div className="flex gap-4">
              <button type="button" onClick={() => fileRef.current?.click()} aria-label="Upload token image"
                className="press group relative grid size-[104px] shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-line-strong bg-surface hover:border-brand/60">
                {f.image ? <img src={f.image} alt="Token image" className="size-full object-cover" /> : <span className="flex flex-col items-center gap-1.5 text-[12px] text-muted"><ImagePlus className="size-5" />Image</span>}
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => onImage(e.target.files?.[0])} />
              </button>
              <div className="grid flex-1 gap-3 sm:grid-cols-[1fr_160px]">
                <Field label="Name"><input className={input} maxLength={32} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Blue Hour" /></Field>
                <Field label="Ticker"><input className={`${input} font-mono uppercase`} maxLength={10} value={f.symbol} onChange={(e) => set("symbol", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="BLUE" /></Field>
              </div>
            </div>
            <Field label="Description (optional)"><textarea className={`${input} h-20 resize-none py-2.5`} maxLength={280} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="What it is, in a sentence or two." /></Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={<span className="inline-flex items-center gap-1.5"><XLogo size={12} />X</span>}><input className={input} value={f.x} onChange={(e) => set("x", e.target.value)} placeholder="https://x.com/…" /></Field>
              <Field label={<span className="inline-flex items-center gap-1.5"><TelegramLogo size={13} />Telegram</span>}><input className={input} value={f.telegram} onChange={(e) => set("telegram", e.target.value)} placeholder="https://t.me/…" /></Field>
              <Field label="Website"><input className={input} value={f.website} onChange={(e) => set("website", e.target.value)} placeholder="https://…" /></Field>
            </div>
          </Section>

          <Section n="02" title="Supply" hint="1,000,000,000 tokens. Liquidity takes what the sale and dev don't; any of it not paired at the clearing price is burned.">
            <Slider label="Sold in the sale" value={f.saleBps} min={1000} max={8500} step={250} onChange={(v) => set("saleBps", v)} fmt={(v) => pct(v / 100, 0)} />
            <Slider label="Dev allocation" value={f.devBps} min={0} max={2000} step={100} onChange={(v) => set("devBps", v)} fmt={(v) => pct(v / 100, 0)} tip="Capped at 20%. Locked and vested to your public wallet." />
            <SplitBar sale={f.saleBps} lp={lpBps} dev={f.devBps} />
          </Section>

          <Section n="03" title="Sale" hint="Everyone who commits during the window pays the same clearing price.">
            <Field label="Window">
              <div className="flex flex-wrap gap-2">{DURATIONS.map((d) => <Chip key={d.s} on={f.saleDuration === d.s} onClick={() => set("saleDuration", d.s)}>{d.l}</Chip>)}</div>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Minimum raise" tip="Below this, the sale fails and everyone is refunded in full."><HypeInput value={f.minRaise} onChange={(v) => set("minRaise", v)} /></Field>
              <Field label="Cap (optional)" tip="Above the cap, every committer is filled pro rata and refunded the rest."><HypeInput value={f.maxRaise} onChange={(v) => set("maxRaise", v)} placeholder="No cap" /></Field>
            </div>
            <Slider label="Raise paired into locked liquidity" value={f.lpShareBps} min={5000} max={10000} step={500} onChange={(v) => set("lpShareBps", v)} fmt={(v) => pct(v / 100, 0)} tip="The rest goes to your treasury. At least 50%." />
          </Section>

          <Section n="04" title="Fees and tax" hint="The hook charges a high fee at open that falls to your tax rate, so sniping the first block costs more than it earns.">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Opening fee"><Select value={f.startFee} onChange={(v) => set("startFee", v)} options={[100_000, 200_000, 300_000, 500_000].map((v) => ({ v, l: feePct(v) }))} /></Field>
              <Field label="Falls over"><Select value={f.rampDuration} onChange={(v) => set("rampDuration", v)} options={[60, 180, 300, 900, 1800, 3600].map((v) => ({ v, l: v < 3600 ? `${v / 60} min` : "1 hour" }))} /></Field>
              <Field label="Tax after that"><Select value={f.floorFee} onChange={(v) => set("floorFee", v)} options={[0, 3_000, 5_000, 10_000, 20_000, 30_000, 50_000].map((v) => ({ v, l: feePct(v) }))} /></Field>
            </div>
            <Field label="Where the tax goes" tip="Fixed at launch. Anything paid to your own wallet or treasury is shown publicly with a Team badge.">
              <div className="space-y-2">
                {tax.map((r, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <select aria-label="Recipient type" className={`${input} !w-[118px] shrink-0`} value={r.label}
                      onChange={(e) => { const label = e.target.value; setTax((t) => t.map((x, j) => j === i ? { ...x, label, isTeam: label === "Team", to: label === "Burn" ? BURN : label === "Team" ? "" : x.to === BURN ? "" : x.to } : x)); }}>
                      <option>Burn</option><option>Team</option><option>Buyback</option><option>Community</option>
                    </select>
                    <input aria-label="Recipient address" className={`${input} order-last min-w-0 basis-full font-mono text-[13px] sm:order-none sm:basis-auto sm:flex-1`} disabled={r.label === "Burn"} value={r.label === "Burn" ? "Burn address" : r.isTeam && !r.to ? (address ?? "") : r.to}
                      placeholder={r.isTeam ? "Your wallet" : "0x…"} onChange={(e) => setTax((t) => t.map((x, j) => j === i ? { ...x, to: e.target.value.trim() } : x))} />
                    <div className="relative ml-auto w-[84px] shrink-0 sm:ml-0">
                      <input aria-label="Share" inputMode="numeric" className={`${input} pr-6 text-right tabular`} value={r.bps / 100} onChange={(e) => { const n = Math.max(0, Math.min(100, Number(e.target.value.replace(/\D/g, "")) || 0)); setTax((t) => t.map((x, j) => j === i ? { ...x, bps: n * 100 } : x)); }} />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[13px] text-muted-2">%</span>
                    </div>
                    <Tooltip content="Remove recipient"><button aria-label="Remove recipient" disabled={tax.length === 1} onClick={() => setTax((t) => t.filter((_, j) => j !== i))} className="press grid size-9 shrink-0 place-items-center rounded-lg text-muted-2 hover:text-negative disabled:opacity-30"><Trash2 className="size-4" /></button></Tooltip>
                  </div>
                ))}
                {tax.length < 4 && <button onClick={() => setTax((t) => [...t, { to: "", bps: 0, isTeam: false, label: "Buyback" }])} className="press inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><Plus className="size-4" />Add recipient</button>}
              </div>
            </Field>
          </Section>

          <Section n="05" title="Your allocation" hint="Vesting starts after the fee ramp ends plus the cliff, and pays out linearly to the wallet that creates the launch.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Cliff"><Select value={f.devCliffH} onChange={(v) => set("devCliffH", v)} options={[0, 24, 72, 168, 720].map((v) => ({ v, l: v === 0 ? "None" : v < 168 ? `${v / 24} day${v > 24 ? "s" : ""}` : v === 168 ? "1 week" : "30 days" }))} /></Field>
              <Field label="Vesting"><Select value={f.devVestingD} onChange={(v) => set("devVestingD", v)} options={[0, 7, 30, 90, 180, 365].map((v) => ({ v, l: v === 0 ? "All at cliff" : `${v} days` }))} /></Field>
            </div>
            <Field label="Treasury (optional)" tip="Receives the part of the raise not paired into liquidity. Defaults to your wallet."><input className={`${input} font-mono text-[13px]`} value={f.treasury} onChange={(e) => set("treasury", e.target.value.trim())} placeholder={address ?? "0x…"} /></Field>
          </Section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <Frame className="bg-[#0a1715]/90">
            <div className="border-b border-line px-5 py-3.5"><span className="label">Preview</span></div>
            <div className="p-5">
              <div className="flex items-center gap-3">
                {f.image ? <img src={f.image} alt="" className="size-12 rounded-[10px] border border-line object-cover" /> : <span className="grid size-12 place-items-center rounded-[10px] border border-dashed border-line-strong text-muted-2"><ImagePlus className="size-4" /></span>}
                <div className="min-w-0"><div className="truncate text-[16px]">{preview.name}</div><div className="text-[13px] text-muted-2">{preview.symbol} · <span className="inline-flex items-center gap-1"><HypeLogo size={12} />HYPE</span></div></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1"><DevBadge l={preview} /><TaxBadge l={preview} /><LockBadge l={preview} /></div>
              <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-[13.5px]">
                {[["Sale", `${DURATIONS.find((d) => d.s === f.saleDuration)?.l} · ${pct(f.saleBps / 100, 0)} of supply`],
                  ["Minimum / cap", `${f.minRaise || 0} / ${f.maxRaise || "none"} HYPE`],
                  ["Pool", `${pct(f.lpShareBps / 100, 0)} of the raise, locked`],
                  ["Fee ramp", `${feePct(f.startFee)} → ${feePct(f.floorFee)} over ${f.rampDuration < 3600 ? `${f.rampDuration / 60} min` : "1 hour"}`],
                  ["Dev", `${pct(f.devBps / 100, 0)}, ${f.devCliffH}h cliff, ${f.devVestingD}d vesting`]].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>
                ))}
              </dl>
              {err && <p role="alert" className="pop mt-4 rounded-lg bg-negative/[0.08] px-3 py-2.5 text-[13px] text-negative">{err}</p>}
              {!err && problems.length > 0 && <p className="mt-4 flex gap-2 text-[13px] text-muted"><Info className="mt-0.5 size-4 shrink-0 text-muted-2" />{problems[0]}</p>}
              <button onClick={submit} disabled={busy || (!!address && (problems.length > 0 || !FACTORY))}
                className="btn-brand press mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-45">
                {busy ? <><span className="size-4 animate-spin rounded-full border-2 border-brand-ink/30 border-t-brand-ink" />Confirm in your wallet…</> : address ? <><Rocket className="size-4" />Launch {f.symbol || "token"}</> : "Connect wallet"}
              </button>
              <p className="mt-3 text-[12px] leading-relaxed text-muted-2">One transaction creates the token, the sale and its rules. Settings can't be changed afterwards.</p>
            </div>
          </Frame>
        </aside>
      </div>
    </div>
  );
}

const input = "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-[14px] outline-none transition-colors placeholder:text-muted-2 focus:border-brand/70 disabled:opacity-60";

function Section({ n, title, hint, children }: { n: string; title: string; hint: string; children: ReactNode }) {
  return (
    <section className="rise grid gap-5 border-t border-line pt-8 md:grid-cols-[200px_minmax(0,1fr)]">
      <div>
        <span className="grid size-8 place-items-center border border-line-strong font-mono text-[11px] text-muted">{n}</span>
        <h2 className="mt-3 text-[20px] tracking-[-0.02em]">{title}</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-2">{hint}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Field({ label, tip, children }: { label: ReactNode; tip?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1.5 text-[13px] text-muted">{label}
        {tip && <Tooltip content={tip}><span tabIndex={0} className="text-muted-2 hover:text-fg"><Info className="size-3.5" /></span></Tooltip>}
      </span>
      {children}
    </label>
  );
}

function HypeInput({ value, onChange, placeholder = "0" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative">
      <input inputMode="decimal" className={`${input} pr-20 tabular`} value={value} placeholder={placeholder} onChange={(e) => { const v = e.target.value.replace(",", "."); if (/^\d*\.?\d*$/.test(v)) onChange(v); }} />
      <span className="pointer-events-none absolute right-3 top-1/2 inline-flex -translate-y-1/2 items-center gap-1.5 text-[13px] text-muted"><HypeLogo size={14} />HYPE</span>
    </div>
  );
}

function Select<T extends number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; l: string }[] }) {
  return <select className={input} value={value} onChange={(e) => onChange(Number(e.target.value) as T)}>{options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>;
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={on} className={`press h-9 rounded-full border px-3.5 text-[13px] ${on ? "border-brand/60 bg-brand/10 text-fg" : "border-line-strong text-muted hover:text-fg"}`}>{children}</button>;
}

function Slider({ label, value, min, max, step, onChange, fmt, tip }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string; tip?: string }) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <Field label={<span className="flex w-full justify-between">{label}</span>} tip={tip}>
      <div className="flex items-center gap-4">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-surface-2 accent-[var(--color-brand)]"
          style={{ background: `linear-gradient(90deg, var(--color-brand) ${p}%, var(--color-surface-2) ${p}%)` }} />
        <span className="w-12 text-right text-[14px] tabular">{fmt(value)}</span>
      </div>
    </Field>
  );
}

function SplitBar({ sale, lp, dev }: { sale: number; lp: number; dev: number }) {
  const segs = [["Sale", sale, "var(--color-brand)"], ["Liquidity", lp, "var(--color-positive)"], ["Dev", dev, "var(--color-warning)"]] as const;
  return (
    <div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">{segs.map(([n, v, c]) => <span key={n} className="transition-[flex-grow] duration-300" style={{ flexGrow: Math.max(v, 0), background: c }} />)}</div>
      <div className="mt-2 flex flex-wrap gap-x-4 text-[12.5px] text-muted">{segs.map(([n, v, c]) => <span key={n} className="inline-flex items-center gap-1.5"><i className="size-2 rounded-sm" style={{ background: c }} />{n} {pct(Math.max(v, 0) / 100, 0)}</span>)}</div>
    </div>
  );
}
