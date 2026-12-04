import { ArrowRight, ChevronDown, Menu, Rocket, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ParMark } from "../brand";
import { DevBadge, DevLinkedBadge, LockBadge, ParBadge, RampBadge, SaleBadge, TaxBadge, Top10Badge, TokenAvatar } from "../components/Badges";
import { Joint } from "../components/Frame";
import { ElysiumLogo, HypeLogo, UniswapLogo } from "../components/icons";
import { useData } from "../data/store";
import { stateAt } from "../data/types";
import { hype, usd } from "../lib/format";
import { HowSteps } from "./landing/HowSteps";
import { Prototype } from "./landing/Prototype";

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
const NAV = [["how", "How it works"], ["fairness", "Fairness"], ["creators", "For creators"], ["faq", "FAQ"]] as const;

/** A full-width band inside the framed column, with junctions where its top border meets the column edges. */
function Band({ id, children, className = "", joints = true }: { id?: string; children: ReactNode; className?: string; joints?: boolean }) {
  return (
    <section id={id} className={`relative scroll-mt-16 border-b border-line ${className}`}>
      {joints && <><Joint className="max-sm:hidden" x="left" y="bottom" arms={["down", "up", "right"]} /><Joint className="max-sm:hidden" x="right" y="bottom" arms={["down", "up", "left"]} /></>}
      {children}
    </section>
  );
}

export default function Landing() {
  const [menu, setMenu] = useState(false);
  useEffect(() => { document.title = "Par: fair launches on Elysium"; }, []);
  return (
    <div className="relative z-[1] min-h-svh sm:px-6">
      <div className="relative mx-auto w-full max-w-6xl bg-bg/55 sm:border-x sm:border-line">
        {/* header */}
        <header className="pt-safe sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-md">
          <Joint className="max-sm:hidden" x="left" y="bottom" arms={["down", "up", "right"]} /><Joint className="max-sm:hidden" x="right" y="bottom" arms={["down", "up", "left"]} />
          <div className="relative flex h-16 items-center justify-between gap-4 px-4 sm:px-8">
            <Link to="/" className="flex items-center gap-2.5" aria-label="Par home"><ParMark size={28} /><span className="text-[17px] font-semibold tracking-[-0.02em]">Par</span></Link>
            <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-7 md:flex" aria-label="Sections">
              {NAV.map(([id, label]) => <button key={id} onClick={() => scrollTo(id)} className="press text-[14.5px] text-muted hover:text-fg">{label}</button>)}
            </nav>
            <div className="flex items-center gap-2">
              <Link to="/app" className="press hidden h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-[14px] font-medium text-bg hover:bg-white sm:inline-flex">Open app <ArrowRight className="size-4" /></Link>
              <button onClick={() => setMenu((m) => !m)} className="press grid size-10 place-items-center rounded-full text-muted hover:text-fg md:hidden" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu}>
                {menu ? <X className="size-5" /> : <Menu className="size-5" />}
              </button>
            </div>
          </div>
          {menu && (
            <nav className="fade border-t border-line px-4 pb-4 pt-2 md:hidden" aria-label="Sections">
              {NAV.map(([id, label]) => <button key={id} onClick={() => { setMenu(false); scrollTo(id); }} className="block w-full py-3 text-left text-[16px] text-muted hover:text-fg">{label}</button>)}
              <Link to="/app" className="btn-brand press mt-2 flex h-11 items-center justify-center gap-2 rounded-full text-[15px] font-medium">Open app <ArrowRight className="size-4" /></Link>
            </nav>
          )}
        </header>

        <Hero />
        <Band><Prototype /></Band>
        <Facts />
        <Band id="how"><HowSteps /></Band>
        <Fairness />
        <Creators />
        <Faq />
        <Closing />
        <Footer />
      </div>
    </div>
  );
}

