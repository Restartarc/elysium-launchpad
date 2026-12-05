import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

/** Draws the strokes once the column scrolls into view. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, inView] as const;
}

type Step = { title: string; body: string; to: string; cta: string; art: ReactNode };

const STEPS: Step[] = [
  {
    title: "Commit during the window",
    body: "Send HYPE while the sale is open, for five minutes or a day. Arriving first gets you nothing, so bots have no race to win.",
    to: "/app",
    cta: "See sales",
    art: <CommitArt />,
  },
  {
    title: "Everyone clears at one price",
    body: "When the window closes, the price is the raise divided by the tokens for sale. Over the cap, everyone is refunded pro rata.",
    to: "/app/guide",
    cta: "Read the guide",
    art: <ClearArt />,
  },
  {
    title: "The pool opens on a falling fee",
    body: "A locked Uniswap v4 pool opens at that price. The swap fee starts at 30% and falls to the tax, so sniping the first block loses money.",
    to: "/app/launch",
    cta: "Launch a coin",
    art: <RampArt />,
  },
];

export function HowSteps() {
  return (
    <div className="px-5 pb-16 pt-16 sm:px-10 md:pt-20">
      <span className="inline-flex h-6 items-center rounded-full border border-line-strong px-2.5 text-[11px] uppercase tracking-[0.06em] text-muted">How it works</span>
      <h2 className="mt-5 text-balance text-[36px] font-normal leading-[1.05] tracking-[-0.035em] sm:text-[52px]">A sale in three steps</h2>
      <ol className="mt-14 grid md:grid-cols-3 lg:mt-20">
        {STEPS.map((s) => <Column key={s.title} {...s} />)}
      </ol>
    </div>
  );
}

function Column({ title, body, to, cta, art }: Step) {
  const [ref, inView] = useInView<HTMLLIElement>();
  return (
    <li ref={ref} data-drawn={inView || undefined} className="how-col flex flex-col border-t border-line py-10 md:border-l md:border-t-0 md:px-6 md:py-2 lg:px-8">
      <h3 className="text-[20px] tracking-[-0.015em]">{title}</h3>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">{body}</p>
      <div className="mt-10 h-[210px] text-fg [mask-image:linear-gradient(180deg,#000_55%,transparent)] lg:h-[250px]" aria-hidden="true">{art}</div>
      <div className="mt-6 flex justify-center md:mt-auto md:pt-8">
        <Link to={to} className="press inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border border-line-strong px-4 font-mono text-[12px] uppercase tracking-[0.1em] lg:px-5 lg:text-[13px] lg:tracking-[0.14em] text-fg transition-colors hover:border-fg/50 hover:bg-fg/[0.04]">
          {cta}<ArrowUpRight className="size-3.5" />
        </Link>
      </div>
    </li>
  );
}


// ---------------------------------------------------------------- line art
// Hairline drawings in three weights: structure, detail and hatching, with the mint brand colour kept for
// the one thing each step is about. Revealed left to right once (styles.css); small mint pulses travel the
// paths while the art is on screen, and stay still under reduced motion.

const LINE = { fill: "none", stroke: "currentColor", vectorEffect: "non-scaling-stroke" as const, strokeWidth: 1 };
const strong = { ...LINE, strokeOpacity: 0.55 };
const mid = { ...LINE, strokeOpacity: 0.3 };
const faint = { ...LINE, strokeOpacity: 0.14 };
const mint = { ...LINE, stroke: "var(--color-brand)", strokeOpacity: 0.95 };

const moves = () => typeof window === "undefined" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Svg({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 320 250" className="size-full overflow-visible" preserveAspectRatio="xMidYMin meet">{children}</svg>;
}

/** A mint dot travelling along `d`, eased, on a loop. */
function Pulse({ d, dur = 3.2, delay = 0, r = 2 }: { d: string; dur?: number; delay?: number; r?: number }) {
  if (!moves()) return null;
  return (
    <circle r={r} fill="var(--color-brand)" opacity="0">
      <animateMotion dur={`${dur}s`} begin={`${delay}s`} repeatCount="indefinite" path={d} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.45 0 0.2 1" />
      <animate attributeName="opacity" dur={`${dur}s`} begin={`${delay}s`} repeatCount="indefinite" values="0;1;1;0" keyTimes="0;0.12;0.8;1" />
    </circle>
  );
}

const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
};
const f = (n: number) => Math.round(n * 10) / 10;

