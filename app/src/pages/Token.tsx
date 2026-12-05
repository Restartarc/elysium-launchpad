import { TokenImage } from "../components/TokenImage";
import { ArrowLeft, ArrowUpRight, Check, ChefHat, Copy, Crown, ExternalLink, Globe, Hourglass, Lock, Percent, ShieldCheck, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { formatEther, parseEther, type Address } from "viem";
import { AgeLabel, ParBadge, DevLinkedBadge, DevSoldBadge, LockBadge, RampBadge, SaleBadge, TaxBadge, Top10Badge, TokenAvatar } from "../components/Badges";
import { PriceChart } from "../components/Chart";
import { Frame } from "../components/Frame";
import { EqualPrice, HypeLogo, LinkedWallets, RampDown, TelegramLogo, XLogo } from "../components/icons";
import { Identicon } from "../components/Identicon";
import { Segmented } from "../components/Tabs";
import { Tooltip } from "../components/Tooltip";
import { erc20Abi, launchAbi } from "../chain/abi";
import { explorerAddress, explorerTx, HAS_EXPLORER } from "../chain/config";
import * as tx from "../chain/tx";
import { publicClient, useWallet } from "../chain/wallet";
import { useData, useLaunch } from "../data/store";
import { feeAt, stateAt, type Launch } from "../data/types";
import { countdown, feePct, hype, num, pct, short, signedPct, smallNum, usd } from "../lib/format";
import { SampleTag } from "./Launches";
import NotFound from "./NotFound";

export default function Token() {
  const { id } = useParams();
  const l = useLaunch(id);
  const { now, loading } = useData();
  if (!l) {
    if (!loading) return <NotFound />;
    return (
      <div className="mx-auto max-w-[1180px] px-4 pb-28 pt-10 sm:px-8">
        <BackLink />
        <div className="skeleton mt-8 h-16 w-80 rounded" />
      </div>
    );
  }
  const st = stateAt(l, now);
  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-10">
      <BackLink />
      <Header l={l} now={now} />
      {/* phones and tablets: view, then the action panel, then the detail; desktop: panel sticks beside both */}
      <div className="mt-8 grid gap-x-8 gap-y-10 lg:grid-cols-[minmax(0,1fr)_350px] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {st === "sale" ? <SaleView l={l} now={now} /> : <ChartView l={l} />}
        </div>
        <aside className="lg:sticky lg:top-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <ActionPanel l={l} now={now} />
        </aside>
        <div className="min-w-0 space-y-10 lg:col-start-1 lg:row-start-2">
          <Stats l={l} now={now} />
          <FairnessCard l={l} now={now} />
          <Details l={l} />
        </div>
      </div>
    </div>
  );
}

function BackLink() {
  return <Link to="/app" className="press -ml-1 inline-flex h-9 items-center gap-1.5 px-1 text-[14px] text-muted hover:text-fg"><ArrowLeft className="size-4" />Launches</Link>;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Tooltip content={done ? "Copied" : `Copy ${label}`}>
      <button aria-label={`Copy ${label}`} onClick={(e) => { e.preventDefault(); navigator.clipboard?.writeText(value); setDone(true); window.setTimeout(() => setDone(false), 1400); }}
        className="press grid size-8 place-items-center rounded-md text-muted-2 hover:bg-surface-2 hover:text-fg">
        {done ? <Check className="pop size-3.5 text-positive" /> : <Copy className="size-3.5" />}
      </button>
    </Tooltip>
  );
}

function IconLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <Tooltip content={label}>
      <a href={href} target="_blank" rel="noreferrer noopener" aria-label={label} className="press grid size-8 place-items-center rounded-md text-muted-2 hover:bg-surface-2 hover:text-fg">{children}</a>
    </Tooltip>
  );
}

