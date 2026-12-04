import { TokenImage } from "../components/TokenImage";
import { ChevronLeft, ChevronRight, FlaskConical, Flame, LayoutGrid, List, Rocket, Users } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AgeLabel, DevBadge, DevLinkedBadge, DevSoldBadge, HoldersBadge, LockBadge, PairChips, ParBadge, RampBadge, SaleBadge, TaxBadge, Top10Badge, TokenAvatar } from "../components/Badges";
import { Frame, Joint } from "../components/Frame";
import { HypeLogo } from "../components/icons";
import { Identicon } from "../components/Identicon";
import { Sparkline } from "../components/Sparkline";
import { Segmented, Tabs } from "../components/Tabs";
import { Tooltip } from "../components/Tooltip";
import { useData } from "../data/store";
import { stateAt, type Launch } from "../data/types";
import { hype, num, short, signedPct, usd } from "../lib/format";

type Sort = "mcap" | "volume" | "new" | "active" | "ending" | "live";
const TABS: { id: Sort; label: string }[] = [
  { id: "mcap", label: "Market cap" }, { id: "volume", label: "Volume" }, { id: "new", label: "New" },
  { id: "active", label: "Active" }, { id: "ending", label: "Sale ending" }, { id: "live", label: "Live" },
];

export function Launches() {
  const { launches, now, sample, loading, error } = useData();
  const [sort, setSort] = useState<Sort>("mcap");
  const [view, setView] = useState<"list" | "grid">(() => { try { return (localStorage.getItem("par.view") as "list" | "grid") || "list"; } catch { return "list"; } });
  const setViewSaved = (v: "list" | "grid") => { setView(v); try { localStorage.setItem("par.view", v); } catch {} };

  const rows = useMemo(() => {
    const st = (l: Launch) => stateAt(l, now);
    const sorted = [...launches];
    switch (sort) {
      case "mcap": return sorted.sort((a, b) => b.mcapUsd - a.mcapUsd || b.committed - a.committed);
      case "volume": return sorted.sort((a, b) => b.volume24h - a.volume24h);
      case "new": return sorted.sort((a, b) => b.createdAt - a.createdAt);
      case "active": return sorted.sort((a, b) => b.trades24h - a.trades24h);
      case "ending": return sorted.filter((l) => st(l) === "sale").sort((a, b) => a.saleEnd - b.saleEnd);
      case "live": return sorted.filter((l) => st(l) !== "sale" && l.state !== "failed").sort((a, b) => b.mcapUsd - a.mcapUsd);
    }
  }, [launches, sort, now]);
  const trending = useMemo(() => [...launches].sort((a, b) => (b.volume24h + b.committed * 60) - (a.volume24h + a.committed * 60)).slice(0, 10), [launches]);
  const weekCommitters = launches.reduce((s, l) => s + (now - l.createdAt < 7 * 86400_000 ? l.committers ?? 0 : 0), 0);

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-12">
      <header className="rise flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[40px] font-normal leading-none tracking-[-0.04em] sm:text-[56px]">Launches</h1>
          <p className="mt-4 max-w-[640px] text-[15px] leading-relaxed text-muted">
            Fair launches on Elysium. Every buyer pays one clearing price, the pool opens behind a fee ramp, and the dev's wallets stay in view. <Link to="/app/guide" className="text-fg underline-offset-4 hover:underline">How it works</Link>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[12px] text-muted-2">
            <span className="inline-flex items-center gap-1.5"><Rocket className="size-3.5" />{launches.length} launched</span>
            <span className="inline-flex items-center gap-1.5"><Users className="size-3.5" />{num(weekCommitters, 1)} committed this week</span>
          </div>
        </div>
        <Link to="/app/launch" className="btn-brand press hidden h-11 shrink-0 items-center gap-2 rounded-full px-5 text-[14px] font-medium sm:inline-flex"><Rocket className="size-4" />Launch a token</Link>
      </header>

      {sample && (
        <div className="rise mt-6 flex gap-3 border-l-2 border-warning/80 py-1 pl-4 text-[13.5px] leading-relaxed text-muted" style={{ "--i": 1 } as React.CSSProperties}>
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-warning" />
          <p><span className="text-fg">Sample mode.</span> No Par factory is live on this network yet, so real Elysium coins stand in. Their names, images, prices and charts are real, from GeckoTerminal; their sale states and fairness figures are illustrative, and they were not launched through Par.</p>
        </div>
      )}
      {error && <p className="mt-6 text-[14px] text-negative">Couldn't load launches: {error}</p>}

      <Trending items={trending} now={now} />

      <div className="rise mt-10 flex items-end justify-between gap-4 border-b border-line" style={{ "--i": 3 } as React.CSSProperties}>
        <Tabs tabs={TABS} value={sort} onChange={setSort} label="Sort launches" />
        <div className="mb-2 shrink-0">
          <Segmented label="Layout" value={view} onChange={setViewSaved} options={[
            { id: "list", title: "List view", label: <List className="size-4" /> },
            { id: "grid", title: "Grid view", label: <LayoutGrid className="size-4" /> },
          ]} />
        </div>
      </div>

      {loading ? <ListSkeleton /> : rows.length === 0 ? (
        <p className="fade py-16 text-center text-[15px] text-muted">{sort === "ending" ? "No sales are open right now." : "No launches yet."} <Link to="/app/launch" className="text-fg underline-offset-4 hover:underline">Launch one</Link></p>
      ) : view === "list" ? (
        <TokenTable key={sort} rows={rows} now={now} />
      ) : (
        <TokenGrid key={sort} rows={rows} now={now} />
      )}
    </div>
  );
}