function Hero() {
  return (
    <Band className="overflow-hidden">
      <div aria-hidden="true" className="dots pointer-events-none absolute inset-0" />
      <div className="relative mx-auto max-w-[880px] px-5 pb-14 pt-16 text-center sm:px-8 sm:pb-20 sm:pt-24">
        <span className="rise inline-flex h-7 items-center rounded-full border border-line-strong px-3 text-[11.5px] uppercase tracking-[0.06em] text-muted"><span className="sm:hidden">Fair launches on Elysium</span><span className="max-sm:hidden">A fair-launch pad for Elysium, on Uniswap v4</span></span>
        <h1 className="rise mt-7 text-balance text-[44px] font-normal leading-[1.02] tracking-[-0.045em] sm:text-[76px]" style={{ "--i": 1 } as React.CSSProperties}>
          Launch a coin <span className="text-muted">where every buyer pays the same price in HYPE.</span>
        </h1>
        <p className="rise mx-auto mt-6 max-w-[640px] text-[16.5px] leading-relaxed text-muted sm:text-[18px]" style={{ "--i": 2 } as React.CSSProperties}>
          Commit HYPE during a short sale, claim at one clearing price, and trade on a locked Uniswap pool with the dev's wallets in plain view.
        </p>
        <div className="rise mt-9 flex flex-wrap items-center justify-center gap-3" style={{ "--i": 3 } as React.CSSProperties}>
          <Link to="/app" className="btn-brand press inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium">Open the app <ArrowRight className="size-4" /></Link>
          <Link to="/app/launch" className="press inline-flex h-12 items-center gap-2 rounded-full border border-line-strong px-6 text-[15px] text-fg hover:border-fg/40"><Rocket className="size-4" />Launch a coin</Link>
          <button onClick={() => scrollTo("how")} className="press h-12 px-3 text-[15px] text-muted hover:text-fg">How it works</button>
        </div>
      </div>
    </Band>
  );
}

function Facts() {
  const facts = [
    ["Clearing price", "One per sale", "Committing first or last costs the same."],
    ["Fee at open", "30% → 1%", "Falls over the ramp, then stays at the tax rate."],
    ["Liquidity", "Locked for good", "The launch contract has no way to remove it."],
    ["Network", "Elysium · HYPE", "Pools on Uniswap v4, quoted in native HYPE."],
  ];
  return (
    <Band>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4">
        {facts.map(([k, v, d], i) => (
          <div key={k} className={`relative px-5 py-7 sm:px-8 ${i ? "border-t border-line sm:border-t-0" : ""} ${i % 2 ? "sm:border-l sm:border-line" : ""} ${i >= 2 ? "sm:border-t lg:border-t-0" : ""} ${i === 2 ? "lg:border-l lg:border-line" : ""}`}>
            <div className="label">{k}</div>
            <div className="mt-2 text-[24px] tracking-[-0.02em]">{v}</div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-2">{d}</p>
          </div>
        ))}
      </div>
    </Band>
  );
}

function SectionHead({ eyebrow, lead, rest, aside }: { eyebrow: string; lead: string; rest: string; aside: ReactNode }) {
  return (
    <div className="grid gap-6 px-5 pb-10 pt-16 sm:px-10 md:grid-cols-12 md:items-end md:pt-20">
      <div className="md:col-span-7">
        <span className="inline-flex h-6 items-center rounded-full border border-line-strong px-2.5 text-[11px] uppercase tracking-[0.06em] text-muted">{eyebrow}</span>
        <h2 className="mt-5 text-balance text-[34px] font-normal leading-[1.06] tracking-[-0.035em] sm:text-[48px]">{lead} <span className="text-muted">{rest}</span></h2>
      </div>
      <p className="text-[15px] leading-relaxed text-muted md:col-span-5">{aside}</p>
    </div>
  );
}

