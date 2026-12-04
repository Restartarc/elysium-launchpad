import { ArrowRight, ChevronDown, Lock, Menu, Rocket, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ParMark } from "../brand";
import { DevBadge, DevLinkedBadge, LockBadge, ParBadge, RampBadge, SaleBadge, TaxBadge, Top10Badge, TokenAvatar } from "../components/Badges";
import { ElysiumLogo, HypeLogo, UniswapLogo } from "../components/icons";
import { Identicon } from "../components/Identicon";
import { useData } from "../data/store";
import { stateAt, type Launch } from "../data/types";
import { hype, usd } from "../lib/format";

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
const NAV = [["how", "How it works"], ["fairness", "Fairness"], ["creators", "Creators"], ["faq", "FAQ"]] as const;
const WRAP = "wrap";

/** Section label: Par's "=" level mark beside a short name. */
function Kicker({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-2.5 text-[14px] text-muted"><span className="level w-5" aria-hidden="true" />{children}</span>;
}

export default function Landing() {
  const [menu, setMenu] = useState(false);
  useEffect(() => { document.title = "Par: fair launches on Elysium"; }, []);
  return (
    <div className="relative z-[1] min-h-svh">
      <header className="nav pt-safe sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur-md">
        <div className={`${WRAP} flex h-16 items-center justify-between gap-6`}>
          <div className="flex items-center gap-10">
            <Link to="/" className="press flex items-center gap-2.5" aria-label="Par home"><ParMark size={28} /><span className="display text-[19px] tracking-[-0.02em]">Par</span></Link>
            <nav className="hidden items-center gap-7 md:flex" aria-label="Sections">
              {NAV.map(([id, label]) => <button key={id} onClick={() => scrollTo(id)} className="press text-[15px] text-muted hover:text-fg">{label}</button>)}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/app" className="btn-brand press hidden h-10 items-center gap-1.5 rounded-full px-4 text-[14.5px] font-medium sm:inline-flex">Open the app <ArrowRight className="size-4" /></Link>
            <button onClick={() => setMenu((m) => !m)} className="press grid size-11 place-items-center rounded-full text-muted hover:text-fg md:hidden" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu}>
              {menu ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {menu && (
          <nav className="fade border-t border-line px-4 pb-5 pt-2 md:hidden" aria-label="Sections">
            {NAV.map(([id, label]) => <button key={id} onClick={() => { setMenu(false); scrollTo(id); }} className="block w-full py-3.5 text-left text-[17px] text-muted hover:text-fg">{label}</button>)}
            <Link to="/app" className="btn-brand press mt-3 flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-medium">Open the app <ArrowRight className="size-4" /></Link>
          </nav>
        )}
      </header>
      <main>
        <Hero />
        <Chapters />
        <Fairness />
        <Creators />
        <Faq />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}

// ---------------------------------------------------------------- hero: text left, the product's own window right

function Hero() {
  const { launches, now } = useData();
  const rows = [...launches].sort((a, b) => b.mcapUsd + b.committed * 60 - (a.mcapUsd + a.committed * 60)).slice(0, 5);
  return (
    <section className="relative overflow-hidden lg:min-h-[calc(100svh-4rem)]">
      <div className={`${WRAP} grid items-start gap-8 pb-10 pt-8 lg:grid-cols-12 lg:gap-x-6 lg:pb-20 lg:pt-16`}>
        <div className="lg:col-span-5">
          <div className="rise"><Kicker>Fair launches on Elysium</Kicker></div>
          <h1 className="rise mt-5 text-balance text-[40px] leading-[1.02] tracking-[-0.04em] sm:text-[64px]" style={{ "--i": 1 } as React.CSSProperties}>
            Launch tokens on Elysium at <span className="text-brand">one fair price.</span>
          </h1>
          <p className="rise mt-5 max-w-[500px] text-[16.5px] leading-[1.6] text-muted sm:text-[18px]" style={{ "--i": 2 } as React.CSSProperties}>
            Buyers commit HYPE during a short sale. When it closes, everyone pays the same clearing price, the pool opens behind a falling fee, and the dev's wallets stay in view.
          </p>
          <div className="rise mt-7 flex flex-wrap gap-3" style={{ "--i": 3 } as React.CSSProperties}>
            <Link to="/app" className="btn-brand press inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15.5px] font-medium max-sm:w-full max-sm:justify-center">Open the app <ArrowRight className="size-4" /></Link>
            <Link to="/app/launch" className="press inline-flex h-12 items-center gap-2 rounded-full border border-line-strong px-6 text-[15.5px] hover:border-fg/40 max-sm:w-full max-sm:justify-center"><Rocket className="size-4" />Launch a token</Link>
          </div>
          <p className="rise mt-6 hidden font-mono text-[13px] text-muted-2 sm:block" style={{ "--i": 4 } as React.CSSProperties}>Fee at open 30% → 1% · liquidity locked for good</p>
        </div>

        {/* the product window on a lit ground, cut by the frame's right and bottom edges */}
        <div className="rise relative lg:col-span-6 lg:col-start-7" style={{ "--i": 2 } as React.CSSProperties}>
          <div className="relative h-[230px] overflow-hidden rounded-[28px] sm:h-[440px] lg:h-[calc(100svh-4rem-9rem)] lg:min-h-[560px] lg:max-h-[716px] bg-[radial-gradient(90%_80%_at_70%_20%,#5a2a10_0%,#2a160b_45%,#14100c_100%)] ring-1 ring-line">
            <div className="absolute left-5 top-5 w-[calc(100%+28px)] overflow-hidden rounded-tl-2xl border border-line-strong bg-bg/95 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.8)] sm:left-12 sm:top-12">
              <div className="flex h-11 items-center gap-2 border-b border-line px-4">
                <ParMark size={18} /><span className="text-[13.5px]">Launches</span>
                <span className="ml-4 hidden gap-4 text-[12.5px] text-muted-2 sm:flex"><span className="text-fg">Market cap</span><span>Volume</span><span>New</span><span>Sale ending</span></span>
              </div>
              <div aria-hidden="true">
                {rows.map((l) => <WindowRow key={l.id} l={l} now={now} />)}
              </div>
            </div>
            <ClearCard />
          </div>
        </div>
      </div>
    </section>
  );
}

function WindowRow({ l, now }: { l: Launch; now: number }) {
  const st = stateAt(l, now);
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-3 pr-20">
      <TokenAvatar l={l} size={36} now={now} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px]">{l.name} <span className="text-muted-2">{l.symbol}</span></div>
        <div className="mt-1 flex flex-wrap gap-1 [&_span[tabindex]]:pointer-events-none"><SaleBadge l={l} now={now} /><ParBadge l={l} now={now} /><DevLinkedBadge l={l} /><Top10Badge l={l} /></div>
      </div>
      <div className="text-right text-[13.5px] tabular">{st === "sale" ? hype(l.committed) : usd(l.mcapUsd)}</div>
    </div>
  );
}

