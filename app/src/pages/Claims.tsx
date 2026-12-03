import { ArrowRight, Check, Hourglass, Ticket, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatEther, type Address } from "viem";
import { TokenAvatar } from "../components/Badges";
import { Frame, Headline } from "../components/Frame";
import { launchAbi } from "../chain/abi";
import * as tx from "../chain/tx";
import { publicClient, useWallet } from "../chain/wallet";
import { useData } from "../data/store";
import { stateAt, type Launch } from "../data/types";
import { countdown, hype, num } from "../lib/format";

type Pos = { l: Launch; committed: number; claimed: boolean };

export default function Claims() {
  const { address, client, openPicker, ensureChain } = useWallet();
  const { launches, now, sample, refresh } = useData();
  const [rows, setRows] = useState<Pos[] | null>(null);
  const [busy, setBusy] = useState<string>();
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!address || sample) { setRows(null); return; }
    let live = true;
    Promise.all(launches.map(async (l) => {
      const [c, cl] = await Promise.all([
        publicClient.readContract({ address: l.id as Address, abi: launchAbi, functionName: "committed", args: [address] }),
        publicClient.readContract({ address: l.id as Address, abi: launchAbi, functionName: "claimed", args: [address] }),
      ]);
      return { l, committed: Number(formatEther(c)), claimed: cl };
    })).then((r) => live && setRows(r.filter((x) => x.committed > 0))).catch(() => live && setRows([]));
    return () => { live = false; };
  }, [address, launches, sample, tick]);

  const doClaim = async (l: Launch) => {
    setBusy(l.id); setMsg(undefined);
    try { await ensureChain(); await tx.claim(client!, l.id as Address); setMsg({ ok: true, text: `Claimed from ${l.name}.` }); setTick((t) => t + 1); await refresh(); }
    catch (e) { setMsg({ ok: false, text: tx.errorMessage(e) }); }
    finally { setBusy(undefined); }
  };

  return (
    <div className="mx-auto w-full max-w-[920px] px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-12">
      <header className="rise">
        <span className="label inline-flex h-6 items-center rounded-full border border-line-strong px-2.5">Claims</span>
        <Headline lead="Your sales," rest="and what you can claim." className="mt-4 text-[38px] leading-[1.05] sm:text-[52px]" />
        <p className="mt-4 max-w-[600px] text-[15px] leading-relaxed text-muted">Every sale you committed to. Tokens, and any refund from an oversubscribed sale, become claimable when the fee ramp ends. A failed sale refunds you in full.</p>
      </header>

      <div className="mt-10">
        {!address ? (
          <Empty icon={<Wallet className="size-6" />} title="Connect a wallet to see your commitments" action={<button onClick={openPicker} className="btn-brand press h-11 rounded-full px-5 text-[14px] font-medium">Connect wallet</button>} />
        ) : sample ? (
          <Empty icon={<Ticket className="size-6" />} title="No Par sales on this network yet" body="Sample coins can't be committed to, so there's nothing to claim. Your claims appear here once Par is live." action={<Link to="/app" className="press inline-flex items-center gap-1.5 text-[14px] text-fg hover:underline">Browse launches <ArrowRight className="size-4" /></Link>} />
        ) : rows === null ? (
          <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="skeleton h-20 rounded" />)}</div>
        ) : rows.length === 0 ? (
          <Empty icon={<Ticket className="size-6" />} title="You haven't committed to any sale" body="Sales in progress are under Sale ending on the Launches page." action={<Link to="/app" className="press inline-flex items-center gap-1.5 text-[14px] text-fg hover:underline">Browse launches <ArrowRight className="size-4" /></Link>} />
        ) : (
          <Frame className="bg-bg/60">
            <ul className="divide-y divide-line">
              {rows.map(({ l, committed, claimed }, i) => {
                const st = stateAt(l, now);
                const saleClosed = st !== "sale";
                const canClaim = !claimed && (l.state === "failed" || (l.state === "live" && st === "live"));
                const saleSupply = (l.totalSupply * l.fairness.saleShareBps) / 10000;
                const tokens = l.state === "live" && l.committed ? (committed / l.committed) * saleSupply : 0;
                const refund = l.state === "failed" ? committed : l.state === "live" && l.accepted < l.committed ? committed * (1 - l.accepted / l.committed) : 0;
                return (
                  <li key={l.id} style={{ "--i": i } as React.CSSProperties} className="rise flex flex-wrap items-center gap-4 p-4 sm:p-5">
                    <Link to={`/app/t/${l.id}`} className="flex min-w-0 flex-1 items-center gap-3"><TokenAvatar l={l} size={44} now={now} /><span className="min-w-0"><span className="block truncate text-[16px]">{l.name}</span><span className="text-[13px] text-muted-2">{hype(committed)} committed</span></span></Link>
                    <div className="text-right text-[13.5px]">
                      {claimed ? <span className="inline-flex items-center gap-1.5 text-positive"><Check className="size-4" />Claimed</span>
                        : l.state === "failed" ? <span className="text-negative">Refund {hype(refund)}</span>
                        : !saleClosed ? <span className="inline-flex items-center gap-1.5 text-brand"><Hourglass className="size-3.5" />Sale ends in {countdown((l.saleEnd - now) / 1000)}</span>
                        : l.state === "sale" ? <span className="text-muted">Waiting for someone to finalize</span>
                        : st === "ramp" ? <span className="text-muted">Claimable in {countdown((l.openTime! + l.rampDuration * 1000 - now) / 1000)}</span>
                        : <span>{num(tokens)} {l.symbol}{refund > 0.000001 ? ` + ${hype(refund)} refund` : ""}</span>}
                    </div>
                    {canClaim && <button disabled={busy === l.id} onClick={() => doClaim(l)} className="btn-brand press h-10 rounded-full px-5 text-[14px] font-medium disabled:opacity-50">{busy === l.id ? "Confirm…" : l.state === "failed" ? "Claim refund" : "Claim"}</button>}
                  </li>
                );
              })}
            </ul>
          </Frame>
        )}
        {msg && <p role="status" className={`pop mt-4 text-[14px] ${msg.ok ? "text-positive" : "text-negative"}`}>{msg.text}</p>}
      </div>
    </div>
  );
}

function Empty({ icon, title, body, action }: { icon: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <Frame className="rise bg-bg/60 px-6 py-12 text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-full border border-line-strong text-muted">{icon}</div>
      <h2 className="mt-4 text-[18px]">{title}</h2>
      {body && <p className="mx-auto mt-2 max-w-[420px] text-[14px] leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </Frame>
  );
}
