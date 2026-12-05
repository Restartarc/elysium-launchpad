// Builds the evidence behind every claim Par makes: which contract lines enforce it and which tests prove it.
// Runs at build time, reading the Solidity sources next to the app, so line numbers and the commit always
// match the code that was built. The app gets it as __PROOF__, and the build also writes it to /par.json.

import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");

type Ref = { file: string; from: number; to: number; label: string };
type Test = { file: string; name: string; line: number };
export type Claim = { id: string; claim: string; how: string; refs: Ref[]; tests: Test[]; read?: string };
export type Proof = { commit: string; builtAt: string; compiler: string; deps: Record<string, string>; claims: Claim[]; testCount: number; tests: { unitAndFuzz: number; invariant: number; fork: number } };

const src = (file: string) => {
  const p = resolve(ROOT, file);
  return existsSync(p) ? readFileSync(p, "utf8").split("\n") : [];
};

/** The lines of the first declaration matching `start`, through its closing brace (or just that line). */
function locate(file: string, start: RegExp, label: string, whole = true): Ref | null {
  const lines = src(file);
  const i = lines.findIndex((l) => start.test(l));
  if (i < 0) return null;
  let j = i;
  if (whole) {
    let depth = 0, opened = false;
    for (j = i; j < lines.length; j++) {
      const code = lines[j].replace(/\/\/.*$/, "");
      if (!opened && /;\s*$/.test(code) && !code.includes("{")) break; // a one-line declaration
      depth += (code.match(/{/g) ?? []).length - (code.match(/}/g) ?? []).length;
      if (code.includes("{")) opened = true;
      if (opened && depth <= 0) break;
    }
  }
  return { file, from: i + 1, to: j + 1, label };
}

function test(file: string, name: string): Test | null {
  const i = src(file).findIndex((l) => l.includes(`function ${name}(`));
  return i < 0 ? null : { file, name, line: i + 1 };
}

const F = "src/FairLaunch.sol", H = "src/FeeRampHook.sol", L = "src/LaunchFactory.sol", T = "src/LaunchToken.sol", M = "src/libraries/SaleMath.sol";
const UNIT = "test/FairLaunch.t.sol", INV = "test/Invariant.t.sol", FORK = "test/ForkMainnet.t.sol", PROBE = "test/AuditProbes.t.sol";