function Header({ l, now }: { l: Launch; now: number }) {
  const st = stateAt(l, now);
  return (
    <header className="rise mt-6 flex flex-wrap items-start justify-between gap-6">
      <div className="flex min-w-0 items-start gap-4">
        <TokenAvatar l={l} size={72} now={now} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-[32px] font-normal leading-none tracking-[-0.035em] sm:text-[40px]">{l.name}</h1>
            <span className="text-[18px] text-muted-2">{l.symbol}</span>
            {l.sample && <SampleTag />}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted">
            <span className="inline-flex items-center gap-1.5">by
              <Tooltip content={<span><span className="block font-medium text-fg">Creator (public dev wallet)</span><span className="font-mono">{l.creator}</span></span>}>
                <a href={HAS_EXPLORER ? explorerAddress(l.creator) : undefined} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1.5 text-fg hover:underline"><Identicon address={l.creator} size={14} /><span className="font-mono">{short(l.creator)}</span></a>
              </Tooltip>
            </span>
            <AgeLabel ms={l.createdAt} now={now} />
            <span className="inline-flex items-center gap-1.5"><HypeLogo size={14} />HYPE pair</span>
            <span className="inline-flex items-center gap-0.5 font-mono">{short(l.token, 5)}<CopyButton value={l.token} label="token address" /></span>
            <span className="flex items-center gap-0.5">
              {HAS_EXPLORER && <IconLink href={explorerAddress(l.token)} label="View token on the explorer"><ExternalLink className="size-3.5" /></IconLink>}
              {l.socials?.x && <IconLink href={l.socials.x} label="X (Twitter)"><XLogo size={13} /></IconLink>}
              {l.socials?.telegram && <IconLink href={l.socials.telegram} label="Telegram"><TelegramLogo size={14} /></IconLink>}
              {l.socials?.website && <IconLink href={l.socials.website} label="Website"><Globe className="size-3.5" /></IconLink>}
            </span>
          </div>
          {l.description && <p className="mt-3 max-w-[620px] text-[14px] leading-relaxed text-muted">{l.description}</p>}
          <div className="mt-3 flex flex-wrap gap-1"><SaleBadge l={l} now={now} /><RampBadge l={l} now={now} /><ParBadge l={l} now={now} /><DevSoldBadge l={l} /><DevLinkedBadge l={l} /><Top10Badge l={l} /><TaxBadge l={l} /><LockBadge l={l} /></div>
        </div>
      </div>
      <div className="text-right">
        {st === "sale" ? (
          <><div className="text-[13px] text-muted">Committed</div><div className="text-[28px] tabular tracking-[-0.03em] sm:text-[34px]">{hype(l.committed)}</div><div className="text-[13px] text-brand">sale ends in {countdown((l.saleEnd - now) / 1000)}</div></>
        ) : (
          <><div className="text-[13px] text-muted">Market cap</div><div className="text-[28px] tabular tracking-[-0.03em] sm:text-[34px]">{usd(l.mcapUsd)}</div><div className="text-[13px] text-muted tabular">${smallNum(l.priceUsd)} price</div></>
        )}
      </div>
    </header>
  );
}

const RANGES = [{ id: "1d", label: "1D", s: 86400 }, { id: "3d", label: "3D", s: 3 * 86400 }, { id: "7d", label: "7D", s: 7 * 86400 }, { id: "all", label: "All", s: Infinity }] as const;

function ChartView({ l }: { l: Launch }) {
  const [mode, setMode] = useState<"candles" | "line">("candles");
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("all");
  const data = useMemo(() => {
    const last = l.candles[l.candles.length - 1]?.[0] ?? 0;
    const s = RANGES.find((r) => r.id === range)!.s;
    const d = l.candles.filter((c) => c[0] >= last - s);
    return d.length >= 2 ? d : l.candles;
  }, [l.candles, range]);
  const first = data[0]?.[1] ?? 0, lastP = data[data.length - 1]?.[4] ?? 0;
  const ch = first ? ((lastP - first) / first) * 100 : 0;
  return (
    <section className="rise" style={{ "--i": 1 } as React.CSSProperties} aria-label="Price">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[30px] tabular tracking-[-0.03em]">${smallNum(l.priceUsd)}</div>
          <div className={`text-[13px] tabular ${ch >= 0 ? "text-positive" : "text-negative"}`}>{signedPct(ch)} {RANGES.find((r) => r.id === range)!.label === "All" ? "since open" : RANGES.find((r) => r.id === range)!.label}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Chart type" value={mode} onChange={setMode} options={[
            { id: "line", title: "Line chart", label: <span className="text-[13px]">Line</span> },
            { id: "candles", title: "Candlesticks", label: <span className="text-[13px]">Candles</span> },
          ]} />
          <Segmented label="Range" value={range} onChange={setRange} options={RANGES.map((r) => ({ id: r.id, title: r.label, label: <span className="text-[13px]">{r.label}</span> }))} />
        </div>
      </div>
      <div className="mt-4">
        {data.length >= 2 ? <PriceChart candles={data} mode={mode} /> : <div className="grid h-[320px] place-items-center text-[14px] text-muted">The first trades will draw the chart.</div>}
      </div>
    </section>
  );
}

function SaleView({ l, now }: { l: Launch; now: number }) {
  const elapsed = Math.min(1, 1 - Math.max(0, (l.saleEnd - now) / 1000) / ((l.saleEnd - l.saleStart) / 1000));
  return (
    <section className="rise" aria-label="Sale">
      <Frame className="bg-bg/60">
        <SaleStats l={l} now={now} />
        <div className="border-t border-line p-5">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-brand shadow-[0_0_14px_var(--color-brand)] transition-[width] duration-1000" style={{ width: `${elapsed * 100}%` }} /></div>
          <ol className="mt-5 grid gap-4 text-[13.5px] leading-relaxed text-muted sm:grid-cols-3">
            <li><span className="text-fg">1. Commit HYPE</span> any time before the window closes. Order doesn't matter.</li>
            <li><span className="text-fg">2. One price.</span> At close, everyone pays {l.maxRaise ? "the capped raise, split pro rata; the rest is refunded" : "total raised ÷ tokens for sale"}.</li>
            <li><span className="text-fg">3. Claim</span> when the {l.rampDuration / 60}-minute fee ramp ends. The pool opens at the clearing price.</li>
          </ol>
        </div>
      </Frame>
    </section>
  );
}

