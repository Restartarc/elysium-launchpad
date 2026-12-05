# Findings, trade-offs and triage

Found by the team while preparing this package (2026-12-04). Severity uses the usual scale
(Critical / High / Medium / Low / Informational).

## Fixed

### F-01 · High · The pool could receive far less of the raise than `lpShareBps` promises

**Status:** fixed on 2026-12-04, in `LaunchFactory._validate` and the app's create form.

**Where:** `LaunchFactory._validate` (missing check); `SaleMath.liquidityAmounts`; `FairLaunch.openPool`.

**What happened.** `lpShareBps` (bounded to at least 5,000) is meant to guarantee that at least half the
raise is paired into locked liquidity. The buyer-facing card shows it as `raiseToPoolBps`.
`liquidityAmounts` sizes the token side as `lpHype × saleSupply / accepted`, so the pool opens at the
clearing price. When that was more than the creator reserved for the pool (`lpReserve`), it capped
the tokens at `lpReserve` and shrank the HYPE side to match. `openPool` then sent everything the pool
didn't use to the treasury. The factory never checked that `lpReserve` was big enough.

**Measured before the fix:**

| Split (sale / pool / dev) | `lpShareBps` | Share of the raise in the pool | Share to the creator's treasury |
|---|---|---|---|
| 85% / 5% / 10% (allowed by the app's create form at the time) | 80% | **5.9%** | **94.1%** |
| 99.99% / 0.01% / 0%, at the minimum raise | 50% | 0.01% | 99.99% |

**Impact (before the fix).**
- **The creator got the raise:** they could receive almost all of it while buyers were told 50–80% was locked.
- **The pool was thin:** easy for anyone holding tokens to move the price.
- **Nothing on-chain flagged it:** the fairness card reported the configured share, not what reached the pool.

**Fix.** The factory rejects splits whose pool reserve can't pair the promised share at the clearing price:

```solidity
if (uint256(p.lpBps) * 10_000 < uint256(p.saleBps) * p.lpShareBps) revert InvalidParams("lp reserve too small");
```

With this, `lpHype × saleSupply / accepted <= lpReserve` always holds, so `liquidityAmounts` never
takes its capping branch. The pool receives `acceptedRaise × lpShareBps / 10_000`, less a few wei of
rounding. The create form caps its sale slider at the same bound and lowers the sale share when the
dev share or pool share goes up. At the default 80% pool share and 10% dev, the sale can be at most 50%.

**Tests:**
- **Rejects the bad splits:** `test_F01_RejectsSplitThatCannotPairPromisedShare` (85/5/10 at 80%) and
  `test_F01_RejectsThinnestPool` (99.99/0.01/0 at 50%).
- **Boundary:** `test_F01_BoundarySplitIsAllowed`; 50/40/10 at 80% is accepted, and one basis point less pool is rejected.
- **Fuzz:** `testFuzz_F01_PoolGetsConfiguredShare`, 1,000 runs over pool share, dev share, sale share,
  cap and amount. The pool gets at most the promised HYPE and within `promised / 1e12 + 10` wei of it,
  and pool plus treasury equals the accepted raise.
- **Existing setups still pass:** the deploy and demo scripts and the fork tests use 50/40/10 at 80%,
  which is exactly on the bound; all of them pass.

### I-01 · Informational · A zero-length ramp opened claims and outside liquidity in the pool's first block

**Status:** fixed on 2026-12-05, in `LaunchFactory._validate`.

**What happened.** `rampDuration = 0` was allowed. Claims and third-party liquidity then opened in
the same block as the pool, while that block still charged `startFee`. A just-in-time LP could take
the snipers' fees, and claimed tokens could seed a fee-free pool at once. The app only offered 1 to
60 minutes, but a creator calling the factory directly could pick 0.

**Fix.** The factory now requires `MIN_RAMP_DURATION` (60 s) <= `rampDuration` <= `MAX_RAMP_DURATION` (1 hour):

```solidity
if (p.rampDuration < MIN_RAMP_DURATION || p.rampDuration > MAX_RAMP_DURATION) revert InvalidParams("ramp");
```

**Tests:** `test_I01_RejectsZeroRamp`; `test_I01_MinimumRampBoundary` (59 s and 1 hour + 1 s rejected,
60 s and 1 hour accepted). The deploy, demo and fork setups use 60 to 300 s and all pass.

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
have suggested; Medusa doesn't use that pass. They exercise SaleMath alone, not the factory bounds,
which is why they couldn't catch F-01.
