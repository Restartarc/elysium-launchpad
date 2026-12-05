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
      <span className="font-mono text-[13px] uppercase tracking-[0.12em] text-muted-2">[ How it works ]</span>
      <h2 className="mt-6 text-balance text-[36px] font-normal leading-[1.05] tracking-[-0.035em] sm:text-[52px]">A sale in three steps</h2>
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
      <div className="mt-10 h-[200px] text-fg [mask-image:linear-gradient(180deg,#000_40%,transparent)] lg:h-[240px]" aria-hidden="true">{art}</div>
      <div className="mt-6 flex justify-center md:mt-auto md:pt-8">
        <Link to={to} className="press inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border border-line-strong px-4 font-mono text-[12px] uppercase tracking-[0.1em] lg:px-5 lg:text-[13px] lg:tracking-[0.14em] text-fg transition-colors hover:border-fg/50 hover:bg-fg/[0.04]">
          {cta}<ArrowUpRight className="size-3.5" />
        </Link>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------- line art: hairline strokes, revealed top to bottom once

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1, vectorEffect: "non-scaling-stroke" as const };
const DOTTED = { ...S, strokeDasharray: "2 5" };

function Svg({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 320 260" className="size-full overflow-visible opacity-45" preserveAspectRatio="xMidYMin meet">{children}</svg>;
}

/** The commit panel, reduced to its outline. */
function CommitArt() {
  return (
    <Svg>
      <rect x="20" y="10" width="280" height="250" rx="6" {...S} />
      <path d="M20 44H300" {...S} />
      <path d="M38 27H110" {...S} />
      <circle cx="270" cy="27" r="6" {...S} />
      <rect x="38" y="62" width="244" height="86" rx="10" {...S} />
      <path d="M54 82H96M54 108H82" {...S} />
      <rect x="54" y="124" width="34" height="14" rx="7" {...S} />
      <rect x="96" y="124" width="34" height="14" rx="7" {...S} />
      <rect x="138" y="124" width="34" height="14" rx="7" {...S} />
      <path d="M40 172H170M232 172H280M40 192H150M246 192H280" {...S} />
      <rect x="38" y="212" width="244" height="34" rx="17" {...S} />
    </Svg>
  );
}

/** Commitments of every size, all sitting on one price line. */
function ClearArt() {
  const bars = [120, 62, 150, 88, 40, 104];
  return (
    <Svg>
      {bars.map((h, i) => <rect key={i} x={28 + i * 46} y={190 - h} width="34" height={h} rx="3" {...S} />)}
      <path d="M10 200H310" {...S} stroke="var(--color-brand)" />
      {bars.map((_, i) => <path key={i} d={`M${45 + i * 46} 204V240`} {...DOTTED} />)}
    </Svg>
  );
}

/** The opening fee: high at open, falling to the floor, behind a locked pool. */
function RampArt() {
  return (
    <Svg>
      <path d="M20 20V220H300" {...S} />
      {[60, 100, 140, 180].map((y) => <path key={y} d={`M20 ${y}H300`} {...DOTTED} />)}
      <path d="M24 34L210 196H300" {...S} stroke="var(--color-brand)" />
      <circle cx="24" cy="34" r="4" {...S} />
      <circle cx="210" cy="196" r="4" {...S} />
      <rect x="236" y="40" width="44" height="34" rx="4" {...S} />
      <path d="M246 40V30a12 12 0 0 1 24 0v10" {...S} />
    </Svg>
  );
}
