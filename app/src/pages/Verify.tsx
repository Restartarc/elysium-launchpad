import { ArrowUpRight, Check, CircleDashed, FileCode2, FlaskConical, Minus, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { getAddress, isAddressEqual, parseAbi, type Address } from "viem";
import { Frame, Headline } from "../components/Frame";
import { CHAIN, EXPLORER_URL, FACTORY, SOURCE_URL, UNISWAP_POOL_MANAGER, explorerAddress } from "../chain/config";
import { publicClient } from "../chain/wallet";
import { short } from "../lib/format";

const P = __PROOF__;

const factoryRead = parseAbi([
  "function hook() view returns (address)",
  "function poolManager() view returns (address)",
  "function launchCount() view returns (uint256)",
]);
const hookRead = parseAbi([
  "function factory() view returns (address)",
  "function owner() view returns (address)",
  "function poolManager() view returns (address)",
]);

// Uniswap v4 encodes a hook's callbacks in the low 14 bits of its address.
const HOOK_FLAGS = (1n << 13n) | (1n << 11n) | (1n << 7n); // beforeInitialize, beforeAddLiquidity, beforeSwap
const ALL_HOOK_MASK = (1n << 14n) - 1n;

type State = "ok" | "fail" | "wait" | "na";
type Row = { label: string; state: State; detail: ReactNode };

const sourceLink = (file: string, from?: number, to?: number) =>
  SOURCE_URL ? `${SOURCE_URL}/blob/${P.commit}/${file}${from ? `#L${from}${to && to !== from ? `-L${to}` : ""}` : ""}` : "";

/** Reads the deployment straight from the chain and checks it against what the site says. */
function useChainChecks() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [block, setBlock] = useState<bigint>();
  useEffect(() => {
    let live = true;
    (async () => {
      const out: Row[] = [];
      const pm = getAddress(UNISWAP_POOL_MANAGER);
      const [bn, pmCode] = await Promise.all([publicClient.getBlockNumber().catch(() => undefined), publicClient.getCode({ address: pm }).catch(() => undefined)]);
      if (!live) return;
      setBlock(bn);
      out.push({ label: "Uniswap v4 PoolManager is live on this chain", state: pmCode && pmCode !== "0x" ? "ok" : bn === undefined ? "wait" : "fail", detail: <Addr a={pm} /> });

      if (!FACTORY) {
        for (const label of ["Factory deployed, with code at its address", "Hook address encodes exactly its three callbacks", "Hook and factory point at each other", "Both use Uniswap's PoolManager", "Source verified on the explorer"]) {
          out.push({ label, state: "na", detail: "Runs once Par is deployed." });
        }
        if (live) setRows(out);
        return;
      }

      const factory = getAddress(FACTORY);
      try {
        const [code, hook, fpm, count] = await Promise.all([
          publicClient.getCode({ address: factory }),
          publicClient.readContract({ address: factory, abi: factoryRead, functionName: "hook" }),
          publicClient.readContract({ address: factory, abi: factoryRead, functionName: "poolManager" }),
          publicClient.readContract({ address: factory, abi: factoryRead, functionName: "launchCount" }),
        ]);
        const [hFactory, hpm, owner, hCode] = await Promise.all([
          publicClient.readContract({ address: hook, abi: hookRead, functionName: "factory" }),
          publicClient.readContract({ address: hook, abi: hookRead, functionName: "poolManager" }),
          publicClient.readContract({ address: hook, abi: hookRead, functionName: "owner" }),
          publicClient.getCode({ address: hook }),
        ]);
        const flags = BigInt(hook) & ALL_HOOK_MASK;
        out.push({ label: "Factory deployed, with code at its address", state: code && code !== "0x" ? "ok" : "fail", detail: <><Addr a={factory} /> · {count.toString()} launch{count === 1n ? "" : "es"}</> });
        out.push({ label: "Hook address encodes exactly its three callbacks", state: hCode && hCode !== "0x" && flags === HOOK_FLAGS ? "ok" : "fail", detail: <><Addr a={hook} /> · flags 0x{flags.toString(16)}</> });
        out.push({ label: "Hook and factory point at each other", state: isAddressEqual(hFactory, factory) ? "ok" : "fail", detail: <>hook.factory() = <Addr a={hFactory} /> · setFactory can't be called again (owner <Addr a={owner} />)</> });
        out.push({ label: "Both use Uniswap's PoolManager", state: isAddressEqual(fpm, pm) && isAddressEqual(hpm, pm) ? "ok" : "fail", detail: <>factory and hook → <Addr a={hpm} /></> });
        const src = __SOURCE__;
        const vf = src?.factory ?? null, vh = src?.hook ?? null;
        out.push({
          label: "Source verified on the explorer",
          state: vf && vh ? "ok" : vf === false || vh === false ? "fail" : "wait",
          detail: <>
            factory <a className="text-fg hover:underline" href={`${explorerAddress(factory)}?tab=contract`} target="_blank" rel="noreferrer">{vf ? "verified" : vf === false ? "not verified" : "check"}</a>
            {" · "}hook <a className="text-fg hover:underline" href={`${explorerAddress(hook)}?tab=contract`} target="_blank" rel="noreferrer">{vh ? "verified" : vh === false ? "not verified" : "check"}</a>
            {src && <> · checked when this site was built, {new Date(src.checkedAt).toUTCString().slice(5, 22)} UTC</>}
          </>,
        });
      } catch {
        out.push({ label: "Factory deployed, with code at its address", state: "fail", detail: <>Couldn't read <Addr a={factory} /> from the RPC.</> });
      }
      if (live) setRows(out);
    })();
    return () => { live = false; };
  }, []);
  return { rows, block };
}

const findingsUrl = SOURCE_URL ? `${SOURCE_URL}/blob/${P.commit}/docs/audit/findings.md` : "";

export default function Verify() {
  useEffect(() => { document.title = "Verify Par"; }, []);
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const t = window.setTimeout(() => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start" }), 50);
    return () => window.clearTimeout(t);
  }, [hash]);
  const { rows, block } = useChainChecks();
  const deployed = !!FACTORY;
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-12">
      <header className="rise grid gap-6 md:grid-cols-12 md:items-end">
        <div className="md:col-span-7">
          <span className="label inline-flex h-6 items-center rounded-full border border-line-strong px-2.5">Verify</span>
          <Headline lead="Don't take our word for it." rest="Check the code and the chain." className="mt-4 text-[38px] leading-[1.05] sm:text-[56px]" />
        </div>
        <p className="text-[15px] leading-relaxed text-muted md:col-span-5">Every claim Par makes, with the contract lines that enforce it, the tests that prove it, and a way to read it from the chain yourself. Built from commit <span className="font-mono text-fg">{P.commit.slice(0, 7)}</span>.</p>
      </header>

      {/* status */}
      <Frame as="section" className="rise mt-12 grid bg-bg/50 sm:grid-cols-2 lg:grid-cols-4" aria-label="Status">
        <Fact k="Status" v={deployed ? "Deployed" : "Not deployed yet"} sub={deployed ? `On ${CHAIN.name}` : "Contracts are written and tested; mainnet deploy comes after the audit."} tone={deployed ? "ok" : "warn"} />
        <Fact k="Audit" v="Internally audited" sub={<>2 findings, both fixed (F-01 high, I-01 informational). No external audit yet.{findingsUrl && <> <a href={findingsUrl} target="_blank" rel="noreferrer" className="text-fg underline-offset-4 hover:underline">Read the findings</a></>}</>} border />
        <Fact k="Tests" v={`${P.testCount} tests`} sub={`${P.tests.unitAndFuzz} unit and fuzz, ${P.tests.invariant} invariants, ${P.tests.fork} on a mainnet fork. Plus Echidna and Medusa.`} border />
        <Fact k="Build" v={<span className="font-mono text-[17px]">{P.commit.slice(0, 7)}</span>} sub={`${P.compiler}. Uniswap v4-core ${P.deps["v4-core"]}, periphery ${P.deps["v4-periphery"]}.`} border />
      </Frame>

      {/* chain checks */}
      <section className="rise mt-14" aria-labelledby="chain-title" style={{ "--i": 1 } as React.CSSProperties}>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="chain-title" className="text-[24px] tracking-[-0.02em]">Read from the chain</h2>
          <span className="font-mono text-[12.5px] text-muted-2">{CHAIN.name} · chain {CHAIN.id}{block !== undefined ? ` · block ${block.toLocaleString()}` : ""}</span>
        </div>
        <Frame className="bg-bg/50">
          <ul className="divide-y divide-line">
            {(rows ?? [{ label: "Reading the chain…", state: "wait" as State, detail: "" }]).map((r) => (
              <li key={r.label} className="flex items-start gap-3.5 px-4 py-4 sm:px-5">
                <StateIcon s={r.state} />
                <div className="min-w-0">
                  <div className="text-[15px]">{r.label}</div>
                  {r.detail && <div className="mt-1 break-words text-[13px] text-muted">{r.detail}</div>}
                </div>
              </li>
            ))}
          </ul>
        </Frame>
        <p className="mt-3 text-[13px] text-muted-2">These run in your browser against {CHAIN.name} each time the page loads, except the explorer check, which the explorer only answers server-side. Nothing here is typed in by hand.</p>
      </section>

      {/* claims */}
      <section className="mt-16" aria-labelledby="claims-title">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="claims-title" className="text-[24px] tracking-[-0.02em]">Every claim, and its proof</h2>
          {!SOURCE_URL && <span className="text-[13px] text-muted-2">Source repository not public yet: paths and lines refer to commit {P.commit.slice(0, 7)}.</span>}
        </div>
        <ol className="space-y-3">
          {P.claims.map((c, i) => (
            <li key={c.id} id={c.id} style={{ "--i": i } as React.CSSProperties} className="rise scroll-mt-24">
              <Frame className="grid gap-5 bg-bg/50 p-5 sm:p-6 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <a href={`#${c.id}`} className="font-mono text-[12px] text-muted-2 hover:text-fg">#{c.id}</a>
                  <h3 className="mt-1.5 text-[18px] leading-snug tracking-[-0.01em]">{c.claim}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted">{c.how}</p>
                </div>
                <div className="space-y-4 lg:col-span-7">
                  <Evidence icon={<FileCode2 className="size-3.5" />} title="Enforced in">
                    {c.refs.map((r) => <Chip key={r.label} href={sourceLink(r.file, r.from, r.to)} main={r.label} sub={`${r.file}:${r.from}${r.to !== r.from ? `–${r.to}` : ""}`} />)}
                  </Evidence>
                  <Evidence icon={<FlaskConical className="size-3.5" />} title="Proven by">
                    {c.tests.map((t) => <Chip key={t.name} href={sourceLink(t.file, t.line)} main={t.name} sub={`${t.file}:${t.line}`} />)}
                  </Evidence>
                  {c.read && <p className="border-l-2 border-brand/70 pl-3.5 text-[13px] leading-relaxed text-muted"><span className="text-fg">Check it yourself.</span> {c.read}</p>}
                </div>
              </Frame>
            </li>
          ))}
        </ol>
      </section>

      {/* machine readable */}
      <section className="mt-16 grid gap-4 border-t border-line pt-8 text-[14px] text-muted sm:grid-cols-2">
        <p><span className="text-fg">Machine-readable.</span> The same evidence, the deployment and the commit are published as <a href={`${import.meta.env.BASE_URL}par.json`} className="font-mono text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg">/par.json</a> with every build.</p>
        <p><span className="text-fg">What isn't on-chain.</span> Dev-linked wallet and holder-cluster flags come from Par's indexer, which reads the same public chain data. A wrong flag can mislead but can't move funds. <Link to="/app/guide" className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg">How it works</Link></p>
      </section>
    </div>
  );
}

function Fact({ k, v, sub, tone, border }: { k: string; v: ReactNode; sub: ReactNode; tone?: "ok" | "warn"; border?: boolean }) {
  return (
    <div className={`p-5 ${border ? "border-t border-line sm:[&:nth-child(2)]:border-l sm:[&:nth-child(2)]:border-t-0 lg:border-l lg:border-t-0" : ""} ${border ? "sm:[&:nth-child(4)]:border-l" : ""}`}>
      <div className="label">{k}</div>
      <div className={`mt-2 text-[20px] tracking-[-0.02em] ${tone === "ok" ? "text-positive" : tone === "warn" ? "text-warning" : ""}`}>{v}</div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted-2">{sub}</p>
    </div>
  );
}

function StateIcon({ s }: { s: State }) {
  const base = "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full";
  if (s === "ok") return <span className={`${base} bg-positive/15 text-positive`} aria-label="Passes"><Check className="size-3" /></span>;
  if (s === "fail") return <span className={`${base} bg-negative/15 text-negative`} aria-label="Fails"><X className="size-3" /></span>;
  if (s === "na") return <span className={`${base} bg-surface-2 text-muted-2`} aria-label="Not yet"><Minus className="size-3" /></span>;
  return <span className={`${base} text-muted-2`} aria-label="Unknown"><CircleDashed className="size-4" /></span>;
}

function Evidence({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div>
      <div className="label inline-flex items-center gap-1.5">{icon}{title}</div>
      <div className="mt-2 flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Chip({ href, main, sub }: { href: string; main: string; sub: string }) {
  const body = (
    <>
      <span className="min-w-0"><span className="block break-all text-fg">{main}</span><span className="block break-all text-[11px] text-muted-2">{sub}</span></span>
      {href && <ArrowUpRight className="mt-0.5 size-3 shrink-0 text-muted" />}
    </>
  );
  const cls = "inline-flex max-w-full items-start gap-2 rounded-md border border-line bg-surface/60 px-2.5 py-1.5 font-mono text-[12px] leading-snug";
  return href ? <a href={href} target="_blank" rel="noreferrer" className={`${cls} hover:border-line-strong`}>{body}</a> : <span className={cls}>{body}</span>;
}

function Addr({ a }: { a: Address | string }) {
  return EXPLORER_URL
    ? <a href={explorerAddress(a)} target="_blank" rel="noreferrer" className="font-mono text-fg hover:underline">{short(a, 6)}</a>
    : <span className="font-mono">{short(a, 6)}</span>;
}
