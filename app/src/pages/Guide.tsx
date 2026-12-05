import { ArrowRight, ArrowUpRight, ChefHat, Lock, Percent } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Frame, Headline } from "../components/Frame";
import { EqualPrice, LinkedWallets, RampDown } from "../components/icons";

export const STEPS: { title: string; icon: ReactNode; body: string; chain: string; proof: string }[] = [
  { title: "Commit during the window", icon: <EqualPrice />, body: "Anyone sends HYPE to the launch contract while the sale is open, whether it runs 5 minutes or a day. Arriving first gets you nothing: everyone settles at one price when the window closes.", chain: "Public: who committed and how much. That's the point: the dev's own wallets are visible too.", proof: "one-price" },
  { title: "One clearing price", icon: <EqualPrice />, body: "At close, the price is the raise divided by the tokens for sale. If there's a cap and the sale goes over it, everyone is filled pro rata and refunded the rest. Below the minimum, everyone gets a full refund and the supply is burned.", chain: "One finalize transaction that anyone can send. If the pool can't open, it falls back to refunds rather than locking funds.", proof: "refunds" },
  { title: "The pool opens behind a fee ramp", icon: <RampDown />, body: "Finalize opens a Uniswap v4 pool at exactly the clearing price. Par's hook starts the swap fee high, 30% by default, and lowers it to the tax rate over a few minutes, so buying the first block after open costs more than it earns.", chain: "Public: the pool, its hook, and the fee at every block.", proof: "fee-ramp" },
  { title: "Liquidity is locked for good", icon: <Lock />, body: "Part of the raise is paired with reserved tokens in a full-range position owned by the launch contract, which has no function to remove it. Reserved tokens not needed at the clearing price are burned.", chain: "Public: the position and its owner, a contract with no exit.", proof: "locked-liquidity" },
  { title: "Tax goes where the creator said", icon: <Percent />, body: "After the ramp, LP fees are the token's tax. The creator fixes the split at launch: burn, buyback, community or team. Any share going to the creator is labelled Team on every page.", chain: "Public: the split, fixed at creation. Anyone can trigger a payout.", proof: "public-tax" },
  { title: "The dev's wallets stay in view", icon: <LinkedWallets />, body: "The creator's allocation vests in public. Par's indexer follows who funded every early buyer and where tokens move, and flags wallets tied to the dev, including bags moved to fresh wallets, and any sale they make.", chain: "Off-chain analysis of public data that anyone can re-run from the same chain.", proof: "dev-share" },
];

export default function Guide() {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-12">
      <header className="rise grid gap-6 md:grid-cols-12 md:items-end">
        <div className="md:col-span-7">
          <span className="label inline-flex h-6 items-center rounded-full border border-line-strong px-2.5">How it works</span>
          <Headline lead="Six rules," rest="all of them on-chain but one." className="mt-4 text-[38px] leading-[1.05] sm:text-[56px]" />
        </div>
        <p className="text-[15px] leading-relaxed text-muted md:col-span-5"><span className="text-fg">The short version:</span> buyers can't be sniped, because the sale has one price and the open has a fee ramp. Devs can't hide, because their allocation, their tax and their wallets are all shown.</p>
      </header>

      <Frame as="section" className="mt-12 bg-bg/50">
        <ol>
          {STEPS.map((s, i) => (
            <li key={s.title} style={{ "--i": i } as React.CSSProperties} className="rise relative grid gap-5 border-b border-line px-5 py-10 last:border-b-0 sm:px-10 md:grid-cols-12">
              <div className="md:col-span-5">
                <span className="grid size-9 place-items-center border border-line-strong font-mono text-[12px] text-muted">{String(i + 1).padStart(2, "0")}</span>
                <h2 className="mt-4 flex items-center gap-2.5 text-[24px] tracking-[-0.02em]"><span className="text-brand [&>svg]:size-5">{s.icon}</span>{s.title}</h2>
              </div>
              <div className="md:col-span-7">
                <p className="text-[15.5px] leading-relaxed text-muted">{s.body}</p>
                <p className="mt-4 border-l-2 border-brand/70 pl-3.5 text-[13px] text-muted-2"><span className="text-fg">On chain.</span> {s.chain}</p>
                <Link to={`/app/verify#${s.proof}`} className="press mt-3 inline-flex h-8 items-center gap-1 text-[13px] text-muted hover:text-fg">See the code and tests <ArrowUpRight className="size-3.5" /></Link>
              </div>
            </li>
          ))}
        </ol>
      </Frame>

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <Link to="/app/launch" className="btn-brand press inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14px] font-medium">Launch a token <ArrowRight className="size-4" /></Link>
        <Link to="/app" className="press inline-flex h-11 items-center rounded-full border border-line-strong px-5 text-[14px] text-muted hover:text-fg">Browse launches</Link>
        <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-2"><ChefHat className="size-4" />Creators: settings are final once you launch.</span>
      </div>
    </div>
  );
}
