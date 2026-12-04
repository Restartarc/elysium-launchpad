import { TokenImage } from "./TokenImage";
import { ChefHat, Clock, Crown, Hourglass, Lock, Percent, TriangleAlert, Users } from "lucide-react";
import type { ReactNode } from "react";
import { feeAt, stateAt, type Launch } from "../data/types";
import { age, countdown, feePct, num, pct } from "../lib/format";
import { EqualPrice, HypeLogo, LinkedWallets, RampDown, UniswapLogo } from "./icons";
import { Tooltip } from "./Tooltip";

export type Tone = "good" | "warn" | "bad" | "neutral" | "brand";
const toneCls: Record<Tone, string> = {
  good: "text-positive border-positive/25 bg-positive/[0.07]",
  warn: "text-warning border-warning/25 bg-warning/[0.07]",
  bad: "text-negative border-negative/30 bg-negative/[0.08]",
  neutral: "text-muted border-line-strong bg-surface",
  brand: "text-brand border-brand/30 bg-brand/[0.08]",
};

/** gmgn-style metric pill: icon + value, colour by how good the number is, tooltip explains it. */
export function Badge({ icon, value, tone = "neutral", tip, label }: { icon: ReactNode; value?: ReactNode; tone?: Tone; tip: ReactNode; label: string }) {
  return (
    <Tooltip content={tip}>
      <span tabIndex={0} aria-label={label} className={`press inline-flex h-[22px] shrink-0 cursor-default items-center gap-1 whitespace-nowrap rounded-md border px-1.5 text-[11.5px] font-medium tabular leading-none ${toneCls[tone]}`}>
        <span className="text-[13px] [&>svg]:size-[13px]">{icon}</span>
        {value !== undefined && <span>{value}</span>}
      </span>
    </Tooltip>
  );
}

const tipTitle = (t: string, body: ReactNode) => (<span className="block"><span className="block font-medium text-fg">{t}</span><span className="block text-muted">{body}</span></span>);

export function DevLinkedBadge({ l }: { l: Launch }) {
  const inSale = stateAt(l, Date.now()) === "sale" || l.state === "sale";
  if (inSale && l.fairness.devLinkedCommitPct !== undefined) {
    const c = l.fairness.devLinkedCommitPct;
    return <Badge label="Dev-linked share of the sale" icon={<LinkedWallets />} value={pct(c)} tone={c >= 5 ? "bad" : c > 0 ? "warn" : "good"}
      tip={tipTitle("Dev-linked commitments", `${l.fairness.devLinkedCommitters ?? 0} of the wallets committing are the dev or funded by the dev within 2 hops. Together they put in ${pct(c)} of the sale.`)} />;
  }
  const v = l.fairness.devLinkedPct;
  if (v === undefined) return null;
  const tone: Tone = v >= 5 ? "bad" : v > 0 ? "warn" : "good";
  return <Badge label="Dev-linked share" icon={<LinkedWallets />} value={pct(v)} tone={tone}
    tip={tipTitle("Dev-linked wallets", `${l.fairness.devLinkedWallets ?? 0} wallet${l.fairness.devLinkedWallets === 1 ? "" : "s"} funded by the dev within 2 hops, or holding tokens moved from one, hold ${pct(v)} of supply.`)} />;
}

export function Top10Badge({ l }: { l: Launch }) {
  const v = l.fairness.top10ClusterPct;
  if (v === undefined) return null;
  const tone: Tone = v >= 50 ? "bad" : v >= 30 ? "warn" : "good";
  return <Badge label="Top 10 holders" icon={<Crown />} value={pct(v, 0)} tone={tone}
    tip={tipTitle("Top 10 holders", `The 10 largest holder clusters own ${pct(v)} of supply. Wallets with a shared funder count as one.`)} />;
}

export function DevBadge({ l }: { l: Launch }) {
  const v = l.fairness.devShareBps / 100;
  return <Badge label="Dev allocation" icon={<ChefHat />} value={pct(v, 0)} tone={v > 10 ? "warn" : "neutral"}
    tip={tipTitle("Dev allocation", `${pct(v, 0)} of supply, locked and vesting to the creator's public wallet over ${Math.round(l.devVesting / 86400)} days after a ${Math.round(l.devCliff / 3600)}h cliff.`)} />;
}

export function TaxBadge({ l }: { l: Launch }) {
  const team = l.fairness.teamTaxBps;
  return <Badge label="Swap tax" icon={<Percent />} value={feePct(l.floorFee)} tone={team ? "warn" : "neutral"}
    tip={tipTitle("Swap tax", team ? `${feePct(l.floorFee)} of every swap goes to the tax table; ${pct(team / 100, 0)} of it goes to the team. Locked at launch.` : `${feePct(l.floorFee)} of every swap goes to the tax table: burn and buyback, nothing to the team. Locked at launch.`)} />;
}

export function LockBadge({ l }: { l: Launch }) {
  if (stateAt(l, Date.now()) === "sale" || l.state === "failed") return null;
  return <Badge label="Liquidity locked" icon={<Lock />} tone="good" tip={tipTitle("Liquidity locked", `${pct(l.fairness.raiseToPoolBps / 100, 0)} of the raise was paired into the pool at the sale price. The position has no removal function.`)} />;
}