/** The sale's three numbers: time left, committed, and the clearing price if it closed now. */
export function SaleStats({ l, now, stacked = false }: { l: Launch; now: number; stacked?: boolean }) {
  const left = Math.max(0, (l.saleEnd - now) / 1000);
  const elapsed = Math.min(1, 1 - left / ((l.saleEnd - l.saleStart) / 1000));
  const saleSupply = (l.totalSupply * l.fairness.saleShareBps) / 10000;
  const accepted = l.maxRaise ? Math.min(l.committed, l.maxRaise) : l.committed;
  const cells = [
    { k: "Ends in", v: countdown(left), sub: `${Math.round(elapsed * 100)}% of the window gone`, accent: true },
    { k: "Committed", v: hype(l.committed), sub: `${l.committers ?? "—"} wallets` },
    { k: "Clearing price now", v: `${smallNum(accepted / saleSupply)} HYPE`, sub: "per token, same for everyone" },
  ];
  return (
    <div className={stacked ? "grid" : "grid sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3"}>
      {cells.map((c, i) => (
        <div key={c.k} className={`p-5 ${i ? (stacked ? "border-t border-line" : "border-t border-line sm:border-l sm:border-t-0 lg:border-l-0 lg:border-t xl:border-l xl:border-t-0") : ""}`}>
          <div className="label">{c.k}</div>
          <div className={`mt-2 whitespace-nowrap text-[24px] tabular tracking-[-0.03em] ${c.accent ? "text-brand" : ""}`}>{c.v}</div>
          <div className="mt-1 text-[12.5px] text-muted-2">{c.sub}</div>
        </div>
      ))}
    </div>
  );
}

function Stat({ k, v, tip }: { k: string; v: ReactNode; tip?: string }) {
  const body = <div><div className="text-[13px] text-muted">{k}</div><div className="mt-1 text-[20px] tabular tracking-[-0.02em]">{v}</div></div>;
  return tip ? <Tooltip content={tip}><div tabIndex={0} className="cursor-default">{body}</div></Tooltip> : body;
}

function Stats({ l, now }: { l: Launch; now: number }) {
  const st = stateAt(l, now);
  return (
    <section className="rise grid grid-cols-2 gap-x-6 gap-y-6 border-y border-line py-6 sm:grid-cols-4" aria-label="Stats" style={{ "--i": 2 } as React.CSSProperties}>
      <Stat k="Market cap" v={st === "sale" ? "—" : usd(l.mcapUsd)} />
      <Stat k="Holders" v={l.holders?.toLocaleString() ?? "—"} />
      <Stat k="Trades, 24h" v={st === "sale" ? "—" : l.trades24h.toLocaleString()} />
      <Stat k="Supply" v={num(l.totalSupply, 0)} />
      <Stat k="Raised" v={hype(l.accepted || l.committed)} tip="HYPE accepted in the sale. Part of it is paired into the locked pool." />
      <Stat k="1h volume" v={st === "sale" ? "—" : usd(l.volume1h)} />
      <Stat k="24h volume" v={st === "sale" ? "—" : usd(l.volume24h)} />
      <Stat k="Swap fee now" v={feePct(st === "sale" ? l.startFee : feeAt(l, now))} tip={`Falls from ${feePct(l.startFee)} to ${feePct(l.floorFee)} over the ${l.rampDuration / 60}-minute ramp after open.`} />
    </section>
  );
}

// ---------------------------------------------------------------- fairness card

