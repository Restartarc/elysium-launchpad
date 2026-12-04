# Findings, trade-offs and triage

Found by the team while preparing this package (2026-12-04). Severity uses the usual scale
(Critical / High / Medium / Low / Informational).

## Open

### F-01 · High · The pool can receive far less of the raise than `lpShareBps` promises

**Where:** `LaunchFactory._validate` (missing check); `SaleMath.liquidityAmounts`; `FairLaunch.openPool`.

**What happens.** `lpShareBps` (bounded to at least 5,000) is meant to guarantee that at least half the
raise is paired into locked liquidity. The buyer-facing card shows it as `raiseToPoolBps`.
`liquidityAmounts` sizes the token side as `lpHype × saleSupply / accepted`, so the pool opens at the
clearing price. When that's more than the creator reserved for the pool (`lpReserve`), it caps the
tokens at `lpReserve` and shrinks the HYPE side to match. `openPool` then sends everything the pool
didn't use to the treasury. The factory never checks that `lpReserve` is big enough. The condition is
`lpBps >= saleBps × lpShareBps / 10_000`.

**Measured** (`test/AuditProbes.t.sol`):

| Split (sale / pool / dev) | `lpShareBps` | Share of the raise in the pool | Share to the creator's treasury |
|---|---|---|---|
| 85% / 5% / 10% (allowed by the app's create form) | 80% | **5.9%** | **94.1%** |
| 99.99% / 0.01% / 0%, at the minimum raise | 50% | 0.01% | 99.99% |

**Impact.**
- **The creator gets the raise:** they receive almost all of it while buyers are told 50–80% is locked.
- **The pool is thin:** a thin pool lets the creator, or anyone holding tokens, move the price hard
  with little HYPE.
- **Nothing on-chain flags it:** the fairness card reports the configured `lpShareBps`, not what
  reached the pool. Buyers can only spot it by comparing the supply split themselves.

**Fix (proposed, not yet applied).** Reject splits whose pool reserve can't pair the promised share
at the clearing price:

```solidity
// LaunchFactory._validate, after the lpShareBps bound
if (uint256(p.lpBps) * 10_000 < uint256(p.saleBps) * p.lpShareBps) revert InvalidParams("lp reserve too small");
```

With the check in place, `liquidityAmounts` never takes its capping branch except through rounding,
and the pool always receives `acceptedRaise × lpShareBps / 10_000`. The app's create form also has to
apply the same limit to its sliders. With the default 80% share, that means a pool reserve of at least
0.8 × the sale share, so the sale share can be at most about 50% when dev takes 10%.

A regression test should fuzz the factory parameters and assert I-13: HYPE in the pool equals
`acceptedRaise × lpShareBps / 10_000` to within a few wei.

## Probes (measured, no issue found)

### P-01 · `finalize` can't be gas-griefed into the failure path

`finalize` wraps `openPool` in try/catch and fails the sale on any revert, out-of-gas included. Under
EIP-150 the caller keeps 1/64 of the gas for the catch. Forcing a sale that met its minimum into
`Failed` would need a gas limit that's too small for `openPool` but large enough for `_fail` to
finish on the remaining 1/64.

Measured:
- **Gas:** `finalize` costs 505,934 gas on the success path and 90,665 on the failure path.
- **Gas-limit scan:** 1,589 limits from 30k to 4M; none ended `Failed`.
- **Lowest success:** the lowest limit that finalized Live was 490,000.

The attack would need `openPool` to cost more than about 63 × 91k ≈ 5.7M gas, roughly 11 times its
current cost. Any change that makes `openPool` much more expensive should re-run
`test_Probe_FinalizeCannotBeGasGriefedIntoFailure`.

**Optional hardening:** in the catch, revert when the error data is empty (the usual sign of
out-of-gas) instead of failing the sale. The trade-off is that a real empty-data revert from the
PoolManager would then block `finalize` rather than refund.

## Design trade-offs and informational items

| # | Item | Why it is this way | Suggestion |
|---|---|---|---|
| I-01 | `rampDuration = 0` is allowed. Then claims open, and third parties can add liquidity, in the same block the pool opens. The fee in that block is still `startFee`, so a just-in-time LP could capture the snipers' fees, and claimed tokens could seed a fee-free pool at once. | Lets a creator opt out of the ramp. The app only offers 1 to 60 minutes. | Set a minimum ramp (for example 60 s) in the factory, or tie the `beforeAddLiquidity` check to `<=` |
| I-02 | Team-tax labelling only catches the creator's own address and treasury. A third wallet they control can take tax unlabelled. | The chain can't tell who controls an address | Disclosed in the app; the indexer's funding graph flags recipients funded by the creator |
| I-03 | The creator can buy their own sale through sybil wallets | Not preventable on-chain | Commitments are public; the indexer flags wallets linked to the dev by funding or token flow |
| I-04 | No per-wallet cap: one wallet can take most of the sale | Pro-rata allocation; caps are easy to sybil around | Disclosed |
| I-05 | Ramp fees go to the tax table, which can include the team | The ramp makes sniping unprofitable; the fees have to go somewhere, and the creator sets the split in public | Shown on the fairness card |
| I-06 | During the ramp, `collectFees` can pay token fees to tax recipients | Tiny amounts, already taxed | None |
| I-07 | `cfg.dev` is `msg.sender` of `createLaunch`, which can be a contract | Allowed; vesting still goes to that address | The indexer treats it as the dev |
| I-08 | The pull fallback forwards all gas in `withdrawPending`, and `_sendHype` copies return data | Only the recipient's own call is affected. `_sendHype`'s 50k cap limits how much data a recipient can return. | None |

## Static-analysis triage

Slither, with the config in `slither.config.json`, run on 2026-12-04: 38 results.

| Detector | Count | Verdict |
|---|---:|---|
| unchecked-transfer (High) | 6 | False positive. Every call is to the launch's own `LaunchToken`, which returns `true` or reverts. |
| incorrect-equality (Medium) | 2 | False positive. `amount == 0` in `releaseDev` and the `openTime == 0` sentinel in `claimsOpenAt` are intended. |
| reentrancy-no-eth (Medium) | 1 | False positive. `finalize` holds the `nonReentrant` lock across `this.openPool()`, `openPool` accepts only `address(this)`, and the external calls are to the trusted PoolManager. |
| uninitialized-local (Medium) | 1 | False positive. `sum` in `_validate` starts at 0 by design. |
| unused-return (Medium) | 5 | Reviewed. The ignored values are `initialize`'s tick, `settle`'s paid amount, and the second value from `modifyLiquidity` (fees accrued, already included in the caller delta). |
| calls-loop (Low) | 2 | Accepted. At most 4 tax recipients, each push capped at 50k gas. |
| reentrancy-benign / reentrancy-events (Low) | 3 | Covered by the `nonReentrant` lock and by trusting the PoolManager. |
| return-bomb (Low) | 1 | See I-08. |
| timestamp (Low) | 10 | By design: the sale window, ramp, claims and vesting depend on time (see the assumptions in architecture.md). |
| Informational and optimization | 7 | No action. |

Echidna and Medusa, re-run on 2026-12-04, held all 5 SaleMath properties to their configured
limits: Echidna for 100,080 calls and Medusa for 200,000. Neither found a counterexample. Echidna's
optional Slither pre-pass fails under this config, so it fuzzed without the constants Slither would
have suggested; Medusa doesn't use that pass. They exercise SaleMath alone, not the factory bounds, which is why they
couldn't catch F-01.
