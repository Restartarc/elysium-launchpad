import { Hourglass, Lock } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PriceChart } from "../../components/Chart";
import { Identicon } from "../../components/Identicon";
import { useData } from "../../data/store";
import { stateAt, type Launch } from "../../data/types";
import { countdown, feePct, num, smallNum } from "../../lib/format";
import { CommitForm } from "../Token";

const CHAPTERS = [
  { title: "Commit during the window", body: "Anyone sends HYPE to the sale while it is open, for five minutes or a day. Arriving first gets you nothing, so there is no race for bots to win." },
  { title: "Everyone clears at one price", body: "When the window closes, the price is the raise divided by the tokens for sale. Over the cap, everyone is filled pro rata and refunded the rest. Under the minimum, everyone gets every HYPE back." },
  { title: "The pool opens behind a falling fee", body: "Finalize opens a Uniswap v4 pool at exactly that price, with liquidity nothing can remove. The swap fee starts at 30% and falls to the tax rate, so buying the first block costs more than it earns." },
];

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Kicker({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-2.5 text-[14px] text-muted"><span className="level w-5" aria-hidden="true" />{children}</span>;
}

/** Pinned on desktop: the section holds for two screens of scroll while the steps open one at a time and
 *  the product frame beside them changes. Stacked on phones and under reduced motion. */
export function HowSteps() {
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [pinned, setPinned] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)");
    const sync = () => setPinned(mq.matches);
    sync(); mq.addEventListener("change", sync);
    const onScroll = () => {
      const el = ref.current;
      if (!el || !mq.matches) return;
      const r = el.getBoundingClientRect();
      const p = Math.min(0.999, Math.max(0, -r.top / (r.height - window.innerHeight)));
      setStep(Math.floor(p * CHAPTERS.length));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener("scroll", onScroll); mq.removeEventListener("change", sync); };
  }, []);

  const head = (
    <div>
      <Kicker>How it works</Kicker>
      <h2 className="mt-5 text-balance text-[36px] font-normal leading-[1.05] tracking-[-0.035em] sm:text-[48px]">A sale in three steps.</h2>
    </div>
  );

  if (!pinned) {
    return (
      <div className="px-5 py-16 sm:px-10">
        {head}
        <ol className="mt-10 space-y-14">
          {CHAPTERS.map((c, i) => (
            <li key={c.title}>
              <StepText i={i} active title={c.title} body={c.body} />
              <div className="mt-6"><Frame step={i} active /></div>
            </li>
          ))}
        </ol>
      </div>
    );
  }
  return (
    <div ref={ref} className="relative h-[300vh]">
      <div className="sticky top-16 flex h-[calc(100vh-4rem)] items-center px-10">
        <div className="grid w-full items-center gap-x-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            {head}
            <ol className="mt-8 space-y-5">
              {CHAPTERS.map((c, i) => <li key={c.title}><StepText i={i} active={i === step} title={c.title} body={c.body} /></li>)}
            </ol>
          </div>
          <div className="relative lg:col-span-7">
            {CHAPTERS.map((_, i) => (
              <div key={i} className={`transition-[opacity,transform] duration-500 ease-[var(--ease-out-quart)] ${i === step ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"} ${i ? "absolute inset-0" : ""}`} aria-hidden={i !== step}>
                <Frame step={i} active={i === step} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StepText({ i, active, title, body }: { i: number; active: boolean; title: string; body: string }) {
  return (
    <div className={`border-t-2 pt-4 transition-colors duration-300 ${active ? "border-brand" : "border-line"}`}>
      <div className="font-mono text-[12px] text-muted-2">Step {i + 1}</div>
      <h3 className={`mt-1 text-[21px] tracking-[-0.02em] transition-colors duration-300 ${active ? "text-fg" : "text-muted-2"}`}>{title}</h3>
      <div className="grid transition-[grid-template-rows] duration-500 ease-[var(--ease-out-quart)]" style={{ gridTemplateRows: active ? "1fr" : "0fr" }}>
        <p className={`overflow-hidden max-w-[460px] text-[15px] leading-relaxed text-muted transition-opacity duration-300 ${active ? "opacity-100" : "opacity-0"}`}><span className="block pt-2">{body}</span></p>
      </div>
    </div>
  );
}

function Frame({ step, active }: { step: number; active: boolean }) {
  return (
    <div className="overflow-hidden rounded-[22px] bg-[radial-gradient(80%_70%_at_80%_10%,#0d3d34_0%,#0a2420_50%,#071412_100%)] p-3 ring-1 ring-line sm:p-6">
      <div className="rounded-2xl border border-line-strong bg-[#0a1715]/95 shadow-[0_30px_70px_-24px_rgb(0_0_0/0.85)]">
        {step === 0 && <CommitStep active={active} />}
        {step === 1 && <ClearStep />}
        {step === 2 && <OpenStep active={active} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- step 1: the real commit panel, with commitments arriving

const FEED = [["0x7099…79C8", 20], ["0x3C44…93BC", 20], ["0xd220…085f", 8], ["0x5de3…c7a0", 8], ["0x1861…d4f7", 8], ["0x90F7…b906", 5], ["0x15d3…6A65", 12]] as const;

function CommitStep({ active }: { active: boolean }) {
  const { launches, now } = useData();
  const sale = launches.find((l) => stateAt(l, now) === "sale");
  const [n, setN] = useState(2);
  useEffect(() => {
    if (!active || reduced()) return;
    const t = window.setInterval(() => setN((x) => (x >= FEED.length ? 2 : x + 1)), 1600);
    return () => window.clearInterval(t);
  }, [active]);
  const shown = FEED.slice(Math.max(0, n - 3), n).reverse();
  const total = FEED.slice(0, n).reduce((s, [, a]) => s + a, 0);
  return (
    <div>
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <span className="label">Commit to the sale</span>
        {sale && <span className="inline-flex items-center gap-1.5 text-[12px] text-brand-2"><Hourglass className="size-3.5" />{countdown((sale.saleEnd - now) / 1000)}</span>}
      </div>
      <div className="border-b border-line px-5 py-3">
        <div className="mb-2 flex items-center justify-between text-[12.5px] text-muted-2"><span>Latest commitments</span><span className="font-mono text-fg tabular">{total} HYPE total</span></div>
        <ul className="space-y-1.5" aria-live="off">
          {shown.map(([w, a], i) => (
            <li key={`${w}-${n}`} className={`flex items-center gap-2.5 text-[13px] ${i === 0 ? "pop" : ""}`}>
              <Identicon address={w} size={14} /><span className="font-mono text-muted">{w}</span>
              <span className="ml-auto font-mono tabular">+{a} HYPE</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="p-5">
        {sale ? <CommitForm l={sale} pos={null} busy={false} onCommit={() => {}} /> : <p className="text-[14px] text-muted">No sale is open right now.</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- step 2: drag your commitment, everyone's price stays level

const WALLETS = [["0x7099", 20], ["0x3C44", 20], ["0xd220", 8], ["0x5de3", 8], ["0x1861", 8]] as const;
const SUPPLY = 500_000_000;

function ClearStep() {
  const [mine, setMine] = useState(10);
  const total = WALLETS.reduce((s, [, a]) => s + a, 0) + mine;
  const price = total / SUPPLY;
  const max = Math.max(mine, 20);
  const bars = [...WALLETS.map(([w, a]) => ({ w, a, me: false })), { w: "You", a: mine, me: true }];
  return (
    <div className="p-5 sm:p-6">
      <div className="flex items-center justify-between text-[13.5px]"><span className="text-muted">What each wallet pays per token</span><span className="font-mono text-muted-2">{bars.length} wallets</span></div>
      <div className="relative mt-5 flex h-48 items-end gap-2.5" role="img" aria-label={`Every wallet pays ${smallNum(price)} HYPE per token`}>
        {bars.map((b) => (
          <div key={b.w} className="flex flex-1 flex-col items-center gap-1.5">
            <span className={`font-mono text-[11px] tabular ${b.me ? "text-brand-2" : "text-muted-2"}`}>{num((b.a / total) * SUPPLY, 1)}</span>
            <div className={`w-full rounded-md transition-[height] duration-500 ease-[var(--ease-out-quart)] ${b.me ? "bg-brand/30 ring-1 ring-brand/60" : "bg-surface-2"}`} style={{ height: `${(b.a / max) * 120}px` }} />
            <div className="h-[4px] w-full rounded-full bg-brand shadow-[0_0_12px_var(--color-brand)]" />
            <span className={`font-mono text-[11px] ${b.me ? "text-fg" : "text-muted-2"}`}>{b.w}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] text-muted-2">Bars: HYPE committed · numbers: tokens received · mint line: the one price everyone pays</p>
      <label htmlFor="your-commit" className="mt-5 flex items-center justify-between text-[13.5px]"><span className="text-muted">Your commitment</span><span className="font-mono tabular text-fg">{mine} HYPE</span></label>
      <input id="your-commit" type="range" min={1} max={100} value={mine} onChange={(e) => setMine(Number(e.target.value))}
        className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[var(--color-brand)]"
        style={{ background: `linear-gradient(90deg, var(--color-brand) ${mine}%, var(--color-surface-2) ${mine}%)` }} />
      <div className="mt-5 border-t border-line pt-4 font-mono text-[14px] sm:text-[16px]">
        {total} HYPE ÷ 500,000,000 = <span className="text-brand-2 tabular">{smallNum(price)} HYPE</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- step 3: scrub the fee ramp; the real chart of a live coin

const RAMP = 300, START = 300_000, FLOOR = 10_000;
const feeAtS = (s: number) => (s >= RAMP ? FLOOR : START - ((START - FLOOR) * s) / RAMP);

function OpenStep({ active }: { active: boolean }) {
  const { launches } = useData();
  const live: Launch | undefined = useMemo(() => [...launches].filter((l) => l.candles.length > 24).sort((a, b) => b.mcapUsd - a.mcapUsd)[0], [launches]);
  const [t, setT] = useState(40);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!active || hover || reduced()) return;
    const id = window.setInterval(() => setT((x) => (x >= RAMP * 1.2 ? 0 : x + 6)), 60);
    return () => window.clearInterval(id);
  }, [active, hover]);
  const span = RAMP * 1.25;
  const pts = Array.from({ length: 51 }, (_, i) => `${(i / 50) * 300},${8 + (1 - feeAtS((span * i) / 50) / START) * 96}`).join(" ");
  const x = (t / span) * 300, y = 8 + (1 - feeAtS(t) / START) * 96;
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setT(Math.max(0, Math.min(span, ((e.clientX - r.left) / r.width) * span)));
  };
  return (
    <div>
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <span className="label">Swap fee after open</span>
        <span className="inline-flex items-center gap-1.5 text-[12.5px] text-positive"><Lock className="size-3.5" />Liquidity locked</span>
      </div>
      <div className="px-5 pt-4">
        <div className="flex items-baseline justify-between">
          <div className="text-[28px] tabular tracking-[-0.02em]">{feePct(feeAtS(t))} <span className="text-[13px] text-muted">at {Math.floor(t / 60)}m {String(Math.floor(t % 60)).padStart(2, "0")}s</span></div>
          <span className="text-[12px] text-muted-2">Move across the graph</span>
        </div>
        <svg viewBox="0 0 300 112" preserveAspectRatio="none" className="mt-2 h-28 w-full cursor-crosshair touch-none" onPointerMove={onMove} onPointerDown={onMove}
          onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} role="img" aria-label="Swap fee falling from 30% to 1% over five minutes">
          {[0, 1, 2, 3].map((g) => <line key={g} x1="0" x2="300" y1={8 + g * 32} y2={8 + g * 32} stroke="currentColor" className="text-line" vectorEffect="non-scaling-stroke" />)}
          <polyline points={pts} fill="none" stroke="var(--color-brand)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <line x1={x} x2={x} y1="0" y2="112" stroke="var(--color-brand)" strokeOpacity="0.35" vectorEffect="non-scaling-stroke" />
          <circle cx={x} cy={y} r="4" fill="var(--color-brand)" />
        </svg>
      </div>
      {live && (
        <div className="border-t border-line px-5 pb-4 pt-3">
          <div className="flex items-center justify-between text-[12.5px]"><span className="text-muted">{live.name} after it opened</span><span className="text-muted-2">real chart · sample coin</span></div>
          {active && <PriceChart candles={live.candles.slice(-96)} mode="line" className="mt-1 h-[150px] w-full" />}
        </div>
      )}
    </div>
  );
}