function FairnessCard({ l, now }: { l: Launch; now: number }) {
  const f = l.fairness;
  const flags = useMemo(() => fairnessFlags(l), [l]);
  const devVestStart = l.openTime ? l.openTime + l.rampDuration * 1000 + l.devCliff * 1000 : 0;
  const vested = !devVestStart || now < devVestStart ? 0 : Math.min(1, (now - devVestStart) / (l.devVesting * 1000));
  const bad = flags.filter((x) => x[0] === "bad").length, warn = flags.filter((x) => x[0] === "warn").length;
  return (
    <section className="rise" aria-labelledby="fair-title" style={{ "--i": 3 } as React.CSSProperties}>
      <div className="mb-4 flex items-baseline justify-between">
        <h2 id="fair-title" className="text-[22px] tracking-[-0.02em]">Fairness</h2>
        <span className="text-[13px] text-muted">{bad + warn === 0 ? "No flags" : [bad && `${bad} red`, warn && `${warn} amber`].filter(Boolean).join(" · ")}</span>
      </div>
      <ul className="mb-4 space-y-2">
        {flags.map(([tone, text, Icon], i) => (
          <li key={i} style={{ "--i": i } as React.CSSProperties} className={`rise flex items-start gap-3 rounded-lg px-3.5 py-2.5 text-[14px] ${tone === "bad" ? "bg-negative/[0.08] text-fg" : tone === "warn" ? "bg-warning/[0.07] text-fg" : "bg-positive/[0.06] text-fg"}`}>
            <Icon className={`mt-0.5 size-4 shrink-0 ${tone === "bad" ? "text-negative" : tone === "warn" ? "text-warning" : "text-positive"}`} />{text}
          </li>
        ))}
      </ul>
      <Frame className="grid bg-bg/60 sm:grid-cols-2">
        <Tile icon={<LinkedWallets />} title="Dev-linked wallets" src="indexer" tip="Wallets funded by the dev within 2 hops, or that received this token from such a wallet.">
          {l.state === "sale" && f.devLinkedCommitPct !== undefined ? (<>
            <div className="text-[24px] tabular">{pct(f.devLinkedCommitPct)} <span className="text-[14px] text-muted">of the sale</span></div>
            <p className="mt-1 text-[13px] text-muted">{f.devLinkedCommitters} committing wallet{f.devLinkedCommitters === 1 ? " is" : "s are"} the dev or funded by the dev.</p>
          </>) : (<>
            <div className="text-[24px] tabular">{f.devLinkedPct === undefined ? "—" : pct(f.devLinkedPct)} <span className="text-[14px] text-muted">of supply</span></div>
            <p className="mt-1 text-[13px] text-muted">{f.devLinkedPct === undefined ? "Indexer not connected on this network." : `${f.devLinkedWallets} wallet${f.devLinkedWallets === 1 ? "" : "s"} tied to the dev by funding or token moves.`}</p>
          </>)}
        </Tile>
        <Tile icon={<Crown />} title="Top 10 holders" src="indexer" tip="Clustered: wallets with a shared funder count as one holder." border>
          <div className="text-[24px] tabular">{f.top10ClusterPct === undefined ? "—" : pct(f.top10ClusterPct)} <span className="text-[14px] text-muted">clustered</span></div>
          <p className="mt-1 text-[13px] text-muted">{f.top10Pct === undefined ? "Indexer not connected on this network." : `${pct(f.top10Pct)} by raw wallet.`}</p>
        </Tile>
        <Tile icon={<ChefHat />} title="Dev allocation" src="on-chain" tip="Locked in the launch contract and paid out linearly to the creator's public wallet." top>
          <div className="text-[24px] tabular">{pct(f.devShareBps / 100, 0)} <span className="text-[14px] text-muted">of supply</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-warning/80 transition-[width] duration-700" style={{ width: `${vested * 100}%` }} /></div>
          <p className="mt-1.5 text-[13px] text-muted">{vested ? `${Math.round(vested * 100)}% vested, linear over ${Math.round(l.devVesting / 86400)} days` : `Nothing vests until ${Math.round(l.devCliff / 3600)}h after the ramp, then linear over ${Math.round(l.devVesting / 86400)} days`}</p>
        </Tile>
        <Tile icon={<Percent />} title="Swap tax" src="on-chain" tip="Paid from LP fees on the locked position, never from transfers. The split is fixed at launch." top border>
          <div className="text-[24px] tabular">{feePct(l.floorFee)} <span className="text-[14px] text-muted">per swap</span></div>
          <table className="mt-2 w-full text-[13px]"><tbody>
            {l.tax.map((r, i) => {
              const burn = r.to.toLowerCase() === "0x000000000000000000000000000000000000dead";
              return (
                <tr key={i} className="border-t border-line first:border-0">
                  <td className="py-1.5"><span className={`inline-flex h-[20px] items-center rounded px-1.5 text-[11.5px] ${r.isTeam ? "bg-warning/10 text-warning" : burn ? "bg-positive/10 text-positive" : "bg-surface-2 text-muted"}`}>{r.isTeam ? "Team" : burn ? "Burn" : r.label ?? "Other"}</span></td>
                  <td className="font-mono text-muted-2">{burn ? "" : short(r.to)}</td>
                  <td className="text-right tabular">{pct(r.bps / 100, 0)}</td>
                </tr>
              );
            })}
          </tbody></table>
        </Tile>
        <Tile icon={<Lock />} title="Liquidity" src="on-chain" tip="Full-range Uniswap v4 position owned by the launch contract, which has no function to remove it." top>
          <div className="text-[24px]">{l.state === "failed" ? "None" : stateAt(l, now) === "sale" ? "Opens at close" : "Locked forever"}</div>
          <p className="mt-1 text-[13px] text-muted">{pct(f.raiseToPoolBps / 100, 0)} of the raise is paired at the clearing price; the rest goes to the creator's treasury.</p>
        </Tile>
        <Tile icon={<RampDown />} title="Fee ramp at open" src="on-chain" tip="The hook sets the swap fee: high at open, falling to the tax rate, so buying the first block isn't worth it." top border>
          <RampGraph l={l} now={now} />
        </Tile>
      </Frame>
    </section>
  );
}