const CLAIMS: { id: string; claim: string; how: string; refs: [string, RegExp, string, boolean?][]; tests: [string, string][]; read?: string }[] = [
  {
    id: "one-price",
    claim: "Everyone in a sale pays the same price per token.",
    how: "Tokens are split pro rata by commitment, so price = accepted raise ÷ tokens for sale for every wallet. Commit order is never read.",
    refs: [[M, /function tokensFor\(/, "SaleMath.tokensFor"], [M, /function refundFor\(/, "SaleMath.refundFor"], [F, /function claim\(\)/, "FairLaunch.claim"]],
    tests: [[UNIT, "test_HappyPath_UniformPriceAndLockedPool"], [UNIT, "testFuzz_SettlementSolventAndUniform"], [UNIT, "test_Oversubscribed_ProRataRefunds"]],
    read: "Every launch emits Committed(buyer, amount); recompute anyone's tokens as saleSupply × committed ÷ totalCommitted.",
  },
  {
    id: "fee-ramp",
    claim: "The swap fee starts high at open and falls to the tax rate.",
    how: "The Uniswap v4 hook overrides the LP fee on every swap, linearly from startFee to floorFee over rampDuration.",
    refs: [[H, /function currentFee\(/, "FeeRampHook.currentFee"], [H, /function beforeSwap\(/, "FeeRampHook.beforeSwap"]],
    tests: [[UNIT, "test_FeeRamp_DecaysLinearlyToFloor"], [UNIT, "test_BuyingAtOpenPaysTheRamp"], [FORK, "test_Fork_FullLifecycleOnRealPoolManager"]],
    read: "Call currentFee(poolId) on the hook at any moment.",
  },
  {
    id: "no-snipe-window",
    claim: "Nobody can trade sale tokens or add rival liquidity during the ramp.",
    how: "Claims open only after the ramp, and the hook rejects liquidity from anyone but the launch until it ends. The factory requires a ramp of at least one minute, so the window always exists.",
    refs: [[F, /function claimsOpenAt\(/, "FairLaunch.claimsOpenAt"], [H, /function beforeAddLiquidity\(/, "FeeRampHook.beforeAddLiquidity"], [L, /function _validate\(/, "LaunchFactory._validate"]],
    tests: [[UNIT, "test_ClaimsLockedUntilRampEnds"], [UNIT, "test_ThirdPartyLiquidityBlockedDuringRamp"], [PROBE, "test_I01_RejectsZeroRamp"], [PROBE, "test_I01_MinimumRampBoundary"]],
  },
  {
    id: "locked-liquidity",
    claim: "Pool liquidity is locked for good.",
    how: "The launch contract owns the position and has no function that removes liquidity.",
    refs: [[F, /function openPool\(\)/, "FairLaunch.openPool"], [F, /function unlockCallback\(/, "FairLaunch.unlockCallback"]],
    tests: [[INV, "invariant_SupplyFixedAndLiquidityLocked"], [UNIT, "test_HappyPath_UniformPriceAndLockedPool"]],
    read: "Search the verified FairLaunch source: no call removes liquidity.",
  },
  {
    id: "pool-share",
    claim: "At least half the raise goes into the locked pool, and the pool always gets the share it promises.",
    how: "The factory bounds lpShareBps to 50–100% and rejects any supply split whose pool reserve can't pair that share (audit finding F-01, fixed).",
    refs: [[L, /p\.lpShareBps < MIN_LP_SHARE_BPS/, "LaunchFactory: 50–100% bound", false], [L, /lp reserve too small/, "LaunchFactory: pool reserve check (F-01)", false], [M, /function liquidityAmounts\(/, "SaleMath.liquidityAmounts"]],
    tests: [[PROBE, "testFuzz_F01_PoolGetsConfiguredShare"], [PROBE, "test_F01_BoundarySplitIsAllowed"], [PROBE, "test_F01_RejectsSplitThatCannotPairPromisedShare"]],
    read: "fairnessCard() on any launch returns raiseToPoolBps.",
  },
  {
    id: "dev-share",
    claim: "The dev gets at most 20% of supply, vested in public.",
    how: "MAX_DEV_BPS caps the allocation; it vests linearly after the ramp and a cliff, and only to the creator's public address.",
    refs: [[L, /MAX_DEV_BPS =/, "LaunchFactory.MAX_DEV_BPS", false], [F, /function devVested\(/, "FairLaunch.devVested"], [F, /function releaseDev\(/, "FairLaunch.releaseDev"]],
    tests: [[UNIT, "test_DevVesting"], [UNIT, "test_Factory_RejectsBadParams"]],
    read: "fairnessCard() returns devShareBps; devVested(timestamp) shows the schedule.",
  },
  {
    id: "fixed-supply",
    claim: "The token can't be minted, paused, taxed on transfer or blacklisted.",
    how: "LaunchToken mints its whole supply once in the constructor and has no owner and no admin functions.",
    refs: [[T, /contract LaunchToken/, "LaunchToken"]],
    tests: [[INV, "invariant_SupplyFixedAndLiquidityLocked"]],
    read: "totalSupply() never changes; the verified source has no mint, pause or owner.",
  },
  {
    id: "public-tax",
    claim: "Where the swap tax goes is fixed at launch, and team tax must be labelled.",
    how: "Up to 4 recipients set at creation. Tax to the creator's own wallet or treasury is rejected unless marked as team.",
    refs: [[L, /bool ownAddress =/, "LaunchFactory: team-tax label", false], [F, /function collectFees\(/, "FairLaunch.collectFees"]],
    tests: [[UNIT, "test_Factory_TeamTaxMustBeLabelled"], [UNIT, "test_CollectFees_SplitsByTaxTable"]],
    read: "taxRecipients() on any launch.",
  },
  {
    id: "refunds",
    claim: "If a sale misses its minimum, everyone gets every HYPE back.",
    how: "finalize marks the sale Failed and burns the supply; claim then returns each commitment in full.",
    refs: [[F, /function _fail\(\)/, "FairLaunch._fail"], [F, /function finalize\(\)/, "FairLaunch.finalize"]],
    tests: [[UNIT, "test_FailedSale_FullRefundsAndSupplyBurned"], [PROBE, "test_Probe_FinalizeCannotBeGasGriefedIntoFailure"]],
  },
  {
    id: "no-admin",
    claim: "No one can change the rules after deployment.",
    how: "The factory has no owner or setters. The hook's owner can set the factory exactly once, which the deploy script does.",
    refs: [[L, /contract LaunchFactory/, "LaunchFactory (no owner)", false], [H, /function setFactory\(/, "FeeRampHook.setFactory"]],
    tests: [[FORK, "test_Fork_StrangerCannotInitializeWithHook"], [UNIT, "test_OnlyRegisteredLaunchCanInitializeWithHook"]],
  },
  {
    id: "metadata",
    claim: "A coin's name, image and links can't be swapped after people buy.",
    how: "Metadata is emitted once in an event at creation and never stored, so there is nothing to update.",
    refs: [[L, /event LaunchMetadata/, "LaunchFactory.LaunchMetadata", false]],
    tests: [[UNIT, "test_Factory_EmitsMetadataOnce"]],
  },
];

function git(cmd: string) {
  try { return execSync(`git ${cmd}`, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return ""; }
}

export function buildProof(): Proof {
  const claims = CLAIMS.map((c) => ({
    id: c.id, claim: c.claim, how: c.how, read: c.read,
    refs: c.refs.map(([f, re, label, whole]) => locate(f, re, label, whole ?? true)).filter((r): r is Ref => !!r),
    tests: c.tests.map(([f, n]) => test(f, n)).filter((t): t is Test => !!t),
  }));
  const count = (f: string, re: RegExp) => src(f).filter((l) => re.test(l)).length;
  const tests = {
    unitAndFuzz: count(UNIT, /function test\w*\(/) + count(PROBE, /function test\w*\(/),
    invariant: count(INV, /function invariant\w*\(/),
    fork: count(FORK, /function test\w*\(/),
  };
  const testCount = tests.unitAndFuzz + tests.invariant + tests.fork;
  const sub = (p: string) => git(`-C ${p} rev-parse --short HEAD`);
  return {
    commit: git("rev-parse HEAD"),
    builtAt: new Date().toISOString(),
    compiler: "solc 0.8.26, optimizer 200 runs, EVM cancun",
    deps: { "v4-core": sub("lib/v4-periphery/lib/v4-core"), "v4-periphery": sub("lib/v4-periphery") },
    claims,
    testCount,
    tests,
  };
}

export type SourceStatus = { checkedAt: string; factory: boolean | null; hook: boolean | null; hookAddress: string | null };

/** Whether the deployed factory and hook have verified source on the explorer. The explorer's API sends no
 *  CORS headers, so a browser can't ask it; the build does, once the factory address is known. */
export async function sourceStatus(env: Record<string, string>): Promise<SourceStatus | null> {
  const factory = env.VITE_FACTORY;
  if (!factory) return null;
  const rpc = env.VITE_RPC_URL || "https://rpc.elysium.kinetiq.xyz";
  const explorer = env.VITE_EXPLORER_API || "https://elysium.kinetiq.xyz/api";
  const out: SourceStatus = { checkedAt: new Date().toISOString(), factory: null, hook: null, hookAddress: null };
  try {
    const r = await fetch(rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: factory, data: "0x7f5a7c7b" }, "latest"] }) });
    const { result } = (await r.json()) as { result?: string };
    if (typeof result === "string" && result.length >= 66) out.hookAddress = "0x" + result.slice(-40);
  } catch { /* leave unknown */ }
  const verified = async (addr: string | null) => {
    if (!addr) return null;
    try {
      const r = await fetch(`${explorer}?module=contract&action=getsourcecode&address=${addr}`);
      const j = (await r.json()) as { result?: { SourceCode?: string }[] };
      return !!j?.result?.[0]?.SourceCode;
    } catch { return null; }
  };
  [out.factory, out.hook] = await Promise.all([verified(factory), verified(out.hookAddress)]);
  return out;
}
