import { ArrowRight, ArrowUpRight, Hourglass, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Frame } from "../../components/Frame";
import { RampDown } from "../../components/icons";
import { useData } from "../../data/store";
import { stateAt, type Launch } from "../../data/types";
import { countdown } from "../../lib/format";
import { CommitForm, RampGraph, SaleStats, Tile } from "../Token";

type Step = { title: string; body: string; link: { to: string; label: string; out?: boolean }; visual: ReactNode };

/** Three columns, each a short claim over a working piece of the product. */
export function HowSteps() {
  const steps: Step[] = [
    {
      title: "Commit during the window",
      body: "Send HYPE while the sale is open, for five minutes or a day. Arriving first gets you nothing, so bots have no race to win.",
      link: { to: "/app", label: "See open sales" },
      visual: <CommitVisual />,
    },
    {
      title: "Everyone clears at one price",
      body: "When the window closes, the price is the raise divided by the tokens for sale. Over the cap, everyone is refunded pro rata.",
      link: { to: "/app/guide", label: "How the price is set", out: true },
      visual: <ClearVisual />,
    },
    {
      title: "The pool opens behind a falling fee",
      body: "A locked Uniswap v4 pool opens at that price. The swap fee starts at 30% and falls to the tax, so sniping the first block loses money.",
      link: { to: "/app/launch", label: "Launch a coin" },
      visual: <OpenVisual />,
    },
  ];
  return (
    <div>
      <div className="px-5 pb-10 pt-16 sm:px-10 md:pt-20">
        <span className="inline-flex h-6 items-center rounded-full border border-line-strong px-2.5 text-[11px] uppercase tracking-[0.06em] text-muted">How it works</span>
        <h2 className="mt-5 text-balance text-[34px] font-normal leading-[1.06] tracking-[-0.035em] sm:text-[48px]">A sale in three steps. <span className="text-muted">One price at the end.</span></h2>
      </div>
      <ol className="grid border-t border-line lg:grid-cols-3 lg:divide-x lg:divide-line">
        {steps.map((s, i) => (
          <li key={s.title} className="group flex flex-col gap-6 border-b border-line px-5 py-8 last:border-b-0 sm:px-10 md:grid md:grid-cols-2 md:items-start md:gap-10 lg:flex lg:border-b-0 lg:px-6 lg:pb-6 xl:px-7">
            <div>
              <div className="font-mono text-[12px] text-muted-2">0{i + 1}</div>
              <h3 className="mt-2 text-[19px] tracking-[-0.015em]">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.body}</p>
              <Link to={s.link.to} className="press mt-4 inline-flex h-9 items-center gap-1 text-[14.5px] text-brand hover:text-brand-2">
                {s.link.label}
                {s.link.out ? <ArrowUpRight className="size-4" /> : <ArrowRight className="size-4" />}
              </Link>
            </div>
            <Panel>{s.visual}</Panel>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The tinted ground each product piece sits on. */
function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex w-full flex-1 items-center justify-center overflow-hidden rounded-xl bg-[radial-gradient(90%_80%_at_70%_0%,#0f3a32_0%,#0b231f_55%,#08150f_100%)] px-4 py-8 ring-1 ring-line sm:px-6">
      <div className="w-full max-w-[360px] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.85)] transition-transform duration-300 ease-[var(--ease-out-quart)] group-hover:-translate-y-0.5">{children}</div>
    </div>
  );
}

/** The launch each card shows: a sale in progress for the first two, a freshly opened pool for the third. */
function usePicks() {
  const { launches, now } = useData();
  const sale = launches.find((l) => stateAt(l, now) === "sale");
  const opened = launches.find((l) => stateAt(l, now) === "ramp") ?? [...launches].filter((l) => stateAt(l, now) === "live").sort((a, b) => (b.openTime ?? 0) - (a.openTime ?? 0))[0];
  return { sale, opened, now };
}

function Loading() {
  return <Frame className="bg-bg/90 p-5"><div className="skeleton h-40 rounded" /></Frame>;
}

// ---------------------------------------------------------------- 1: the token page's commit panel

function CommitVisual() {
  const { sale, now } = usePicks();
  if (!sale) return <Loading />;
  return (
    <Frame className="bg-bg/90 text-left">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <span className="label">Commit to {sale.symbol}</span>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-brand"><Hourglass className="size-3.5" />{countdown((sale.saleEnd - now) / 1000)}</span>
      </div>
      <div className="p-5"><CommitForm l={sale} pos={null} busy={false} onCommit={() => {}} /></div>
    </Frame>
  );
}

// ---------------------------------------------------------------- 2: the token page's sale numbers

function ClearVisual() {
  const { sale, now } = usePicks();
  if (!sale) return <Loading />;
  const elapsed = Math.min(1, 1 - Math.max(0, sale.saleEnd - now) / (sale.saleEnd - sale.saleStart));
  return (
    <Frame className="bg-bg/90">
      <SaleStats l={sale} now={now} stacked />
      <div className="border-t border-line px-5 py-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-brand shadow-[0_0_14px_var(--color-brand)] transition-[width] duration-1000" style={{ width: `${elapsed * 100}%` }} /></div>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------- 3: the fairness card's liquidity and fee-ramp tiles

function OpenVisual() {
  const { opened, now } = usePicks();
  if (!opened) return <Loading />;
  return <OpenTiles l={opened} now={now} />;
}

function OpenTiles({ l, now }: { l: Launch; now: number }) {
  return (
    <Frame className="bg-bg/90">
      <Tile icon={<Lock />} title="Liquidity" src="on-chain" tip="Full-range Uniswap v4 position owned by the launch contract, which has no function to remove it.">
        <div className="text-[24px]">Locked forever</div>
        <p className="mt-1 text-[13px] text-muted">{Math.round(l.fairness.raiseToPoolBps / 100)}% of the {l.symbol} raise is paired at the clearing price.</p>
      </Tile>
      <Tile icon={<RampDown />} title="Fee ramp at open" src="on-chain" tip="The hook sets the swap fee: high at open, falling to the tax rate, so buying the first block isn't worth it." top>
        <RampGraph l={l} now={now} />
      </Tile>
    </Frame>
  );
}