type FlagRow = ["good" | "warn" | "bad", string, typeof Check];
function fairnessFlags(l: Launch): FlagRow[] {
  const f = l.fairness, out: FlagRow[] = [];
  if (l.state === "failed") out.push(["bad", "The sale missed its minimum. Committers can claim full refunds.", TriangleAlert]);
  const sells = (f.flags ?? []).filter((x) => x.kind === "sell"), moves = (f.flags ?? []).filter((x) => x.kind === "transfer");
  if (sells.length) out.push(["bad", `${sells.some((x) => x.who === "dev") ? "The dev" : "Dev-linked wallets"} sold ${num(sells.reduce((s, x) => s + x.amount, 0))} tokens in ${sells.length} sale${sells.length > 1 ? "s" : ""}.`, TriangleAlert]);
  if (moves.length) out.push(["warn", `Dev-linked tokens moved to ${moves.length} other wallet${moves.length > 1 ? "s" : ""}, often a step before selling.`, TriangleAlert]);
  if (l.state === "sale" && f.devLinkedCommitPct !== undefined) {
    if (f.devLinkedCommitPct >= 5) out.push(["bad", `${f.devLinkedCommitters} dev-linked wallets put in ${pct(f.devLinkedCommitPct)} of the sale.`, LinkedWallets as never]);
    else if (f.devLinkedCommitPct > 0) out.push(["warn", `Dev-linked wallets put in ${pct(f.devLinkedCommitPct)} of the sale.`, LinkedWallets as never]);
    else out.push(["good", "No committer shares funding with the dev.", ShieldCheck]);
  } else if (f.devLinkedPct !== undefined) {
    if (f.devLinkedPct >= 5) out.push(["bad", `${f.devLinkedWallets} dev-linked wallets hold ${pct(f.devLinkedPct)} of supply.`, LinkedWallets as never]);
    else if (f.devLinkedPct > 0) out.push(["warn", `Dev-linked wallets hold ${pct(f.devLinkedPct)} of supply.`, LinkedWallets as never]);
    else out.push(["good", "No early buyers share funding with the dev.", ShieldCheck]);
  }
  if ((f.top10ClusterPct ?? 0) >= 50) out.push(["bad", `The top 10 holder clusters own ${pct(f.top10ClusterPct!, 0)} of supply.`, Crown]);
  out.push(f.devShareBps > 1000 ? ["warn", `The dev holds ${pct(f.devShareBps / 100, 0)} of supply (over 10%), vesting publicly.`, ChefHat] : ["good", `Dev allocation is ${pct(f.devShareBps / 100, 0)}, vesting publicly.`, ChefHat]);
  out.push(f.teamTaxBps ? ["warn", `The team gets ${pct(f.teamTaxBps / 100, 0)} of the ${feePct(l.floorFee)} swap tax.`, Percent] : ["good", "No swap tax goes to the team.", Percent]);
  if (f.raiseToPoolBps < 7000) out.push(["warn", `Only ${pct(f.raiseToPoolBps / 100, 0)} of the raise went into liquidity.`, Lock]);
  out.push(["good", "Every buyer in the sale paid the same price.", EqualPrice as never]);
  const order = { bad: 0, warn: 1, good: 2 };
  return out.sort((a, b) => order[a[0]] - order[b[0]]);
}

export function Tile({ icon, title, src, tip, children, border, top }: { icon: ReactNode; title: string; src: "on-chain" | "indexer"; tip: string; children: ReactNode; border?: boolean; top?: boolean }) {
  return (
    <div className={`relative p-5 ${border ? "sm:border-l sm:border-line" : ""} ${top ? "border-t border-line" : ""} ${border && !top ? "max-sm:border-t" : ""}`}>
      <div className="mb-3 flex items-center justify-between">
        <Tooltip content={tip}><span tabIndex={0} className="label inline-flex cursor-default items-center gap-1.5 [&>svg]:size-3.5">{icon}{title}</span></Tooltip>
        <Tooltip content={src === "on-chain" ? "Read straight from the contracts." : "From the Par indexer, which follows funding and token transfers."}>
          <span tabIndex={0} className="font-mono text-[11px] text-muted-2">{src}</span>
        </Tooltip>
      </div>
      {children}
    </div>
  );
}

export function RampGraph({ l, now }: { l: Launch; now: number }) {
  const span = l.rampDuration * 1.25;
  const pts = Array.from({ length: 41 }, (_, i) => {
    const s = (span * i) / 40;
    const f = s >= l.rampDuration ? l.floorFee : l.startFee - ((l.startFee - l.floorFee) * s) / l.rampDuration;
    return `${(i / 40) * 300},${6 + (1 - f / l.startFee) * 52}`;
  });
  const el = l.openTime ? Math.min(Math.max((now - l.openTime) / 1000, 0), span) : 0;
  const fee = feeAt(l, now);
  return (
    <div>
      <div className="text-[24px] tabular">{feePct(fee)} <span className="text-[14px] text-muted">now</span></div>
      <svg viewBox="0 0 300 64" preserveAspectRatio="none" className="mt-2 h-14 w-full" aria-hidden="true">
        <polyline points={pts.join(" ")} fill="none" stroke="var(--color-brand)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <circle cx={(el / span) * 300} cy={6 + (1 - fee / l.startFee) * 52} r="4" fill="var(--color-brand)" className="transition-all duration-1000" />
      </svg>
      <p className="mt-1 text-[13px] text-muted">{feePct(l.startFee)} at open, falling to {feePct(l.floorFee)} over {l.rampDuration / 60} min.</p>
    </div>
  );
}