function Trending({ items, now }: { items: Launch[]; now: number }) {
  const scroller = useRef<HTMLDivElement>(null);
  const page = (dir: number) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.8, behavior: "smooth" });
  if (!items.length) return null;
  return (
    <section className="rise mt-10" style={{ "--i": 2 } as React.CSSProperties} aria-label="Trending">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="inline-flex items-center gap-2 text-[22px] tracking-[-0.02em]"><Flame className="size-5 text-brand" />Trending</h2>
        <div className="flex gap-2">
          {[[-1, ChevronLeft, "Previous"], [1, ChevronRight, "Next"]].map(([d, Icon, label]) => (
            <Tooltip key={label as string} content={label as string}>
              <button onClick={() => page(d as number)} aria-label={label as string} className="press grid size-9 place-items-center rounded-full border border-line-strong text-muted hover:border-fg/40 hover:text-fg">
                {(() => { const I = Icon as typeof ChevronLeft; return <I className="size-4" />; })()}
              </button>
            </Tooltip>
          ))}
        </div>
      </div>
      <div ref={scroller} className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] sm:-mx-8 sm:scroll-px-8 sm:px-8">
        {items.map((l, i) => {
          const st = stateAt(l, now);
          return (
            <Link key={l.id} to={`/app/t/${l.id}`} className="lift group w-[168px] shrink-0 snap-start sm:w-[204px]">
              <div className="relative aspect-square">
                <Joint x="left" y="top" arms={["down", "right"]} /><Joint x="right" y="top" arms={["down", "left"]} />
                <Joint x="left" y="bottom" arms={["up", "right"]} /><Joint x="right" y="bottom" arms={["up", "left"]} />
                <TokenImage src={l.image} symbol={l.symbol} seed={l.token} alt={l.name} className="size-full border border-line text-[40px] transition-[filter] duration-300 group-hover:brightness-110" />
                <span className="absolute bottom-2 right-2"><PairChips l={l} now={now} chip={20} /></span>
              </div>
              <div className="mt-3 flex items-baseline gap-2 truncate text-[15px]"><span className="text-muted-2 tabular">{i + 1}</span><span className="truncate">{l.name}</span></div>
              {st === "sale" ? (
                <div className="mt-0.5 flex items-baseline gap-2"><span className="text-[22px] tabular tracking-[-0.02em]">{hype(l.committed)}</span><span className="text-[12px] text-brand">in sale</span></div>
              ) : (
                <><div className="mt-0.5 flex items-baseline gap-2"><span className="text-[22px] tabular tracking-[-0.02em]">{usd(l.mcapUsd)}</span><span className={`text-[12px] tabular ${l.change24h >= 0 ? "text-positive" : "text-negative"}`}>{signedPct(l.change24h)}</span></div>
                <div className="mt-1.5"><ParBadge l={l} now={now} /></div></>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Creator({ l, now }: { l: Launch; now: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
      <Tooltip content={<span><span className="block font-medium">Creator</span><span className="font-mono text-muted">{l.creator}</span></span>}>
        <span tabIndex={0} className="inline-flex items-center gap-1.5"><Identicon address={l.creator} size={13} /><span className="font-mono">{short(l.creator, 4)}</span></span>
      </Tooltip>
      <AgeLabel ms={l.createdAt} now={now} />
    </span>
  );
}

function RowBadges({ l, now }: { l: Launch; now: number }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <SaleBadge l={l} now={now} /><RampBadge l={l} now={now} /><DevSoldBadge l={l} /><ParBadge l={l} now={now} />
      <DevLinkedBadge l={l} /><Top10Badge l={l} /><TaxBadge l={l} />
      <span className="hidden sm:contents"><DevBadge l={l} /><HoldersBadge l={l} /><LockBadge l={l} /></span>
    </div>
  );
}

function TokenTable({ rows, now }: { rows: Launch[]; now: number }) {
  return (
    <div role="table" aria-label="Launches" className="mt-2">
      <div role="row" className="hidden grid-cols-[minmax(0,1fr)_110px_140px_120px] gap-4 border-b border-line px-3 py-3 text-[12.5px] text-muted-2 md:grid">
        <span role="columnheader" className="pl-[60px]">Token</span><span role="columnheader">Pair</span><span role="columnheader" className="text-right">Graph</span><span role="columnheader" className="text-right">Market cap</span>
      </div>
      {rows.map((l, i) => {
        const st = stateAt(l, now);
        return (
          <Link role="row" key={l.id} to={`/app/t/${l.id}`} style={{ "--i": Math.min(i, 12) } as React.CSSProperties}
            className="rise group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-line px-3 py-3.5 transition-colors hover:bg-surface md:grid-cols-[minmax(0,1fr)_110px_140px_120px]">
            <div role="cell" className="flex min-w-0 items-center gap-4">
              <TokenAvatar l={l} now={now} />
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-baseline gap-2 truncate"><span className="truncate text-[16px] tracking-[-0.01em]">{l.name}</span><span className="text-[13px] text-muted-2">{l.symbol}</span>{l.sample && <SampleTag />}</div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5"><Creator l={l} now={now} /><RowBadges l={l} now={now} /></div>
              </div>
            </div>
            <div role="cell" className="hidden items-center gap-2 text-[14px] md:flex"><HypeLogo size={18} />HYPE</div>
            <div role="cell" className="hidden justify-end md:flex">{st === "sale" ? <SaleBar l={l} /> : <Sparkline candles={l.candles} />}</div>
            <div role="cell" className="text-right">
              {st === "sale" ? (<><div className="text-[15px] tabular">{hype(l.committed)}</div><div className="text-[12px] text-brand">committed</div></>)
                : (<><div className="text-[15px] tabular">{usd(l.mcapUsd)}</div><div className={`text-[12px] tabular ${l.change24h >= 0 ? "text-positive" : "text-negative"}`}>{signedPct(l.change24h)}</div></>)}
            </div>
          </Link>
        );
      })}
    </div>
  );
}

export function SampleTag() {
  return (
    <Tooltip content="A real Elysium coin shown as an example. It wasn't launched through Par.">
      <span tabIndex={0} className="inline-flex h-[18px] items-center gap-1 rounded border border-warning/30 bg-warning/[0.07] px-1 text-[10.5px] text-warning"><FlaskConical className="size-3" />Sample</span>
    </Tooltip>
  );
}

function SaleBar({ l }: { l: Launch }) {
  const target = l.maxRaise || Math.max(l.minRaise * 10, l.committed * 1.4);
  const p = Math.min(1, l.committed / target);
  return (
    <Tooltip content={l.maxRaise ? `${num(l.committed)} of a ${num(l.maxRaise)} HYPE cap committed. Above the cap, everyone is filled pro rata and refunded the rest.` : `${num(l.committed)} HYPE committed, no cap. Minimum to open: ${num(l.minRaise)} HYPE.`}>
      <span tabIndex={0} className="block w-[120px]">
        <span className="block h-1.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${p * 100}%` }} /></span>
        <span className="mt-1 block text-right text-[11px] text-muted-2 tabular">{l.maxRaise ? `${Math.round(p * 100)}% of cap` : "uncapped"}</span>
      </span>
    </Tooltip>
  );
}

function TokenGrid({ rows, now }: { rows: Launch[]; now: number }) {
  return (
    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((l, i) => {
        const st = stateAt(l, now);
        return (
          <Link key={l.id} to={`/app/t/${l.id}`} style={{ "--i": Math.min(i, 12) } as React.CSSProperties} className="rise lift block">
            <Frame className="h-full bg-bg/60 p-4 transition-colors hover:bg-surface">
              <div className="flex items-start gap-3">
                <TokenAvatar l={l} size={52} now={now} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2 truncate"><span className="truncate text-[16px]">{l.name}</span><span className="text-[13px] text-muted-2">{l.symbol}</span></div>
                  <div className="mt-1"><Creator l={l} now={now} /></div>
                </div>
                <div className="text-right">
                  <div className="text-[15px] tabular">{st === "sale" ? hype(l.committed) : usd(l.mcapUsd)}</div>
                  <div className={`text-[12px] tabular ${st === "sale" ? "text-brand" : l.change24h >= 0 ? "text-positive" : "text-negative"}`}>{st === "sale" ? "committed" : signedPct(l.change24h)}</div>
                </div>
              </div>
              <div className="mt-4 flex h-[38px] items-end">{st === "sale" ? <div className="w-full [&>span]:w-full"><SaleBar l={l} /></div> : <Sparkline candles={l.candles} width={320} height={38} />}</div>
              <div className="mt-3"><RowBadges l={l} now={now} /></div>
            </Frame>
          </Link>
        );
      })}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="mt-2" aria-busy="true" aria-label="Loading launches">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-line px-3 py-4">
          <div className="skeleton size-11 rounded-[10px]" />
          <div className="flex-1 space-y-2"><div className="skeleton h-4 w-48 rounded" /><div className="skeleton h-3 w-72 rounded" /></div>
          <div className="skeleton h-4 w-16 rounded" />
        </div>
      ))}
    </div>
  );
}
