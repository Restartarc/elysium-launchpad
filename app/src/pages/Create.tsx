import { Coins, Eye, Globe, ImagePlus, Info, Lightbulb, Lock, Percent, Plus, Receipt, Rocket, Timer, Trash2, Undo2, UserRound } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { isAddress, parseEther, type Address } from "viem";
import { DevBadge, LockBadge, TaxBadge } from "../components/Badges";
import { Dropdown } from "../components/Dropdown";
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

/** Largest sale share (bps, on the slider's 2.5% steps) that still leaves the pool enough tokens to pair
 *  `lpShareBps` of the raise at the clearing price. Mirrors LaunchFactory: lpBps * 10_000 >= saleBps * lpShareBps. */
const maxSaleBps = (devBps: number, lpShareBps: number) => Math.floor(((10_000 - devBps) * 10_000) / (10_000 + lpShareBps) / 250) * 250;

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
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => {
    const n = { ...p, [k]: v };
    // a bigger dev share or pool share lowers the sale ceiling: pull the sale share down with it
    return { ...n, saleBps: Math.min(n.saleBps, maxSaleBps(n.devBps, n.lpShareBps)) };
  });
  const saleCap = maxSaleBps(f.devBps, f.lpShareBps);
  const lpBps = 10000 - f.saleBps - f.devBps;

  const resolvedTax = tax.map((r) => ({ ...r, to: r.isTeam && !r.to ? address ?? "" : r.to }));
  const problems = useMemo(() => {
    const p: string[] = [];
    if (!f.name.trim()) p.push("Give the token a name.");
    if (!/^[A-Z0-9]{2,10}$/.test(f.symbol)) p.push("Ticker: 2–10 letters or digits.");
    if (!f.image) p.push("Add an image.");
    if (lpBps < 500) p.push("Leave at least 5% of supply for liquidity.");
    if (lpBps * 10_000 < f.saleBps * f.lpShareBps) p.push("The pool needs more supply to pair that share of the raise. Lower the sale share.");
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

  const rampLabel = f.rampDuration < 3600 ? `${f.rampDuration / 60} min` : "1 hour";
  const summary: [string, ReactNode][] = [
    ["Sale window", DURATIONS.find((d) => d.s === f.saleDuration)?.l ?? ""],
    ["Sold in the sale", pct(f.saleBps / 100, 0)],
    ["Minimum raise", <Hype v={f.minRaise || "0"} />],
    ["Cap", f.maxRaise ? <Hype v={f.maxRaise} /> : "None"],
    ["Raise to locked pool", pct(f.lpShareBps / 100, 0)],
    ["Fee ramp", `${feePct(f.startFee)} → ${feePct(f.floorFee)}, ${rampLabel}`],
    ["Your allocation", `${pct(f.devBps / 100, 0)}, vests ${f.devVestingD ? `${f.devVestingD}d` : "at cliff"}`],
  ];

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-12">
      <header className="rise max-w-[760px]">
        <Headline lead="Launch a token" rest="everyone buys at the same price." className="text-[36px] leading-[1.05] sm:text-[48px]" />
        <p className="mt-4 text-[15.5px] leading-relaxed text-muted">Pick the sale window and the split. Par runs the sale, opens the pool at the clearing price behind a fee ramp, locks the liquidity and vests your allocation in public.</p>
      </header>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          <Panel icon={<Coins />} title="The token" meta="Written on-chain once">
            <div className="grid gap-6 p-5 sm:grid-cols-[176px_minmax(0,1fr)] sm:p-6">
              <div>
                <FieldHead label="Picture" />
                <div className="flex items-center gap-4 sm:block">
                <button type="button" onClick={() => fileRef.current?.click()} aria-label="Upload token picture"
                  className="press group relative grid aspect-square w-28 shrink-0 place-items-center sm:w-full sm:max-w-[176px] overflow-hidden rounded-md border border-dashed border-line-strong bg-surface transition-colors hover:border-brand/60">
                  {f.image ? <img src={f.image} alt="Token picture" className="size-full object-cover" /> : <span className="flex flex-col items-center gap-2 text-[13px] text-muted"><ImagePlus className="size-6 text-muted-2 transition-colors group-hover:text-brand" />Drop or choose</span>}
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => onImage(e.target.files?.[0])} />
                </button>
                <p className="text-[12.5px] leading-relaxed text-muted-2 sm:mt-2.5">Square works best. Redrawn here to fit on-chain.</p>
                </div>
              </div>
              <div className="space-y-5">
                <div><FieldHead label="Name" right={`${f.name.length}/32`} htmlFor="c-name" /><input id="c-name" className={input} maxLength={32} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Blue Hour" /></div>
                <div><FieldHead label="Ticker" right={`${f.symbol.length}/10`} htmlFor="c-sym" /><input id="c-sym" className={`${input} font-mono uppercase`} maxLength={10} value={f.symbol} onChange={(e) => set("symbol", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="BLUE" /></div>
              </div>
            </div>
            <div className="space-y-5 px-5 pb-6 sm:px-6">
              <div><FieldHead label="Description" right="Optional" htmlFor="c-desc" /><textarea id="c-desc" className={`${input} h-24 resize-none py-3`} maxLength={280} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="What it is, in a line or two." /></div>
              <div className="grid gap-4 xl:grid-cols-3">
                <div><FieldHead label="X" right="Optional" htmlFor="c-x" /><IconInput id="c-x" icon={<XLogo size={14} />} value={f.x} onChange={(v) => set("x", v)} placeholder="https://x.com/…" /></div>
                <div><FieldHead label="Telegram" right="Optional" htmlFor="c-tg" /><IconInput id="c-tg" icon={<TelegramLogo size={15} />} value={f.telegram} onChange={(v) => set("telegram", v)} placeholder="https://t.me/…" /></div>
                <div><FieldHead label="Website" right="Optional" htmlFor="c-web" /><IconInput id="c-web" icon={<Globe className="size-4" />} value={f.website} onChange={(v) => set("website", v)} placeholder="https://…" /></div>
              </div>
              <Note>Everything in this box is public and can't be edited after launch. Double-check the ticker and links.</Note>
            </div>
          </Panel>

          <Panel icon={<Percent />} title="Supply and sale" meta="1,000,000,000 tokens">
            <div className="space-y-6 p-5 sm:p-6">
              <div className="grid gap-6 sm:grid-cols-2">
                <Slider label="Sold in the sale" value={f.saleBps} min={1000} max={saleCap} step={250} onChange={(v) => set("saleBps", v)} fmt={(v) => pct(v / 100, 0)} tip={`Up to ${pct(saleCap / 100, 1)} with these settings, so the pool keeps enough supply to pair ${pct(f.lpShareBps / 100, 0)} of the raise at the sale price.`} />
                <Slider label="Your allocation" value={f.devBps} min={0} max={2000} step={100} onChange={(v) => set("devBps", v)} fmt={(v) => pct(v / 100, 0)} tip="Capped at 20%. Locked and vested to your public wallet." />
              </div>
              <SplitBar sale={f.saleBps} lp={lpBps} dev={f.devBps} />
              <div>
                <FieldHead label="Sale window" right="Everyone pays one price" />
                <div className="flex flex-wrap gap-2">{DURATIONS.map((d) => <Chip key={d.s} on={f.saleDuration === d.s} onClick={() => set("saleDuration", d.s)}>{d.l}</Chip>)}</div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><FieldHead label="Minimum raise" tip="Below this, the sale fails and everyone is refunded in full." htmlFor="c-min" /><HypeInput id="c-min" value={f.minRaise} onChange={(v) => set("minRaise", v)} /></div>
                <div><FieldHead label="Cap" right="Optional" tip="Above the cap, every committer is filled pro rata and refunded the rest." htmlFor="c-cap" /><HypeInput id="c-cap" value={f.maxRaise} onChange={(v) => set("maxRaise", v)} placeholder="No cap" /></div>
              </div>
              <Slider label="Raise paired into locked liquidity" value={f.lpShareBps} min={5000} max={10000} step={500} onChange={(v) => set("lpShareBps", v)} fmt={(v) => pct(v / 100, 0)} tip="The rest goes to your treasury. At least 50%." />
            </div>
          </Panel>

          <Panel icon={<Receipt />} title="Fees and tax" meta="Set by the hook">
            <div className="space-y-6 p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <div><FieldHead label="Opening fee" /><Dropdown label="Opening fee" value={f.startFee} onChange={(v) => set("startFee", v)} options={[100_000, 200_000, 300_000, 500_000].map((v) => ({ v, l: feePct(v) }))} /></div>
                <div><FieldHead label="Falls over" /><Dropdown label="Falls over" value={f.rampDuration} onChange={(v) => set("rampDuration", v)} options={[60, 180, 300, 900, 1800, 3600].map((v) => ({ v, l: v < 3600 ? `${v / 60} min` : "1 hour" }))} /></div>
                <div><FieldHead label="Tax after that" /><Dropdown label="Tax after that" value={f.floorFee} onChange={(v) => set("floorFee", v)} options={[0, 3_000, 5_000, 10_000, 20_000, 30_000, 50_000].map((v) => ({ v, l: feePct(v) }))} /></div>
              </div>
              <div>
                <FieldHead label="Where the tax goes" right={`${pct(tax.reduce((s, r) => s + r.bps, 0) / 100, 0)} of 100%`} tip="Fixed at launch. Anything paid to your own wallet or treasury is shown publicly with a Team badge." />
                <div className="space-y-2.5">
                  {tax.map((r, i) => (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_92px_44px] gap-2 sm:grid-cols-[140px_minmax(0,1fr)_92px_44px]">
                      <Dropdown label="Recipient type" className="col-span-3 sm:col-span-1" value={r.label}
                        onChange={(label) => setTax((t) => t.map((x, j) => j === i ? { ...x, label, isTeam: label === "Team", to: label === "Burn" ? BURN : label === "Team" ? "" : x.to === BURN ? "" : x.to } : x))}
                        options={["Burn", "Team", "Buyback", "Community"].map((v) => ({ v, l: v }))} />
                      <input aria-label="Recipient address" className={`${input} font-mono text-[13px]`} disabled={r.label === "Burn"} value={r.label === "Burn" ? "Burn address" : r.isTeam && !r.to ? (address ?? "") : r.to}
                        placeholder={r.isTeam ? "Your wallet" : "0x…"} onChange={(e) => setTax((t) => t.map((x, j) => j === i ? { ...x, to: e.target.value.trim() } : x))} />
                      <div className="relative">
                        <input aria-label="Share" inputMode="numeric" className={`${input} pr-8 text-right tabular`} value={r.bps / 100} onChange={(e) => { const n = Math.max(0, Math.min(100, Number(e.target.value.replace(/\D/g, "")) || 0)); setTax((t) => t.map((x, j) => j === i ? { ...x, bps: n * 100 } : x)); }} />
                        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] text-muted-2">%</span>
                      </div>
                      <Tooltip content="Remove recipient"><button aria-label="Remove recipient" disabled={tax.length === 1} onClick={() => setTax((t) => t.filter((_, j) => j !== i))} className="press grid h-11 w-11 place-items-center rounded-md border border-line-strong text-muted-2 hover:border-negative/50 hover:text-negative disabled:opacity-30"><Trash2 className="size-4" /></button></Tooltip>
                    </div>
                  ))}
                </div>
                {tax.length < 4 && <button onClick={() => setTax((t) => [...t, { to: "", bps: 0, isTeam: false, label: "Buyback" }])} className="press mt-3 inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-[13px] text-muted hover:text-fg"><Plus className="size-4" />Add recipient</button>}
              </div>
            </div>
          </Panel>

          <Panel icon={<UserRound />} title="Your allocation" meta={`${pct(f.devBps / 100, 0)} of supply`}>
            <div className="space-y-6 p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div><FieldHead label="Cliff" /><Dropdown label="Cliff" value={f.devCliffH} onChange={(v) => set("devCliffH", v)} options={[0, 24, 72, 168, 720].map((v) => ({ v, l: v === 0 ? "None" : v < 168 ? `${v / 24} day${v > 24 ? "s" : ""}` : v === 168 ? "1 week" : "30 days" }))} /></div>
                <div><FieldHead label="Vesting" /><Dropdown label="Vesting" value={f.devVestingD} onChange={(v) => set("devVestingD", v)} options={[0, 7, 30, 90, 180, 365].map((v) => ({ v, l: v === 0 ? "All at cliff" : `${v} days` }))} /></div>
              </div>
              <div><FieldHead label="Treasury" right="Optional" tip="Receives the part of the raise not paired into liquidity. Defaults to your wallet." htmlFor="c-tre" /><input id="c-tre" className={`${input} font-mono text-[13px]`} value={f.treasury} onChange={(e) => set("treasury", e.target.value.trim())} placeholder={address ?? "0x…"} /></div>
              <p className="text-[13px] leading-relaxed text-muted-2">Vesting starts when the fee ramp ends plus the cliff, and pays out linearly to the wallet that creates the launch.</p>
            </div>
          </Panel>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-8">
          <Panel icon={<Rocket />} title="The launch" meta={<span className="inline-flex items-center gap-1.5"><HypeLogo size={13} />Elysium</span>}>
            <div className="flex items-center gap-3.5 border-b border-line p-5">
              {f.image ? <img src={f.image} alt="" className="size-14 rounded-md border border-line object-cover" /> : <span className="grid size-14 place-items-center rounded-md border border-line-strong bg-surface text-muted-2"><ImagePlus className="size-5" /></span>}
              <div className="min-w-0 flex-1"><div className="truncate text-[17px]">{f.name || "Your token"}</div><div className="font-mono text-[13px] text-muted-2">${f.symbol || "TICKER"}</div></div>
              <span className="inline-flex items-center gap-1.5 text-[14px]"><HypeLogo size={16} />HYPE</span>
            </div>
            <div className="flex flex-wrap gap-1 border-b border-line px-5 py-3"><DevBadge l={preview} /><TaxBadge l={preview} /><LockBadge l={preview} /></div>
            <dl className="space-y-3 border-b border-line p-5 text-[14px]">
              {summary.map(([k, v]) => <div key={k} className="flex items-center justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="text-right tabular">{v}</dd></div>)}
            </dl>
            <div className="space-y-4 p-5">
              {SAMPLE_MODE && <Note tone="warn">Par isn't live on this network yet. The form previews your launch; submitting needs the factory deployed.</Note>}
              {err && <p role="alert" className="pop rounded-md bg-negative/[0.08] px-3.5 py-3 text-[13.5px] text-negative">{err}</p>}
              {!err && problems.length > 0 && <p className="flex gap-2 text-[13.5px] text-muted"><Info className="mt-0.5 size-4 shrink-0 text-muted-2" />{problems[0]}</p>}
              <button onClick={submit} disabled={busy || (!!address && (problems.length > 0 || !FACTORY))}
                className="btn-brand press flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-45">
                {busy ? <><span className="size-4 animate-spin rounded-full border-2 border-brand-ink/30 border-t-brand-ink" />Confirm in your wallet…</> : address ? <><Rocket className="size-4" />Launch {f.symbol || "token"}</> : "Connect wallet"}
              </button>
              <p className="text-center text-[12.5px] leading-relaxed text-muted-2">One transaction creates the token, the sale and its rules. You pay only gas.</p>
            </div>
          </Panel>

          <Panel icon={<Lightbulb />} title="Before you launch">
            <ul className="space-y-5 p-5 text-[14px] leading-relaxed">
              {[[<Lock />, "Nothing changes later.", "Supply, fees, tax and vesting are fixed in the launch transaction."],
                [<Eye />, "Your wallets are on show.", "Wallets you fund that commit to the sale are traced and flagged on the token page."],
                [<Undo2 />, "Small sales can fail.", "Below the minimum raise, everyone is refunded and the supply is burned."],
                [<Timer />, "Short windows favour the online.", "A longer window gives more people a fair chance to commit."]].map(([icon, h, b]) => (
                <li key={h as string} className="flex gap-3"><span className="mt-0.5 text-muted-2 [&>svg]:size-[18px]">{icon}</span><p><span className="text-fg">{h}</span> <span className="text-muted">{b}</span></p></li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>
    </div>
  );
}

const input = "h-11 w-full rounded-md border border-line-strong bg-surface px-3.5 text-[14.5px] outline-none transition-colors placeholder:text-muted-2 hover:border-fg/25 focus:border-brand/70 disabled:opacity-60";

function Panel({ icon, title, meta, children }: { icon: ReactNode; title: string; meta?: ReactNode; children: ReactNode }) {
  return (
    <Frame as="section" className="rise bg-bg/80 backdrop-blur-sm focus-within:z-20">
      <div className="flex h-12 items-center justify-between gap-3 border-b border-line px-5 sm:px-6">
        <span className="label inline-flex items-center gap-2.5 !text-muted [&>svg]:size-4">{icon}{title}</span>
        {meta && <span className="truncate font-mono text-[12px] text-muted-2">{meta}</span>}
      </div>
      {children}
    </Frame>
  );
}

function FieldHead({ label, right, tip, htmlFor }: { label: string; right?: string; tip?: string; htmlFor?: string }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <span className="inline-flex items-center gap-1.5">
        <label htmlFor={htmlFor} className="text-[14.5px] text-fg">{label}</label>
        {tip && <Tooltip content={tip}><span tabIndex={0} className="text-muted-2 hover:text-fg"><Info className="size-3.5" /></span></Tooltip>}
      </span>
      {right && <span className="font-mono text-[12px] text-muted-2 tabular">{right}</span>}
    </div>
  );
}

function Note({ children, tone = "brand" }: { children: ReactNode; tone?: "brand" | "warn" }) {
  return <p className={`border-l-2 py-1 pl-4 text-[14px] leading-relaxed text-muted ${tone === "warn" ? "border-warning/80" : "border-brand/70"}`}>{children}</p>;
}

function IconInput({ id, icon, value, onChange, placeholder }: { id: string; icon: ReactNode; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">{icon}</span>
      <input id={id} className={`${input} pl-10`} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}

function Hype({ v }: { v: string }) {
  return <span className="inline-flex items-center gap-1.5">{v}<HypeLogo size={14} /></span>;
}

function HypeInput({ id, value, onChange, placeholder = "0" }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative">
      <input id={id} inputMode="decimal" className={`${input} pr-24 tabular`} value={value} placeholder={placeholder} onChange={(e) => { const v = e.target.value.replace(",", "."); if (/^\d*\.?\d*$/.test(v)) onChange(v); }} />
      <span className="pointer-events-none absolute right-3.5 top-1/2 inline-flex -translate-y-1/2 items-center gap-1.5 text-[13.5px] text-muted"><HypeLogo size={15} />HYPE</span>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={on} className={`press h-10 rounded-full border px-4 text-[13.5px] transition-colors ${on ? "border-brand/60 bg-brand/10 text-fg" : "border-line-strong text-muted hover:text-fg"}`}>{children}</button>;
}

function Slider({ label, value, min, max, step, onChange, fmt, tip }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string; tip?: string }) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <FieldHead label={label} right={fmt(value)} tip={tip} />
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[var(--color-brand)]"
        style={{ background: `linear-gradient(90deg, var(--color-brand) ${p}%, var(--color-surface-2) ${p}%)` }} />
    </div>
  );
}

function SplitBar({ sale, lp, dev }: { sale: number; lp: number; dev: number }) {
  const segs = [["Sale", sale, "var(--color-brand)"], ["Liquidity", lp, "var(--color-positive)"], ["Dev", dev, "var(--color-warning)"]] as const;
  return (
    <div className="rounded-md border border-line bg-surface p-4">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">{segs.map(([n, v, c]) => <span key={n} className="transition-[flex-grow] duration-300" style={{ flexGrow: Math.max(v, 0), background: c }} />)}</div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">{segs.map(([n, v, c]) => <span key={n} className="inline-flex items-center gap-1.5"><i className="size-2 rounded-sm" style={{ background: c }} />{n} <span className="tabular text-fg">{pct(Math.max(v, 0) / 100, 0)}</span></span>)}</div>
    </div>
  );
}