function Details({ l }: { l: Launch }) {
  const rows: [string, ReactNode][] = [
    ["Launch contract", l.sample ? "—" : <span className="inline-flex items-center gap-1 font-mono">{HAS_EXPLORER ? <a className="hover:underline" href={explorerAddress(l.id)} target="_blank" rel="noreferrer">{short(l.id, 6)}</a> : short(l.id, 6)}<CopyButton value={l.id} label="launch address" /></span>],
    ["Token", <span className="inline-flex items-center gap-1 font-mono">{HAS_EXPLORER && !l.sample ? <a className="hover:underline" href={explorerAddress(l.token)} target="_blank" rel="noreferrer">{short(l.token, 6)}</a> : short(l.token, 6)}<CopyButton value={l.token} label="token address" /></span>],
    ["Sale window", `${new Date(l.saleStart).toLocaleString()} → ${new Date(l.saleEnd).toLocaleTimeString()}`],
    ["Minimum raise", hype(l.minRaise)],
    ["Cap", l.maxRaise ? `${hype(l.maxRaise)} (pro rata above it)` : "Uncapped"],
    ["Supply split", `${pct(l.fairness.saleShareBps / 100, 0)} sale · ${pct(l.fairness.lpShareBps / 100, 0)} liquidity · ${pct(l.fairness.devShareBps / 100, 0)} dev`],
    ["Rules", <Link to="/app/verify" className="inline-flex items-center gap-1 hover:underline">Same contracts for every launch<ArrowUpRight className="size-3.5" /></Link>],
  ];
  return (
    <section className="rise" aria-label="Details" style={{ "--i": 4 } as React.CSSProperties}>
      <h2 className="mb-3 text-[22px] tracking-[-0.02em]">Details</h2>
      <dl className="divide-y divide-line border-y border-line text-[14px]">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}
      </dl>
      {l.sample && l.sampleSource && <p className="mt-3 text-[12px] text-muted-2">Image and market data: GeckoTerminal (Elysium).</p>}
    </section>
  );
}

// ---------------------------------------------------------------- action panel

