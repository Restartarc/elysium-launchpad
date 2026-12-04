import { ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ParMark } from "../../brand";
import { DevLinkedBadge, ParBadge, RampBadge, SaleBadge, TaxBadge, Top10Badge, TokenAvatar } from "../../components/Badges";
import { Joint } from "../../components/Frame";
import { HypeLogo } from "../../components/icons";
import { Sparkline } from "../../components/Sparkline";
import { Tabs } from "../../components/Tabs";
import { useData } from "../../data/store";
import { stateAt, type Launch } from "../../data/types";
import { hype, signedPct, usd } from "../../lib/format";

type Sort = "mcap" | "volume" | "new" | "ending";
const TABS: { id: Sort; label: string }[] = [{ id: "mcap", label: "Market cap" }, { id: "volume", label: "Volume" }, { id: "new", label: "New" }, { id: "ending", label: "Sale ending" }];

/** The launches board itself, working: tabs re-sort with motion, badges explain themselves, rows open the token. */
export function Prototype() {
  const { launches, now } = useData();
  const [sort, setSort] = useState<Sort>("mcap");
  const rows = useMemo(() => {
    const l = [...launches];
    if (sort === "mcap") l.sort((a, b) => b.mcapUsd - a.mcapUsd || b.committed - a.committed);
    if (sort === "volume") l.sort((a, b) => b.volume24h - a.volume24h);
    if (sort === "new") l.sort((a, b) => b.createdAt - a.createdAt);
    return (sort === "ending" ? l.filter((x) => stateAt(x, now) === "sale").sort((a, b) => a.saleEnd - b.saleEnd) : l).slice(0, 5);
  }, [launches, sort, now]);

  return (
    <div className="px-4 py-12 sm:px-8 sm:py-16">
      <div className="relative mx-auto max-w-[960px]">
        <div aria-hidden="true" className="pointer-events-none absolute -inset-x-10 -inset-y-8 rounded-[40px] bg-[radial-gradient(60%_60%_at_50%_40%,rgb(151_252_227/0.16),transparent_70%)]" />
        <div className="relative border border-line bg-bg/85 backdrop-blur-sm">
          <Joint x="left" y="top" arms={["up", "left"]} /><Joint x="right" y="top" arms={["up", "right"]} />
          <Joint x="left" y="bottom" arms={["down", "left"]} /><Joint x="right" y="bottom" arms={["down", "right"]} />
          <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
            <span className="inline-flex items-center gap-2"><ParMark size={18} /><span className="label !text-muted">Launches board</span></span>
            <span className="label"><span className="max-sm:hidden">Live prototype · </span>sample data</span>
          </div>
          <div className="flex items-end justify-between gap-4 border-b border-line px-4 pt-3 sm:px-5">
            <Tabs tabs={TABS} value={sort} onChange={setSort} label="Sort the prototype board" />
            <Link to="/app" className="press mb-3 hidden shrink-0 items-center gap-1.5 text-[13.5px] text-muted hover:text-fg sm:inline-flex">Full board <ArrowRight className="size-3.5" /></Link>
          </div>
          <div key={sort}>
            {rows.map((l, i) => <Row key={l.id} l={l} now={now} i={i} />)}
            {rows.length === 0 && <p className="fade px-5 py-10 text-center text-[14px] text-muted">No sales are open right now.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ l, now, i }: { l: Launch; now: number; i: number }) {
  const st = stateAt(l, now);
  return (
    <Link to={`/app/t/${l.id}`} style={{ "--i": i } as React.CSSProperties}
      className="rise group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-line px-4 py-3.5 transition-colors last:border-b-0 hover:bg-surface sm:grid-cols-[minmax(0,1fr)_90px_120px_110px] sm:px-5">
      <div className="flex min-w-0 items-center gap-3.5">
        <TokenAvatar l={l} size={40} now={now} />
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-baseline gap-2 truncate"><span className="truncate text-[15px]">{l.name}</span><span className="text-[12.5px] text-muted-2">{l.symbol}</span></div>
          <div className="flex flex-wrap gap-1"><SaleBadge l={l} now={now} /><RampBadge l={l} now={now} /><ParBadge l={l} now={now} /><DevLinkedBadge l={l} /><span className="hidden sm:contents"><Top10Badge l={l} /><TaxBadge l={l} /></span></div>
        </div>
      </div>
      <div className="hidden items-center gap-1.5 text-[13.5px] sm:flex"><HypeLogo size={16} />HYPE</div>
      <div className="hidden justify-end sm:flex">
        {st === "sale" ? <span className="block h-1.5 w-[110px] overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${Math.min(100, (l.committed / (l.maxRaise || l.committed * 1.4)) * 100)}%` }} /></span> : <Sparkline candles={l.candles} width={110} height={30} />}
      </div>
      <div className="text-right">
        {st === "sale" ? <><div className="text-[14.5px] tabular">{hype(l.committed)}</div><div className="text-[12px] text-brand-2">committed</div></>
          : <><div className="text-[14.5px] tabular">{usd(l.mcapUsd)}</div><div className={`text-[12px] tabular ${l.change24h >= 0 ? "text-positive" : "text-negative"}`}>{signedPct(l.change24h)}</div></>}
      </div>
    </Link>
  );
}
