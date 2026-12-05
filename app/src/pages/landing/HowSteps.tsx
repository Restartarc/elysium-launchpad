import { ArrowRight, ArrowUpRight, Hourglass, Lock } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Identicon } from "../../components/Identicon";
import { useData } from "../../data/store";
import { stateAt } from "../../data/types";
import { countdown, feePct, num, smallNum } from "../../lib/format";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True while the element is on screen, so the loops only run when someone can see them. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, inView] as const;
}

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
      visual: <RampVisual />,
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

/** The tinted ground each product piece floats on. */
function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-[324px] w-full items-center justify-center overflow-hidden rounded-xl bg-[radial-gradient(90%_80%_at_70%_0%,#0f3a32_0%,#0b231f_55%,#08150f_100%)] px-4 py-8 ring-1 ring-line sm:px-6 lg:mt-auto">
      {children}
    </div>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`w-full max-w-[340px] rounded-xl border border-line-strong bg-[#0a1715] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.85)] transition-transform duration-300 ease-[var(--ease-out-quart)] group-hover:-translate-y-0.5 ${className}`}>{children}</div>;
}

// ---------------------------------------------------------------- 1: commitments arriving in an open sale

const FEED = [["0x7099…79C8", 20], ["0x3C44…93BC", 20], ["0xd220…085f", 8], ["0x5de3…c7a0", 8], ["0x1861…d4f7", 8], ["0x90F7…b906", 5], ["0x15d3…6A65", 12]] as const;