export function RampBadge({ l, now }: { l: Launch; now: number }) {
  if (stateAt(l, now) !== "ramp") return null;
  const left = (l.openTime! + l.rampDuration * 1000 - now) / 1000;
  return <Badge label="Fee ramp" icon={<RampDown />} value={feePct(feeAt(l, now))} tone="brand"
    tip={tipTitle("Fee ramp", `Swaps pay a fee that falls from ${feePct(l.startFee)} to ${feePct(l.floorFee)} over ${l.rampDuration / 60} min, so sniping the open doesn't pay. ${countdown(left)} left.`)} />;
}

export function SaleBadge({ l, now }: { l: Launch; now: number }) {
  if (stateAt(l, now) !== "sale") return null;
  return <Badge label="Sale ends in" icon={<Hourglass />} value={countdown((l.saleEnd - now) / 1000)} tone="brand"
    tip={tipTitle("Sale open", `Commit HYPE until the window closes. Everyone pays the same clearing price, whenever they commit. ${num(l.committed)} HYPE committed so far.`)} />;
}

/** Where the token trades relative to par, the one price everyone paid in the sale. */
export function ParBadge({ l, now }: { l: Launch; now: number }) {
  if (!l.parHype || !l.priceHype || stateAt(l, now) === "sale") return null;
  const m = l.priceHype / l.parHype;
  const tone: Tone = m >= 1 ? "good" : m >= 0.8 ? "warn" : "bad";
  return <Badge label="Price against par" icon={<EqualPrice />} value={`${m >= 10 ? m.toFixed(0) : m.toFixed(2)}× par`} tone={tone}
    tip={tipTitle("Price against par", `Par is the ${smallNumTip(l.parHype)} HYPE every buyer paid in the sale. The token now trades at ${m >= 10 ? m.toFixed(0) : m.toFixed(2)}× that.`)} />;
}
const smallNumTip = (n: number) => (n >= 0.01 ? n.toFixed(4) : n.toPrecision(3));

export function UniformBadge() {
  return <Badge label="Uniform price" icon={<EqualPrice />} tone="neutral" tip={tipTitle("Uniform price", "Every buyer in the sale paid the same price, so being first earned nothing.")} />;
}

export function DevSoldBadge({ l }: { l: Launch }) {
  const sells = (l.fairness.flags ?? []).filter((f) => f.kind === "sell");
  if (!sells.length) return null;
  const amt = sells.reduce((s, f) => s + f.amount, 0);
  return <Badge label="Dev sold" icon={<TriangleAlert />} value="Sold" tone="bad"
    tip={tipTitle(sells.some((f) => f.who === "dev") ? "The dev sold" : "Dev-linked wallets sold", `${num(amt)} tokens sold in ${sells.length} sale${sells.length > 1 ? "s" : ""}.`)} />;
}

export function HoldersBadge({ l }: { l: Launch }) {
  if (l.holders === undefined) return null;
  return <Badge label="Holders" icon={<Users />} value={num(l.holders, 1)} tip={tipTitle("Holders", `${l.holders.toLocaleString()} wallets hold this token.`)} />;
}

export function AgeLabel({ ms, now }: { ms: number; now: number }) {
  return (
    <Tooltip content={tipTitle("Created", new Date(ms).toLocaleString())}>
      <span tabIndex={0} className="inline-flex items-center gap-1 text-muted-2 tabular"><Clock className="size-3" />{age(ms, now)}</span>
    </Tooltip>
  );
}

/** Token image with gmgn-style corner chips: pair (HYPE) and where it trades (Uniswap v4) or that it's in sale. */
export function TokenAvatar({ l, size = 44, now }: { l: Launch; size?: number; now: number }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <TokenImage src={l.image} symbol={l.symbol} seed={l.token} className="size-full rounded-[10px] border border-line" />
      <span className="absolute -bottom-1 -right-1"><PairChips l={l} now={now} chip={Math.max(14, Math.round(size * 0.36))} /></span>
    </span>
  );
}

export function PairChips({ l, now, chip = 16 }: { l: Launch; now: number; chip?: number }) {
  const st = stateAt(l, now);
  return (
      <span className="flex items-center rounded-full bg-bg p-[2px] ring-1 ring-line-strong">
        <Tooltip content={tipTitle("HYPE pair", "Quoted and traded against native HYPE on Elysium.")}>
          <span tabIndex={0} aria-label="HYPE pair" className="grid place-items-center rounded-full" style={{ width: chip, height: chip }}><HypeLogo size={chip} /></span>
        </Tooltip>
        {st === "sale" ? (
          <Tooltip content={tipTitle("In sale", "Not trading yet. The pool opens on Uniswap v4 when the sale closes.")}>
            <span tabIndex={0} aria-label="In sale" className="-ml-1 grid place-items-center rounded-full bg-[#2a1608] text-brand ring-1 ring-bg" style={{ width: chip, height: chip }}><Hourglass style={{ width: chip * 0.62, height: chip * 0.62 }} /></span>
          </Tooltip>
        ) : (
          <Tooltip content={tipTitle("Trades on Uniswap v4", "Its pool is a Uniswap v4 pool with the Par fee-ramp hook, liquidity locked.")}>
            <span tabIndex={0} aria-label="Trades on Uniswap v4" className="-ml-1 grid place-items-center rounded-full bg-[#fff1f8] ring-1 ring-bg" style={{ width: chip, height: chip }}><UniswapLogo size={chip * 0.72} /></span>
          </Tooltip>
        )}
      </span>
  );
}