/** Result card over the window's lower-left corner: what one price means, in the numbers of a real test sale. */
function ClearCard() {
  return (
    <div className="absolute bottom-5 left-5 w-[260px] rounded-2xl border border-line-strong bg-[#17130f]/95 p-4 shadow-[0_24px_60px_-18px_rgb(0_0_0/0.9)] backdrop-blur sm:bottom-10 sm:left-8 sm:w-[300px]">
      <div className="flex items-center justify-between text-[12.5px] text-muted"><span>Sale cleared</span><span className="font-mono text-positive">5 wallets</span></div>
      <div className="mt-3 flex h-12 items-end gap-1.5" aria-hidden="true">
        {[8, 20, 4, 20, 12].map((v, i) => (
          <div key={i} className="flex flex-1 flex-col justify-end gap-1">
            <div className="rounded-sm bg-surface-2" style={{ height: `${(v / 20) * 30}px` }} />
            <div className="h-[3px] rounded-full bg-brand" />
          </div>
        ))}
      </div>
      <div className="mt-3 font-mono text-[13px] text-fg">64 HYPE ÷ 500M = <span className="text-brand-2">0.000000128</span></div>
      <div className="mt-1 text-[12.5px] text-muted-2">Same price per token for every buyer</div>
    </div>
  );
}

