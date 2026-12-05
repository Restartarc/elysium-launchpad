# Invariants and tests

## Properties that must always hold

| # | Property | Enforced by | Tested by |
|---|---|---|---|
| I-1 | **HYPE solvency.** The launch's balance covers every unclaimed refund plus `totalPendingHype`. In Sale that means every commitment; in Failed, every unclaimed commitment; in Live, every unclaimed `refundFor`. | Rounding direction in SaleMath; `pendingHype` bookkeeping | `invariant_HypeSolvent`, `testFuzz_SettlementSolventAndUniform`, Echidna `echidna_refunds_fit_in_unaccepted_hype` |
| I-2 | **Token solvency (Live).** The launch's token balance covers every unclaimed `tokensFor` plus `devAllocation − devReleased`. | `tokensFor` rounds down; the unused reserve is burned only in `openPool` | `invariant_TokensSolvent`, Echidna `echidna_tokens_never_exceed_supply` |
| I-3 | **Fixed supply.** `totalSupply` never changes after construction. | LaunchToken has no mint or burn | `invariant_SupplyFixedAndLiquidityLocked` |
| I-4 | **Locked liquidity.** Once Live, the launch's position never loses liquidity. | No remove path in FairLaunch | `invariant_SupplyFixedAndLiquidityLocked` (checks `l.liquidity()`; see gap G-1) |
| I-5 | **Bounded raise.** `acceptedRaise <= totalCommitted`, and `<= maxRaise` when a cap is set. | `SaleMath.acceptedRaise` | `invariant_AcceptedWithinBounds`, Echidna `echidna_accepted_within_cap` |
| I-6 | **Payments cover the raise.** The sum of what committers pay is at least `acceptedRaise`. | `paidFor` rounds up | Echidna `echidna_paid_covers_accepted` |
| I-7 | **One price.** Every committer's tokens divided by their payment is the same up to rounding, and the pool opens at `acceptedRaise / saleSupply`. | SaleMath; `_sqrtPriceX96` | `testFuzz_SettlementSolventAndUniform`, Echidna `echidna_pool_opens_at_clearing_price`, `test_HappyPath_UniformPriceAndLockedPool` |
| I-8 | **One-way state.** Sale → Live or Sale → Failed, once. | `finalize` requires Sale | `test_FinalizeBeforeEndReverts`, lifecycle tests |
| I-9 | **One claim per committer.** | The `claimed` flag is set before transfers | `test_HappyPath…`, `test_Oversubscribed_ProRataRefunds`, `test_FailedSale_FullRefundsAndSupplyBurned` |
| I-10 | **Dev release.** `devReleased <= devVested(now) <= devAllocation`, and nothing before `openTime + rampDuration + devCliff`. | `devVested` | `test_DevVesting`, `invariant_TokensSolvent` |
| I-11 | **Ramp fee.** It equals `startFee` up to `openTime`, decays linearly, equals `floorFee` from `openTime + rampDuration`, and always satisfies `floorFee <= fee <= startFee <= 50%`. | `currentFee`; factory bounds | `test_FeeRamp_DecaysLinearlyToFloor` |
| I-12 | **Pool creation.** Only registered launches can initialize pools with the hook, once each. | `beforeInitialize` | `test_OnlyRegisteredLaunchCanInitializeWithHook`, `test_Fork_StrangerCannotInitializeWithHook` |
| I-13 | **Raise into the pool.** The HYPE paired into the pool equals `acceptedRaise × lpShareBps / 10_000`, up to rounding, and pool plus treasury equals the whole raise. | Factory check `lpBps × 10,000 >= saleBps × lpShareBps` (F-01) | `testFuzz_F01_PoolGetsConfiguredShare` (1,000 random valid splits, caps and amounts), `test_F01_*` |

## Test map

| Suite | File | What it covers |
|---|---|---|
| Unit and lifecycle (18) | `test/FairLaunch.t.sol` | Happy path, oversubscription, failed sale, windows, ramp, hook gating, fees, gas-burning recipient, vesting, fairness card, factory validation, metadata |
| Fuzz (1, 1,000 runs) | `test/FairLaunch.t.sol` `testFuzz_SettlementSolventAndUniform` | 5 random commitments and a random cap: solvency and uniform price |
| Invariants (4; 256 runs × depth 60, 15,360 calls) | `test/Invariant.t.sol` | A handler commits, warps, finalizes, claims, buys, sells, collects and releases on an oversubscribed launch (360 HYPE against a 300 cap). About 40% of calls revert by design (commits after the window, claims before the ramp ends). Forge reports the 4 invariants as a single test. |
| Property fuzzing | `test/echidna/SaleMathHarness.sol` with `echidna.yaml` (100k calls) and `medusa.json` (200k calls, 8 workers) | 5 properties of SaleMath under random commitments and caps |
| Mainnet fork (3) | `test/ForkMainnet.t.sol` (`FORK_TESTS=true`) | The deploy preconditions on Elysium; a full lifecycle on the real PoolManager; strangers can't initialize with the hook |
| Audit probes and regressions (6) | `test/AuditProbes.t.sol` | Gas griefing of finalize (P-01), failure-path gas, F-01 regressions (3) and the I-13 fuzz test |

**Coverage of `src/`** (`forge coverage --ir-minimum`):

| File | Lines | Branches |
|---|---|---|
| FairLaunch | 93% (164/176) | 70% (37/53) |
| FeeRampHook | 71% (35/49) | 44% (4/9) |
| LaunchFactory | 95% (62/65) | 52% (13/25) |
| LaunchToken | 100% (27/27) | 25% (1/4) |
| SaleMath | 86% (12/14) | 67% (2/3) |
| **All of `src/`** | **91% (300/331)** | **61% (57/94)** |

The hook's line figure is pulled down by its 7 disabled callbacks, which only revert. The low factory
branch figure comes from individual `InvalidParams` reasons; `test_Factory_RejectsBadParams` checks a
subset of them.

## Known gaps in the tests

- **G-1:** `invariant_SupplyFixedAndLiquidityLocked` reads the launch's own `liquidity` variable, which
  never decreases by construction. It doesn't read the position from the PoolManager
  (`StateLibrary.getPositionLiquidity`). Code review supports the property; the test doesn't prove it.
- **G-2:** the invariant suite runs one launch with the default split (50% sale, 40% pool, 10% dev).
  That's how F-01 went unnoticed. `testFuzz_F01_PoolGetsConfiguredShare` now fuzzes the split, pool
  share, cap and amount for I-13. The invariant handler itself still uses one split.
- **G-3:** closed. `rampDuration` must be 60 s to 1 hour (I-01, fixed); `test_I01_RejectsZeroRamp` and `test_I01_MinimumRampBoundary` cover the bounds.
- **G-4:** the branches for when a `pendingHype` pull fails (`withdrawPending` reverting for a
  recipient that can never receive) are reviewed but not tested.