function Fairness() {
  const { launches, now } = useData();
  const picks = [...launches].sort((a, b) => (b.fairness.devLinkedPct ?? 0) - (a.fairness.devLinkedPct ?? 0)).slice(0, 4);
  return (
    <Band id="fairness">
      <SectionHead eyebrow="Fairness card" lead="Read a launch" rest="before you buy it." aside="Every launch carries the same badges: what the dev holds, where the tax goes, how far the price sits from par, and how much supply sits with wallets the dev funded. Red means look closer." />
      <div className="px-4 pb-16 sm:px-10">
        <div className="relative border border-line bg-bg/70">
          <Joint x="left" y="top" arms={["up", "left"]} /><Joint x="right" y="top" arms={["up", "right"]} />
          <Joint x="left" y="bottom" arms={["down", "left"]} /><Joint x="right" y="bottom" arms={["down", "right"]} />
          <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5"><span className="label">From the launches board</span><span className="label">Sample data</span></div>
          {picks.length === 0 && <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14 rounded" />)}</div>}
          {picks.map((l) => {
            const st = stateAt(l, now);
            return (
              <Link key={l.id} to={`/app/t/${l.id}`} className="flex items-center gap-4 border-b border-line px-4 py-4 transition-colors last:border-b-0 hover:bg-surface sm:px-5">
                <TokenAvatar l={l} now={now} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-baseline gap-2 truncate"><span className="truncate text-[16px]">{l.name}</span><span className="text-[13px] text-muted-2">{l.symbol}</span></div>
                  <div className="flex flex-wrap gap-1"><SaleBadge l={l} now={now} /><RampBadge l={l} now={now} /><ParBadge l={l} now={now} /><DevLinkedBadge l={l} /><Top10Badge l={l} /><DevBadge l={l} /><TaxBadge l={l} /><LockBadge l={l} /></div>
                </div>
                <div className="hidden text-right text-[15px] tabular sm:block">{st === "sale" ? hype(l.committed) : usd(l.mcapUsd)}</div>
              </Link>
            );
          })}
        </div>
        <Link to="/app" className="press mt-6 inline-flex items-center gap-1.5 text-[14.5px] text-fg hover:underline">See every launch <ArrowRight className="size-4" /></Link>
      </div>
    </Band>
  );
}

function Creators() {
  const cols = [
    { who: "For buyers", lead: "No race to win.", points: ["Commit whenever you like in the window; the price is the same.", "The pool opens at the price you paid, behind a fee that makes sniping the open a losing trade.", "If the sale misses its minimum, you get every HYPE back."] },
    { who: "For creators", lead: "A launch people can trust.", points: ["One transaction creates the token, the sale and its rules, and none of them can change later.", "Your allocation vests in public, and the tax split you choose is shown on every page.", "Liquidity is locked by the contract itself, so nobody has to take your word for it."] },
  ];
  return (
    <Band id="creators">
      <div className="grid md:grid-cols-2">
        {cols.map((c, i) => (
          <div key={c.who} className={`px-5 py-14 sm:px-10 ${i ? "border-t border-line md:border-l md:border-t-0" : ""}`}>
            <span className="label">{c.who}</span>
            <h3 className="mt-4 text-[30px] tracking-[-0.03em]">{c.lead}</h3>
            <ul className="mt-6 space-y-4">
              {c.points.map((p) => <li key={p} className="flex gap-3 text-[15px] leading-relaxed text-muted"><span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-brand" />{p}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </Band>
  );
}

const FAQ: [string, string][] = [
  ["Why not a bonding curve?", "On a curve, the first buyer gets the lowest price, so launches turn into a speed race that bots win. A sale with one clearing price removes the reason to be first."],
  ["Can't a sniper just buy the moment the pool opens?", "They can, but the hook charges a 30% fee at open that falls to the tax rate over the ramp. Buying in the first block costs far more than waiting a few minutes."],
  ["What stops the dev from buying their own sale with other wallets?", "Nothing on-chain, which is why commitments are public. The indexer traces who funded every committer and flags wallets tied to the dev, including tokens moved to fresh wallets later."],
  ["Who holds the money during the sale?", "The launch contract itself. Finalize pairs part of the raise into the pool and pays the rest to the creator's treasury; refunds and tokens are claimed straight from the contract."],
  ["What happens if the sale doesn't reach its minimum?", "Finalize marks it failed, burns the supply, and every committer claims a full refund."],
  ["Is Par audited?", "Not yet. The contracts are tested, fuzzed and checked on a fork of Elysium mainnet, and an external audit comes before mainnet."],
];

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Band id="faq">
      <SectionHead eyebrow="FAQ" lead="Questions" rest="people ask first." aside="Anything else, read the guide in the app: it walks through each rule and what the chain records." />
      <div className="border-t border-line">
        {FAQ.map(([q, a], i) => (
          <div key={q} className="border-b border-line last:border-b-0">
            <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="press flex w-full items-center justify-between gap-4 px-5 py-5 text-left text-[16.5px] sm:px-10">
              {q}<ChevronDown className={`size-5 shrink-0 text-muted transition-transform duration-300 ${open === i ? "rotate-180" : ""}`} />
            </button>
            <div className="grid transition-[grid-template-rows] duration-300 ease-[var(--ease-out-quart)]" style={{ gridTemplateRows: open === i ? "1fr" : "0fr" }}>
              <div className="overflow-hidden"><p className="max-w-[720px] px-5 pb-6 text-[15px] leading-relaxed text-muted sm:px-10">{a}</p></div>
            </div>
          </div>
        ))}
      </div>
    </Band>
  );
}

function Closing() {
  return (
    <Band className="overflow-hidden">
      <div aria-hidden="true" className="glow-line absolute inset-x-10 bottom-0 h-px opacity-70" />
      <div className="relative px-5 py-20 text-center sm:px-10 sm:py-24">
        <h2 className="text-balance text-[40px] font-normal leading-[1.04] tracking-[-0.04em] sm:text-[60px]">Every buyer pays <span className="text-brand">par.</span></h2>
        <p className="mx-auto mt-5 max-w-[520px] text-[16px] leading-relaxed text-muted">Browse the launches, commit to a sale, or start your own.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/app" className="btn-brand press inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium">Open the app <ArrowRight className="size-4" /></Link>
          <Link to="/app/launch" className="press inline-flex h-12 items-center gap-2 rounded-full border border-line-strong px-6 text-[15px] text-fg hover:border-fg/40"><Rocket className="size-4" />Launch a coin</Link>
        </div>
      </div>
    </Band>
  );
}

function Footer() {
  const built: [ReactNode, string][] = [[<ElysiumLogo size={16} />, "Elysium"], [<UniswapLogo size={16} />, "Uniswap v4"], [<HypeLogo size={16} />, "HYPE"]];
  return (
    <footer className="pb-safe relative">
      <div className="grid gap-10 px-5 py-12 sm:px-10 md:grid-cols-12">
        <div className="md:col-span-6">
          <span className="inline-flex items-center gap-2.5"><ParMark size={26} /><span className="text-[16px] font-semibold tracking-[-0.02em]">Par</span></span>
          <p className="mt-3 max-w-[340px] text-[14px] leading-relaxed text-muted-2">Fair launches on Elysium. One clearing price, a fee ramp at open, locked liquidity, and the dev's wallets in view.</p>
        </div>
        <div className="md:col-span-3">
          <span className="label">Pad</span>
          <ul className="mt-3 space-y-2 text-[14px]">
            {[["/app", "Launches"], ["/app/launch", "Launch a coin"], ["/app/claims", "Claims"], ["/app/guide", "Guide"]].map(([to, l]) => <li key={to}><Link to={to} className="text-muted hover:text-fg">{l}</Link></li>)}
          </ul>
        </div>
        <div className="md:col-span-3">
          <span className="label">Built on</span>
          <ul className="mt-3 space-y-2 text-[14px] text-muted">
            {built.map(([icon, l]) => <li key={l} className="flex items-center gap-2">{icon}{l}</li>)}
          </ul>
        </div>
      </div>
    </footer>
  );
}