// ---------------------------------------------------------------- pinned chapters: how a sale works

const CHAPTERS = [
  { title: "Commit during the window", body: "Anyone sends HYPE to the sale while it is open, for five minutes or a day. Arriving first gets you nothing, so there is no race for bots to win." },
  { title: "Everyone clears at one price", body: "When the window closes, the price is the raise divided by the tokens for sale. Over the cap, everyone is filled pro rata and refunded the rest. Under the minimum, everyone gets every HYPE back." },
  { title: "The pool opens behind a falling fee", body: "Finalize opens a Uniswap v4 pool at exactly that price, with liquidity nothing can remove. The swap fee starts at 30% and falls to the tax rate, so buying the first block costs more than it earns." },
];

function Chapters() {
  const ref = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  const [pinned, setPinned] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)");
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
      <h2 className="mt-5 text-balance text-[38px] leading-[1.05] tracking-[-0.035em] sm:text-[52px]">A sale in three steps.</h2>
    </div>
  );

  if (!pinned) {
    return (
      <section id="how" className="scroll-mt-16 border-t border-line/70 py-20">
        <div className={WRAP}>
          {head}
          <ol className="mt-10 space-y-14">
            {CHAPTERS.map((c, i) => (
              <li key={c.title}>
                <StepText i={i} active title={c.title} body={c.body} />
                <div className="mt-6"><ChapterFrame step={i} /></div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }
  return (
    <section id="how" ref={ref} className="relative h-[300vh] border-t border-line/70">
      <div className="wrap sticky top-16 flex h-[calc(100vh-4rem)] items-center">
        <div className="grid w-full items-center gap-y-12 lg:grid-cols-12 lg:gap-x-6">
          <div className="lg:col-span-5">
            {head}
            <ol className="mt-8 space-y-5">
              {CHAPTERS.map((c, i) => <li key={c.title}><StepText i={i} active={i === step} title={c.title} body={c.body} /></li>)}
            </ol>
          </div>
          <div className="relative lg:col-span-6 lg:col-start-7">
            {CHAPTERS.map((_, i) => (
              <div key={i} className={`transition-opacity duration-500 ${i === step ? "opacity-100" : "pointer-events-none opacity-0"} ${i ? "absolute inset-0" : ""}`} aria-hidden={i !== step}>
                <ChapterFrame step={i} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function StepText({ i, active, title, body }: { i: number; active: boolean; title: string; body: string }) {
  return (
    <div className={`border-t-2 pt-4 transition-colors duration-300 ${active ? "border-brand" : "border-line"}`}>
      <div className="font-mono text-[12.5px] text-muted-2">Step {i + 1}</div>
      <h3 className={`mt-1 text-[22px] tracking-[-0.02em] transition-colors duration-300 ${active ? "text-fg" : "text-muted-2"}`}>{title}</h3>
      {/* only the active step opens, so the pinned column always fits the screen */}
      <div className="grid transition-[grid-template-rows] duration-500 ease-[var(--ease-out-quart)]" style={{ gridTemplateRows: active ? "1fr" : "0fr" }}>
        <p className={`overflow-hidden max-w-[460px] text-[15.5px] leading-relaxed text-muted transition-opacity duration-300 ${active ? "opacity-100" : "opacity-0"}`}><span className="block pt-2">{body}</span></p>
      </div>
    </div>
  );
}

const COMMITS = [
  ["0x7099…79C8", 20, "4m 12s"], ["0x3C44…93BC", 20, "3m 40s"], ["0xd220…085f", 8, "2m 05s"], ["0x5de3…c7a0", 8, "1m 51s"], ["0x1861…d4f7", 8, "0m 09s"],
] as const;

function ChapterFrame({ step }: { step: number }) {
  return (
    <div className="overflow-hidden rounded-[24px] bg-[radial-gradient(80%_70%_at_80%_10%,#4a230d_0%,#22140b_50%,#13100c_100%)] p-4 ring-1 ring-line sm:p-8">
      <div className="rounded-2xl border border-line-strong bg-bg/95 shadow-[0_30px_70px_-24px_rgb(0_0_0/0.85)]">
        {step === 0 && (
          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between"><span className="text-[14px] text-muted">Commitments</span><span className="font-mono text-[13px] text-brand-2">ends in 1m 47s</span></div>
            <ul className="mt-4 divide-y divide-line">
              {COMMITS.map(([w, a, t]) => (
                <li key={w} className="flex items-center gap-3 py-3 text-[14px]">
                  <Identicon address={w} size={18} /><span className="font-mono text-muted">{w}</span>
                  <span className="ml-auto font-mono tabular">{a} HYPE</span><span className="w-16 text-right font-mono text-[12px] text-muted-2">{t} left</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3 text-[14px]"><span className="text-muted">Total committed</span><span className="font-mono">64 HYPE</span></div>
          </div>
        )}
        {step === 1 && (
          <div className="p-5 sm:p-6">
            <div className="text-[14px] text-muted">Price each wallet paid per token</div>
            <div className="mt-6 flex h-44 items-end gap-3" aria-hidden="true">
              {COMMITS.map(([w, a]) => (
                <div key={w} className="flex flex-1 flex-col items-center gap-2">
                  <span className="font-mono text-[11px] text-muted-2">{a} HYPE</span>
                  <div className="w-full rounded-md bg-surface-2" style={{ height: `${(a / 20) * 110}px` }} />
                  <div className="h-[4px] w-full rounded-full bg-brand shadow-[0_0_12px_var(--color-brand)]" />
                </div>
              ))}
            </div>
            <div className="mt-6 border-t border-line pt-4 font-mono text-[15px] sm:text-[17px]">64 HYPE ÷ 500,000,000 = <span className="text-brand-2">0.000000128 HYPE</span></div>
            <p className="mt-1 text-[13px] text-muted-2">Bigger commitments get more tokens, never a better price.</p>
          </div>
        )}
        {step === 2 && (
          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between"><span className="text-[14px] text-muted">Swap fee after open</span><span className="inline-flex items-center gap-1.5 text-[13px] text-positive"><Lock className="size-3.5" />Liquidity locked</span></div>
            <svg viewBox="0 0 300 120" className="mt-5 h-44 w-full" aria-hidden="true">
              {[0, 1, 2, 3].map((g) => <line key={g} x1="0" x2="300" y1={10 + g * 33} y2={10 + g * 33} stroke="currentColor" className="text-line" strokeWidth="1" />)}
              <path d="M0 14 L240 106 L300 106" fill="none" stroke="var(--color-brand)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
              <circle cx="96" cy="51" r="5" fill="var(--color-brand)" />
            </svg>
            <div className="mt-3 grid grid-cols-3 gap-3 font-mono text-[13px]">
              <div><div className="text-muted-2">At open</div><div className="mt-1 text-[18px]">30%</div></div>
              <div><div className="text-muted-2">Now</div><div className="mt-1 text-[18px] text-brand-2">18.4%</div></div>
              <div><div className="text-muted-2">After 5 min</div><div className="mt-1 text-[18px]">1%</div></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- facts, fairness, creators, faq, close

function Fairness() {
  const { launches, now } = useData();
  const picks = [...launches].sort((a, b) => (b.fairness.devLinkedPct ?? 0) - (a.fairness.devLinkedPct ?? 0)).slice(0, 4);
  return (
    <section id="fairness" className="scroll-mt-16 py-20 sm:py-28 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center">
      <div className={`${WRAP} grid items-start gap-y-10 lg:grid-cols-12 lg:gap-x-6`}>
        <div className="lg:col-span-5">
          <Kicker>Fairness card</Kicker>
          <h2 className="mt-5 text-balance text-[38px] leading-[1.05] tracking-[-0.035em] sm:text-[48px]">Read a launch before you buy it.</h2>
          <p className="mt-5 text-[16px] leading-relaxed text-muted">Every launch carries the same badges: what the dev holds, where the tax goes, how far the price sits from par, and how much supply sits with wallets the dev funded. Red means look closer.</p>
          <Link to="/app" className="press mt-6 inline-flex items-center gap-1.5 text-[15px] text-fg underline decoration-line-strong underline-offset-4 hover:decoration-brand">See every launch <ArrowRight className="size-4" /></Link>
        </div>
        <div className="overflow-hidden rounded-[24px] bg-[radial-gradient(70%_80%_at_20%_0%,#3a1d0b_0%,#1a120c_60%,#120f0c_100%)] p-3 ring-1 ring-line sm:p-6 lg:col-span-6 lg:col-start-7">
          <div className="rounded-2xl border border-line-strong bg-bg/95">
            {picks.map((l) => {
              const st = stateAt(l, now);
              return (
                <Link key={l.id} to={`/app/t/${l.id}`} className="lift flex items-center gap-4 border-b border-line px-4 py-4 transition-colors last:border-b-0 hover:bg-surface sm:px-5">
                  <TokenAvatar l={l} now={now} />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-baseline gap-2 truncate"><span className="truncate text-[16px]">{l.name}</span><span className="text-[13px] text-muted-2">{l.symbol}</span></div>
                    <div className="flex flex-wrap gap-1"><SaleBadge l={l} now={now} /><RampBadge l={l} now={now} /><ParBadge l={l} now={now} /><DevLinkedBadge l={l} /><Top10Badge l={l} /><DevBadge l={l} /><TaxBadge l={l} /><LockBadge l={l} /></div>
                  </div>
                  <div className="hidden text-right text-[15px] tabular sm:block">{st === "sale" ? hype(l.committed) : usd(l.mcapUsd)}</div>
                </Link>
              );
            })}
            {picks.length === 0 && <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14 rounded" />)}</div>}
          </div>
        </div>
      </div>
    </section>
  );
}

function Creators() {
  const cols = [
    { who: "For buyers", lead: "No race to win.", points: ["Commit whenever you like in the window; the price is the same.", "The pool opens at the price you paid, behind a fee that makes sniping the open a losing trade.", "If the sale misses its minimum, you get every HYPE back."] },
    { who: "For creators", lead: "A launch people can trust.", points: ["One transaction creates the token, the sale and its rules, and none of them can change later.", "Your allocation vests in public, and the tax split you choose is shown on every page.", "Liquidity is locked by the contract itself, so nobody has to take your word for it."] },
  ];
  return (
    <section id="creators" className="scroll-mt-16 border-t border-line/70 bg-surface/60 py-20 sm:py-28 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center">
      <div className={`${WRAP} grid gap-14 md:grid-cols-2 md:gap-x-6`}>
        {cols.map((c) => (
          <div key={c.who}>
            <Kicker>{c.who}</Kicker>
            <h3 className="mt-5 text-[34px] leading-[1.08] tracking-[-0.03em] sm:text-[40px]">{c.lead}</h3>
            <ul className="mt-7 space-y-4">
              {c.points.map((p) => <li key={p} className="flex gap-3 text-[16px] leading-relaxed text-muted"><span className="level mt-[9px] w-3 shrink-0" aria-hidden="true" />{p}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

const FAQ: [string, string][] = [
  ["Why not a bonding curve?", "On a curve, the first buyer gets the lowest price, so launches turn into a speed race that bots win. A sale with one clearing price removes the reason to be first."],
  ["Can't a sniper just buy the moment the pool opens?", "They can, but the hook charges a 30% fee at open that falls to the tax rate over the ramp. Buying in the first block costs far more than waiting a few minutes."],
  ["What does “× par” mean?", "Par is the price everyone paid in the sale. 2× par means the token now trades at twice that price; under 1× means below it."],
  ["What stops the dev from buying their own sale with other wallets?", "Nothing on-chain, which is why commitments are public. The indexer traces who funded every committer and flags wallets tied to the dev, including tokens moved to fresh wallets later."],
  ["Who holds the money during the sale?", "The launch contract itself. Finalize pairs part of the raise into the pool and pays the rest to the creator's treasury; refunds and tokens are claimed straight from the contract."],
  ["Is Par audited?", "Not yet. The contracts are tested, fuzzed and checked on a fork of Elysium mainnet, and an external audit comes before mainnet."],
];

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-16 py-20 sm:py-28 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center">
      <div className={`${WRAP} grid items-start gap-y-10 lg:grid-cols-12 lg:gap-x-6`}>
        <div className="lg:col-span-5">
          <Kicker>FAQ</Kicker>
          <h2 className="mt-5 text-balance text-[38px] leading-[1.05] tracking-[-0.035em] sm:text-[48px]">Questions people ask first.</h2>
        </div>
        <div className="border-t border-line lg:col-span-6 lg:col-start-7">
          {FAQ.map(([q, a], i) => (
            <div key={q} className="border-b border-line">
              <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="press flex min-h-[64px] w-full items-center justify-between gap-4 py-4 text-left text-[17px]">
                {q}<ChevronDown className={`size-5 shrink-0 text-muted transition-transform duration-300 ${open === i ? "rotate-180 text-brand" : ""}`} />
              </button>
              <div className="grid transition-[grid-template-rows] duration-300 ease-[var(--ease-out-quart)]" style={{ gridTemplateRows: open === i ? "1fr" : "0fr" }}>
                <div className="overflow-hidden"><p className="max-w-[680px] pb-6 text-[16px] leading-relaxed text-muted">{a}</p></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="relative overflow-hidden border-t border-line/70 flex min-h-[calc(100svh-4rem)] items-center">
      <div aria-hidden="true" data-layer="ground" className="pointer-events-none absolute inset-x-0 bottom-0 h-[60%] bg-[radial-gradient(60%_100%_at_50%_100%,rgb(255_106_26/0.22),transparent_70%)]" />
      <div className={`${WRAP} relative py-24 sm:py-32`}>
        <h2 className="max-w-[900px] text-balance text-[52px] leading-[0.98] tracking-[-0.045em] sm:text-[96px]">Every buyer pays <span className="text-brand">par.</span></h2>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link to="/app" className="btn-brand press inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15.5px] font-medium max-sm:w-full max-sm:justify-center">Open the app <ArrowRight className="size-4" /></Link>
          <Link to="/app/launch" className="press inline-flex h-12 items-center gap-2 rounded-full border border-line-strong px-6 text-[15.5px] hover:border-fg/40 max-sm:w-full max-sm:justify-center"><Rocket className="size-4" />Launch a token</Link>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const built: [ReactNode, string][] = [[<ElysiumLogo size={16} />, "Elysium"], [<UniswapLogo size={16} />, "Uniswap v4"], [<HypeLogo size={16} />, "HYPE"]];
  return (
    <footer className="closing pb-safe relative z-[1] border-t border-line/70">
      <div className={`${WRAP} grid gap-10 py-12 md:grid-cols-12 md:gap-x-6`}>
        <div className="md:col-span-6">
          <span className="inline-flex items-center gap-2.5"><ParMark size={26} /><span className="display text-[18px] tracking-[-0.02em]">Par</span></span>
          <p className="mt-3 max-w-[340px] text-[14.5px] leading-relaxed text-muted-2">Fair launches on Elysium. One clearing price, a fee ramp at open, locked liquidity, and the dev's wallets in view.</p>
        </div>
        <div className="grid grid-cols-2 gap-6 md:col-span-6 md:col-start-7">
        <div>
          <div className="text-[14px] text-muted">Pad</div>
          <ul className="mt-3 space-y-1 text-[14.5px]">
            {[["/app", "Launches"], ["/app/launch", "Launch a token"], ["/app/claims", "Claims"], ["/app/guide", "Guide"]].map(([to, l]) => <li key={to}><Link to={to} className="inline-flex min-h-[44px] items-center text-muted-2 hover:text-fg">{l}</Link></li>)}
          </ul>
        </div>
        <div>
          <div className="text-[14px] text-muted">Built on</div>
          <ul className="mt-3 space-y-3 text-[14.5px] text-muted-2">
            {built.map(([icon, l]) => <li key={l} className="flex items-center gap-2">{icon}{l}</li>)}
          </ul>
        </div>
        </div>
      </div>
    </footer>
  );
}