function CommitVisual() {
  const { launches, now } = useData();
  const sale = launches.find((l) => stateAt(l, now) === "sale");
  const [ref, inView] = useInView<HTMLDivElement>();
  const [n, setN] = useState(4);
  useEffect(() => {
    if (!inView || reduced()) return;
    const t = window.setInterval(() => setN((x) => (x >= FEED.length ? 3 : x + 1)), 1800);
    return () => window.clearInterval(t);
  }, [inView]);
  const shown = FEED.slice(Math.max(0, n - 4), n).reverse();
  const total = FEED.slice(0, n).reduce((s, [, a]) => s + a, 0);
  return (
    <Card>
      <div ref={ref} className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="text-[13px] text-muted">{sale ? `${sale.symbol} sale` : "Open sale"}</span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-brand-2 tabular"><Hourglass className="size-3.5" />{sale ? countdown((sale.saleEnd - now) / 1000) : "14:32"}</span>
      </div>
      <ul className="space-y-0.5 p-2" aria-live="off">
        {shown.map(([w, a], i) => (
          <li key={`${w}-${n}`} className={`flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] ${i === 0 ? "pop bg-surface" : ""}`}>
            <Identicon address={w} size={14} /><span className="truncate font-mono text-muted">{w}</span>
            <span className="ml-auto shrink-0 font-mono tabular">+{a}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[13px]">
        <span className="text-muted-2">Committed</span>
        <span className="font-mono tabular text-fg">{total} HYPE</span>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- 2: drag your commitment, the price line stays level

const WALLETS = [["0x7099", 20], ["0x3C44", 20], ["0xd220", 8], ["0x5de3", 8]] as const;
const SUPPLY = 500_000_000;

function ClearVisual() {
  const [mine, setMine] = useState(12);
  const total = WALLETS.reduce((s, [, a]) => s + a, 0) + mine;
  const price = total / SUPPLY;
  const max = Math.max(mine, 20);
  const bars = [...WALLETS.map(([w, a]) => ({ w, a, me: false })), { w: "You", a: mine, me: true }];
  return (
    <Card className="p-4">
      <div className="relative flex h-28 items-end gap-2" role="img" aria-label={`Every wallet pays ${smallNum(price)} HYPE per token`}>
        {bars.map((b) => (
          <div key={b.w} className="flex flex-1 flex-col items-center gap-1">
            <span className={`font-mono text-[11px] tabular ${b.me ? "text-brand-2" : "text-muted-2"}`}>{num((b.a / total) * SUPPLY, 0)}</span>
            <div className={`w-full rounded transition-[height] duration-500 ease-[var(--ease-out-quart)] ${b.me ? "bg-brand/30 ring-1 ring-brand/60" : "bg-surface-2"}`} style={{ height: `${(b.a / max) * 64}px` }} />
            <div className="h-[3px] w-full rounded-full bg-brand shadow-[0_0_10px_var(--color-brand)]" />
            <span className={`font-mono text-[11px] ${b.me ? "text-fg" : "text-muted-2"}`}>{b.w}</span>
          </div>
        ))}
      </div>
      <label htmlFor="your-commit" className="mt-4 flex items-center justify-between text-[13px]"><span className="text-muted">Your commitment</span><span className="font-mono tabular">{mine} HYPE</span></label>
      <input id="your-commit" type="range" min={1} max={100} value={mine} onChange={(e) => setMine(Number(e.target.value))}
        className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[var(--color-brand)]"
        style={{ background: `linear-gradient(90deg, var(--color-brand) ${mine}%, var(--color-surface-2) ${mine}%)` }} />
      <div className="mt-4 border-t border-line pt-3 font-mono text-[12.5px] text-muted">
        {total} ÷ 500M = <span className="text-brand-2 tabular">{smallNum(price)} HYPE</span>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- 3: scrub the opening fee ramp

const RAMP = 300, START = 300_000, FLOOR = 10_000;
const feeAtS = (s: number) => (s >= RAMP ? FLOOR : START - ((START - FLOOR) * s) / RAMP);

function RampVisual() {
  const [ref, inView] = useInView<HTMLDivElement>();
  const [t, setT] = useState(40);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!inView || hover || reduced()) return;
    const id = window.setInterval(() => setT((x) => (x >= RAMP * 1.2 ? 0 : x + 5)), 60);
    return () => window.clearInterval(id);
  }, [inView, hover]);
  const span = RAMP * 1.25;
  const pts = Array.from({ length: 51 }, (_, i) => `${(i / 50) * 300},${8 + (1 - feeAtS((span * i) / 50) / START) * 96}`).join(" ");
  const x = (t / span) * 300, y = 8 + (1 - feeAtS(t) / START) * 96;
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setT(Math.max(0, Math.min(span, ((e.clientX - r.left) / r.width) * span)));
  };
  return (
    <Card>
      <div ref={ref} className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="text-[13px] text-muted">Swap fee</span>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-positive"><Lock className="size-3.5" />Locked pool</span>
      </div>
      <div className="px-4 pb-3 pt-3">
        <div className="flex items-baseline gap-2">
          <span className="text-[26px] tabular tracking-[-0.02em]">{feePct(feeAtS(t))}</span>
          <span className="font-mono text-[12px] text-muted-2 tabular">{Math.floor(t / 60)}m {String(Math.floor(t % 60)).padStart(2, "0")}s after open</span>
        </div>
        <svg viewBox="0 0 300 112" preserveAspectRatio="none" className="mt-2 h-24 w-full cursor-crosshair touch-none" onPointerMove={onMove} onPointerDown={onMove}
          onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} role="img" aria-label="Swap fee falling from 30% to 1% over five minutes">
          {[0, 1, 2, 3].map((g) => <line key={g} x1="0" x2="300" y1={8 + g * 32} y2={8 + g * 32} stroke="currentColor" className="text-line" vectorEffect="non-scaling-stroke" />)}
          <polyline points={pts} fill="none" stroke="var(--color-brand)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <line x1={x} x2={x} y1="0" y2="112" stroke="var(--color-brand)" strokeOpacity="0.35" vectorEffect="non-scaling-stroke" />
          <circle cx={x} cy={y} r="4" fill="var(--color-brand)" />
        </svg>
        <div className="mt-1 flex justify-between font-mono text-[11px] text-muted-2"><span>Open</span><span>5 min</span></div>
      </div>
    </Card>
  );
}
