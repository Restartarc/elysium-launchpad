# Threat model

## Assets

- **Committed HYPE**, held by each FairLaunch from `commit` until claims or finalize.
- **The token supply**, held by each FairLaunch until claimed, vested, paired or burned.
- **The locked liquidity position.** Its permanence is a promise to buyers.
- **The fairness guarantees shown to buyers:**
  - one price for everyone in a sale
  - the opening fee ramp
  - locked liquidity
  - bounded dev share and tax
  - the share of the raise that goes into the pool

## Actors

| Actor | Goal |
|---|---|
| Sniper / MEV bot | Buy cheaply at or right after the pool opens; front-run or sandwich |
| Malicious creator | Extract the raise; hide team allocation or tax; leave buyers with an illiquid token |
| Creator's sybil wallets | Buy their own sale to look popular, then dump |
| Griefer | Block or fail a sale, lock funds, make claims or fee collection revert |
| Recipient contracts | Revert or burn gas on HYPE receipt, as a refund, treasury or tax recipient |
| Third-party LP | Capture the ramp fees with just-in-time liquidity |
| Another contract using the hook | Create pools that use the ramp hook without being a launch |

## Threats

Status meanings:
- **Mitigated:** by design, with evidence.
- **Partial:** reduced, not prevented.
- **Accepted:** a known trade-off, disclosed to users.
- **Open:** a fix is needed.

| # | Threat | Mitigation | Evidence | Status |
|---|---|---|---|---|
| T-01 | Buy the sale cheaper by being first | Uniform clearing price; commit order is irrelevant | `test_HappyPath_UniformPriceAndLockedPool`, `testFuzz_SettlementSolventAndUniform`, Echidna `echidna_pool_opens_at_clearing_price` | Mitigated |
| T-02 | Snipe the pool in the block it opens | LP fee starts at `startFee` (up to 50%) in the opening block and decays to `floorFee` | `test_BuyingAtOpenPaysTheRamp`, `test_FeeRamp_DecaysLinearlyToFloor` | Mitigated (the factory requires a ramp of at least 60 s, see I-01) |
| T-03 | Get sale tokens early and seed a second, fee-free pool during the ramp | Claims open only at `openTime + rampDuration`; dev tokens vest after that plus the cliff | `test_ClaimsLockedUntilRampEnds` | Mitigated. Tokens bought from the pool during the ramp have already paid the ramp fee. |
| T-04 | JIT liquidity captures the ramp fees | The hook rejects `addLiquidity` from anyone but the launch until the ramp ends | `test_ThirdPartyLiquidityBlockedDuringRamp` | Mitigated (when `rampDuration > 0`) |
| T-05 | Creator pulls the liquidity | The position's owner is the FairLaunch, which has no code path to remove liquidity. `beforeRemoveLiquidity` isn't used, so other LPs can still remove theirs. | Code review; `invariant_SupplyFixedAndLiquidityLocked` (see the gap in invariants.md) | Mitigated |
| T-06 | Creator takes most of the raise and opens a thin pool | `lpShareBps >= 50%`, plus the factory check that the pool reserve can pair that share (F-01, fixed) | `test_F01_RejectsSplitThatCannotPairPromisedShare`, `test_F01_RejectsThinnestPool`, `test_F01_BoundarySplitIsAllowed`, `testFuzz_F01_PoolGetsConfiguredShare` | Mitigated |
| T-07 | Creator mints more, taxes transfers, blacklists or pauses | LaunchToken has none of those, and its supply is fixed at construction | Code review; `invariant_SupplyFixedAndLiquidityLocked` | Mitigated |
| T-08 | Creator hides a team tax or allocation | Dev share is bounded (20%) and vested in public. Tax to the creator or treasury must carry the `isTeam` label. | `test_Factory_TeamTaxMustBeLabelled` | Partial (I-02): a third wallet the creator controls isn't caught on-chain |
| T-09 | Creator buys their own sale through sybil wallets | Not preventable on-chain. Commitments are public, and the off-chain indexer traces funding (2 hops) and token flows, then flags dev-linked wallets in the app. | Indexer tests (`indexer/tests`), local scenario | Accepted (I-03) |
| T-10 | Creator swaps the image or metadata after people buy | Metadata is emitted once as an event and never stored, so it can't be updated | `test_Factory_EmitsMetadataOnce` | Mitigated |
| T-11 | Griefer forces a sale that met its minimum into Failed | Any revert in `openPool` fails the sale. Out-of-gas is the only revert a caller controls; it needs `openPool` gas above ~63× the catch path. | `test_Probe_FinalizeCannotBeGasGriefedIntoFailure`: 506k vs 91k, 0 of 1,589 gas limits succeed | Mitigated, margin about 11× (P-01) |
| T-12 | Front-run `finalize` by initializing the pool first | `beforeInitialize` accepts only a sender registered by the factory; the pool key contains the launch's own token | `test_OnlyRegisteredLaunchCanInitializeWithHook`, `test_Fork_StrangerCannotInitializeWithHook` | Mitigated |
| T-13 | A recipient reverts or burns gas to block claims, finalize or fees | Pushes are capped at 50k gas; failures go to `pendingHype` for a later pull | `test_GasBurningRecipientCannotBlockFees` | Mitigated |
| T-14 | Re-entrancy through HYPE pushes, the PoolManager callback or the token | `nonReentrant` on every state-changing entry point. Effects come before interactions in `claim` and `withdrawPending`. `unlockCallback` accepts only the PoolManager; `openPool` accepts only itself. | Code review; Slither (triaged) | Mitigated |
| T-15 | Rounding leaves the contract owing more than it holds | Tokens round down, payments round up, the last tax recipient takes the dust, and liquidity is sized 1 wei under budget | `invariant_HypeSolvent`, `invariant_TokensSolvent`, Echidna (4 properties), `testFuzz_SettlementSolventAndUniform` | Mitigated |
| T-16 | Plain HYPE sent to a launch corrupts accounting | `receive()` accepts HYPE only from the PoolManager. Forced HYPE (selfdestruct, coinbase) only adds surplus; no logic reads `address(this).balance`. | Code review | Mitigated |
| T-17 | A whale takes most of the sale supply | Pro-rata with no per-wallet cap, by design. `maxRaise` caps the total, not individuals. | — | Accepted (I-04) |
| T-18 | Other pools use the hook to get a fee ramp, or register a ramp | Only registered launches can initialize. A pool without a ramp entry would get fee 0, but can't exist. | `test_OnlyRegisteredLaunchCanInitializeWithHook` | Mitigated |
| T-19 | The sequencer or a validator moves timestamps to shorten the window or ramp | Assumed bounded on Arbitrum Orbit; windows are at least 60 s | — | Accepted (assumption) |

## The off-chain indexer

These fairness signals don't come from chain state: dev-linked wallets, clustered top-10 holders, and
flags for dev-linked sells and transfers. They come from `indexer/`. It reads the same chain data
anyone can. A wrong or missing flag can mislead a buyer, but it can't move funds. If the indexer is
down or compromised, the app shows only the on-chain fairness card.