function useUserPosition(l: Launch, refreshKey: number) {
  const { address } = useWallet();
  const [pos, setPos] = useState<{ committed: number; claimed: boolean; tokens: bigint; hype: bigint } | null>(null);
  useEffect(() => {
    if (!address || l.sample) { setPos(null); return; }
    let live = true;
    Promise.all([
      publicClient.readContract({ address: l.id as Address, abi: launchAbi, functionName: "committed", args: [address] }),
      publicClient.readContract({ address: l.id as Address, abi: launchAbi, functionName: "claimed", args: [address] }),
      publicClient.readContract({ address: l.token as Address, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
      publicClient.getBalance({ address }),
    ]).then(([c, cl, t, h]) => live && setPos({ committed: Number(formatEther(c)), claimed: cl, tokens: t, hype: h })).catch(() => {});
    return () => { live = false; };
  }, [address, l.id, l.token, l.sample, refreshKey, l.committed, l.state]);
  return pos;
}

function ActionPanel({ l, now }: { l: Launch; now: number }) {
  const st = stateAt(l, now);
  const { address, openPicker, client, ensureChain } = useWallet();
  const { refresh } = useData();
  const [key, setKey] = useState(0);
  const pos = useUserPosition(l, key);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; hash?: string } | null>(null);

  const run = async (fn: () => Promise<{ hash: string }>, okText: string) => {
    if (!client) return openPicker();
    setBusy(true); setMsg(null);
    try { await ensureChain(); const r = await fn(); setMsg({ ok: true, text: okText, hash: r.hash }); setKey((k) => k + 1); await refresh(); }
    catch (e) { setMsg({ ok: false, text: tx.errorMessage(e) }); }
    finally { setBusy(false); }
  };

  const saleOver = now >= l.saleEnd && l.state === "sale";
  const claimable = !l.sample && pos && pos.committed > 0 && !pos.claimed && (l.state === "failed" || (l.state !== "sale" && st === "live"));
  const panelTitle = st === "sale" ? "Commit to the sale" : saleOver ? "Sale closed" : st === "ramp" ? "Trading opened" : l.state === "failed" ? "Sale failed" : "Trade";

  return (
    <Frame className="bg-bg/90 backdrop-blur">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <span className="label">{panelTitle}</span>
        {st === "ramp" && <span className="inline-flex items-center gap-1.5 text-[12px] text-brand"><span className="live-dot size-1.5 rounded-full bg-brand" />fee {feePct(feeAt(l, now))}</span>}
        {st === "sale" && <span className="inline-flex items-center gap-1.5 text-[12px] text-brand"><Hourglass className="size-3.5" />{countdown((l.saleEnd - now) / 1000)}</span>}
      </div>
      <div className="p-5">
        {l.sample && <p className="mb-4 rounded-lg bg-warning/[0.07] px-3 py-2.5 text-[13px] leading-relaxed text-muted"><span className="text-warning">Sample coin.</span> It wasn't launched through Par, so there's nothing to sign here. Everything else on the panel works as it will for real launches.</p>}
        {saleOver ? (
          <div className="space-y-4">
            <p className="text-[14px] leading-relaxed text-muted">The window closed with {hype(l.committed)} committed. Anyone can finalize: it sets the clearing price{l.committed >= l.minRaise ? ", opens the pool and starts the fee ramp" : "; the minimum wasn't met, so everyone will be refunded"}.</p>
            <ActionButton busy={busy} disabled={l.sample} onClick={() => run(() => tx.finalize(client!, l.id as Address), "Finalized. The pool is open.")}>Finalize the sale</ActionButton>
          </div>
        ) : st === "sale" ? (
          <CommitForm key={key} l={l} pos={pos} busy={busy} onCommit={(v) => run(() => tx.commit(client!, l.id as Address, v), `Committed ${v} HYPE.`)} />
        ) : l.state === "failed" ? (
          <p className="text-[14px] text-muted">The sale missed its {hype(l.minRaise)} minimum. If you committed, claim your full refund below.</p>
        ) : (
          <TradeForm key={key} l={l} now={now} pos={pos} busy={busy}
            onBuy={(v) => run(() => tx.buy(client!, poolKeyOf(l), v), `Bought with ${v} HYPE.`)}
            onSell={(v) => run(() => tx.sell(client!, poolKeyOf(l), parseEther(v)), `Sold ${v} ${l.symbol}.`)} />
        )}

        {pos && pos.committed > 0 && (
          <div className="mt-5 border-t border-line pt-4 text-[13.5px]">
            <div className="flex justify-between"><span className="text-muted">Your commitment</span><span className="tabular">{hype(pos.committed)}</span></div>
            {pos.claimed ? <div className="mt-2 flex items-center gap-1.5 text-positive"><Check className="size-4" />Claimed</div>
              : claimable ? <div className="mt-3"><ActionButton busy={busy} onClick={() => run(() => tx.claim(client!, l.id as Address), l.state === "failed" ? "Refund claimed." : "Tokens and any refund claimed.")}>{l.state === "failed" ? "Claim refund" : "Claim tokens"}</ActionButton></div>
              : st === "ramp" ? <p className="mt-2 text-muted">Claims open when the fee ramp ends, in {countdown((l.openTime! + l.rampDuration * 1000 - now) / 1000)}.</p> : null}
          </div>
        )}

        {msg && (
          <p role="status" className={`pop mt-4 rounded-lg px-3 py-2.5 text-[13px] ${msg.ok ? "bg-positive/[0.08] text-positive" : "bg-negative/[0.08] text-negative"}`}>
            {msg.text} {msg.hash && HAS_EXPLORER && <a className="underline" href={explorerTx(msg.hash)} target="_blank" rel="noreferrer">View transaction</a>}
          </p>
        )}
        {!address && !l.sample && <p className="mt-4 text-center text-[12.5px] text-muted-2">Connect a wallet to take part.</p>}
      </div>
    </Frame>
  );
}

function poolKeyOf(l: Launch): tx.PoolKey {
  if (!l.poolKey) throw new Error("This launch's pool isn't open yet.");
  return l.poolKey;
}

function ActionButton({ children, busy, disabled, onClick }: { children: ReactNode; busy?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={busy || disabled}
      className="btn-brand press relative flex h-12 w-full items-center justify-center rounded-full text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-45">
      {busy ? <span className="inline-flex items-center gap-2"><span className="size-4 animate-spin rounded-full border-2 border-brand-ink/30 border-t-brand-ink" />Confirm in your wallet…</span> : children}
    </button>
  );
}

function AmountInput({ value, onChange, unit, unitIcon, chips, label }: { value: string; onChange: (v: string) => void; unit: string; unitIcon?: ReactNode; chips: { label: string; value: string }[]; label: string }) {
  return (
    <div className="rounded-2xl bg-surface-2/70 p-4 ring-1 ring-line transition-shadow focus-within:ring-brand/60">
      <label className="text-[13px] text-muted" htmlFor={label}>{label}</label>
      <div className="mt-1 flex items-center gap-2">
        <input id={label} inputMode="decimal" autoComplete="off" placeholder="0" value={value}
          onChange={(e) => { const v = e.target.value.replace(",", "."); if (/^\d*\.?\d*$/.test(v)) onChange(v); }}
          className="w-full min-w-0 bg-transparent text-[30px] tabular tracking-[-0.02em] outline-none placeholder:text-muted-2" />
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[17px]">{unitIcon}{unit}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {chips.map((c) => <button key={c.label} type="button" onClick={() => onChange(c.value)} className="press h-8 min-w-12 rounded-full border border-line-strong px-3.5 text-[13px] tabular text-muted transition-colors hover:border-fg/30 hover:text-fg">{c.label}</button>)}
      </div>
    </div>
  );
}

export function CommitForm({ l, pos, busy, onCommit }: { l: Launch; pos: ReturnType<typeof useUserPosition> | null; busy: boolean; onCommit: (v: string) => void }) {
  const [v, setV] = useState("");
  const amt = Number(v) || 0;
  const saleSupply = (l.totalSupply * l.fairness.saleShareBps) / 10000;
  const total = l.committed + amt;
  const accepted = l.maxRaise ? Math.min(total, l.maxRaise) : total;
  const est = total ? ((pos?.committed ?? 0) + amt) / total * saleSupply : 0;
  const bal = pos ? Number(formatEther(pos.hype)) : 0;
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (amt > 0) onCommit(v); }}>
      <AmountInput label="You commit" value={v} onChange={setV} unit="HYPE" unitIcon={<HypeLogo size={18} />}
        chips={[{ label: "1", value: "1" }, { label: "5", value: "5" }, { label: "25", value: "25" }, ...(bal ? [{ label: "Max", value: String(Math.max(0, Math.floor((bal - 0.01) * 1000) / 1000)) }] : [])]} />
      <dl className="space-y-2 px-1 text-[13.5px]">
        <div className="flex justify-between gap-4"><dt className="text-muted">Clearing price if it closed now</dt><dd className="whitespace-nowrap text-right tabular">{total ? smallNum(accepted / saleSupply) : "—"} HYPE</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-muted">Your tokens if it closed now</dt><dd className="whitespace-nowrap text-right tabular">{est ? num(est) : "—"}</dd></div>
        {l.maxRaise > 0 && total > l.maxRaise && <div className="flex justify-between gap-4"><dt className="text-muted">Refunded to you at close</dt><dd className="whitespace-nowrap text-right tabular">{hype(((pos?.committed ?? 0) + amt) * (1 - l.maxRaise / total))}</dd></div>}
      </dl>
      <ActionButton busy={busy} disabled={l.sample || amt <= 0} onClick={() => amt > 0 && onCommit(v)}>{amt > 0 ? `Commit ${v} HYPE` : "Enter an amount"}</ActionButton>
      <p className="text-[12px] leading-relaxed text-muted-2">Committing early or late gets the same price. Tokens are claimable when the fee ramp ends.</p>
    </form>
  );
}