/** 1 · The sale window as a dial. Commitments arrive from every side; when they arrived doesn't matter. */
function CommitArt() {
  const cx = 160, cy = 140;
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const long = i % 6 === 0;
    const [x1, y1] = polar(cx, cy, 104, i * 5), [x2, y2] = polar(cx, cy, long ? 94 : 99, i * 5);
    return <line key={i} x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} {...(long ? mid : faint)} />;
  });
  const elapsed = 230; // degrees of the window gone
  const [ax, ay] = polar(cx, cy, 114, elapsed);
  const arrivals = [-62, -24, 18, 52, 96, 138, 248, 292].map((deg, i) => {
    const [sx, sy] = polar(cx, cy, 168, deg);
    const [c1x, c1y] = polar(cx, cy, 120, deg + 28);
    const [ex, ey] = polar(cx, cy, 30, deg + 52);
    return { d: `M${f(sx)} ${f(sy)}Q${f(c1x)} ${f(c1y)} ${f(ex)} ${f(ey)}`, i, size: [5, 2.5, 3.5, 6, 3, 4.5, 2.5, 4][i] };
  });
  return (
    <Svg>
      <circle cx={cx} cy={cy} r={124} {...faint} strokeDasharray="1 5" />
      <circle cx={cx} cy={cy} r={104} {...strong} />
      {ticks}
      <path d={`M${cx} ${cy - 114}A114 114 0 1 1 ${f(ax)} ${f(ay)}`} {...mint} />
      <circle cx={f(ax)} cy={f(ay)} r={3} fill="var(--color-brand)" />
      <circle cx={cx} cy={cy} r={64} {...mid} />
      <circle cx={cx} cy={cy} r={30} {...strong} />
      <circle cx={cx} cy={cy} r={18} {...faint} strokeDasharray="2 3" />
      {arrivals.map((a) => <path key={a.i} d={a.d} {...faint} />)}
      {arrivals.map((a) => { const [sx, sy] = polar(cx, cy, 168, [-62, -24, 18, 52, 96, 138, 248, 292][a.i]); return <circle key={`w${a.i}`} cx={f(sx)} cy={f(sy)} r={a.size} {...mid} />; })}
      {arrivals.map((a) => <Pulse key={`p${a.i}`} d={a.d} delay={a.i * 0.55} dur={3.4} />)}
      <path d={`M${cx - 5} ${cy}H${cx + 5}M${cx} ${cy - 5}V${cy + 5}`} {...strong} />
    </Svg>
  );
}

/** 2 · Commitments of every size, from wallets at every height, settle onto one price line. */
function ClearArt() {
  const level = 128, knot = 214;
  const starts = [22, 44, 70, 92, 118, 146, 170, 196, 222];
  const sizes = [4, 2.5, 6, 3, 5, 2, 4.5, 3, 5.5];
  const paths = starts.map((y) => `M24 ${y}C${110} ${y} ${150} ${level} ${knot} ${level}`);
  return (
    <Svg>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => <line key={i} x1={24 + i * 44} y1={8} x2={24 + i * 44} y2={240} {...faint} strokeDasharray="1 4" />)}
      <line x1={knot} y1={4} x2={knot} y2={244} {...mid} />
      {paths.map((d, i) => <path key={i} d={d} {...(i % 2 ? faint : mid)} />)}
      {starts.map((y, i) => <circle key={`w${i}`} cx={24} cy={y} r={sizes[i]} {...strong} />)}
      <line x1={knot} y1={level} x2={312} y2={level} {...mint} strokeWidth={1.5} />
      <line x1={knot} y1={level - 6} x2={312} y2={level - 6} {...LINE} stroke="var(--color-brand)" strokeOpacity={0.25} />
      <line x1={knot} y1={level + 6} x2={312} y2={level + 6} {...LINE} stroke="var(--color-brand)" strokeOpacity={0.25} />
      <circle cx={knot} cy={level} r={5} {...mint} />
      <circle cx={knot} cy={level} r={11} {...LINE} stroke="var(--color-brand)" strokeOpacity={0.35} />
      {[0, 1, 2, 3].map((i) => <line key={`t${i}`} x1={236 + i * 20} y1={level + 14} x2={236 + i * 20} y2={level + 20} {...mid} />)}
      {paths.map((d, i) => <Pulse key={`p${i}`} d={`${d}H312`} delay={i * 0.38} dur={3.6} r={1.8} />)}
    </Svg>
  );
}

/** 3 · The opening fee, hatched under its curve: steep at open, flat at the tax. The pool behind it is locked. */
function RampArt() {
  const base = 214, top = 30, x0 = 30, kink = 206, end = 306, floor = 186;
  const yAt = (x: number) => (x <= kink ? top + ((x - x0) / (kink - x0)) * (floor - top) : floor);
  const curve = `M${x0} ${top}L${kink} ${floor}H${end}`;
  const hatch = [];
  for (let x = x0 + 4; x <= end; x += 6) hatch.push(<line key={x} x1={x} y1={base} x2={x} y2={f(yAt(x) + 3)} {...(x <= kink ? faint : { ...faint, strokeOpacity: 0.08 })} />);
  return (
    <Svg>
      {[70, 110, 150].map((y) => <line key={y} x1={x0} y1={y} x2={end} y2={y} {...faint} strokeDasharray="1 4" />)}
      {hatch}
      <path d={`M${x0} ${top - 18}V${base}H${end + 6}`} {...strong} />
      {Array.from({ length: 12 }, (_, i) => <line key={i} x1={x0 + i * 25} y1={base} x2={x0 + i * 25} y2={base + (i % 4 === 0 ? 9 : 5)} {...mid} />)}
      <path d={curve} {...mint} strokeWidth={1.5} />
      <circle cx={x0} cy={top} r={4} {...mint} />
      <circle cx={kink} cy={floor} r={4} {...mint} />
      <line x1={kink} y1={floor + 8} x2={kink} y2={base} {...mid} strokeDasharray="2 3" />
      <g transform="translate(238 52)">
        <rect x={0} y={20} width={44} height={36} rx={5} {...strong} />
        <rect x={5} y={25} width={34} height={26} rx={3} {...faint} />
        <path d="M9 20V12a13 13 0 0 1 26 0v8" {...strong} />
        <path d="M15 20V13a7 7 0 0 1 14 0v7" {...faint} />
        <circle cx={22} cy={36} r={3} {...mid} />
        <path d="M22 39V45" {...mid} />
      </g>
      <Pulse d={curve} dur={4.2} r={3} />
    </Svg>
  );
}