function TradeForm({ l, now, pos, busy, onBuy, onSell }: { l: Launch; now: number; pos: ReturnType<typeof useUserPosition>; busy: boolean; onBuy: (v: string) => void; onSell: (v: string) => void }) {
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [v, setV] = useState("");
  const amt = Number(v) || 0;
  const fee = feeAt(l, now) / 1_000_000;
  const out = side === "buy" ? (l.priceHype ? (amt * (1 - fee)) / l.priceHype : 0) : amt * l.priceHype * (1 - fee);
  const tokenBal = pos ? Number(formatEther(pos.tokens)) : 0;
  const hypeBal = pos ? Number(formatEther(pos.hype)) : 0;
  const st = stateAt(l, now);
  return (
    <div className="space-y-4">
      <Segmented label="Side" value={side} onChange={(s) => { setSide(s); setV(""); }} options={[
        { id: "buy", title: "Buy", label: <span className="px-6 text-[14px]">Buy</span> },
        { id: "sell", title: "Sell", label: <span className="px-6 text-[14px]">Sell</span> },
      ]} />
      <AmountInput key={side} label="Pay" value={v} onChange={setV}
        unit={side === "buy" ? "HYPE" : l.symbol} unitIcon={side === "buy" ? <HypeLogo size={18} /> : <TokenImage src={l.image} symbol={l.symbol} seed={l.token} className="size-[18px] rounded text-[5px]" />}
        chips={side === "buy"
          ? [{ label: "1", value: "1" }, { label: "5", value: "5" }, { label: "25", value: "25" }, ...(hypeBal ? [{ label: "Max", value: String(Math.max(0, Math.floor((hypeBal - 0.01) * 1000) / 1000)) }] : [])]
          : [25, 50, 75, 100].map((p) => ({ label: p === 100 ? "Max" : `${p}%`, value: tokenBal ? String(Math.floor(tokenBal * p) / 100) : "0" }))} />
      <dl className="space-y-2 px-1 text-[13.5px]">
        <div className="flex justify-between gap-4"><dt className="text-muted">You receive (est.)</dt><dd className="whitespace-nowrap text-right tabular">{out ? `${num(out)} ${side === "buy" ? l.symbol : "HYPE"}` : "—"}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-muted">Swap fee</dt><dd className={`tabular ${st === "ramp" ? "text-brand" : ""}`}>{feePct(feeAt(l, now))}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-muted">Price</dt><dd className="whitespace-nowrap text-right tabular">{smallNum(l.priceHype)} HYPE</dd></div>
      </dl>
      {st === "ramp" && <p className="rounded-lg bg-brand/[0.07] px-3 py-2.5 text-[13px] leading-relaxed text-muted"><span className="text-brand">Fee ramp active.</span> Buying now pays {feePct(feeAt(l, now))}; it falls to {feePct(l.floorFee)} in {countdown((l.openTime! + l.rampDuration * 1000 - now) / 1000)}.</p>}
      <ActionButton busy={busy} disabled={l.sample || amt <= 0} onClick={() => (side === "buy" ? onBuy(v) : onSell(v))}>{amt > 0 ? `${side === "buy" ? "Buy" : "Sell"} ${l.symbol}` : "Enter an amount"}</ActionButton>
    </div>
  );
}
