# Par: audit package

Par is a token launchpad on Elysium (chain 99901, an Arbitrum Orbit chain with HYPE as its gas token).
A creator launches a token. Buyers commit HYPE during a fixed sale window, and everyone clears at
one price. The pool then opens on Uniswap v4 at exactly that price, with liquidity that can never
be removed and a swap fee that starts high and falls, so buying the first block costs more than it
earns.

This folder is written for the auditors. It covers what to review, how the system fits together,
what can go wrong, and what we already checked.

| File | What's in it |
|---|---|
| [architecture.md](architecture.md) | Contracts, lifecycle, money flows, roles, external assumptions, parameter bounds |
| [threat-model.md](threat-model.md) | Actors, assets, attacks considered, mitigations, and the evidence for each |
| [invariants.md](invariants.md) | Properties that must always hold, where they are enforced, and how they are tested |
| [findings.md](findings.md) | Issues we found ourselves (one open), design trade-offs, static-analysis triage |

## Scope

Commit: the tip of `main` when the audit starts. We'll freeze it and send the hash.

| File | nSLOC | Role |
|---|---:|---|
| `src/FairLaunch.sol` | 334 | One launch: sale, finalize, pool opening, claims, fee split, dev vesting |
| `src/FeeRampHook.sol` | 171 | Uniswap v4 hook: launch-only pool creation, fee ramp, no third-party liquidity during the ramp |
| `src/LaunchFactory.sol` | 145 | Creates launches, enforces parameter bounds, registry for the hook |
| `src/LaunchToken.sol` | 51 | Fixed-supply ERC-20 with no owner |
| `src/libraries/SaleMath.sol` | 29 | Uniform-price, pro-rata settlement math |
| **Total** | **730** | |

nSLOC counts non-blank, non-comment lines.

**Out of scope:**
- `script/` (deployment), `test/`, `lib/` (Uniswap v4 core and periphery, forge-std).
- The web app (`app/`).
- The off-chain indexer (`indexer/`). Its role in the security model is described in the threat model,
  because some fairness signals come from it rather than from chain state.

**Dependencies:**
- Solidity 0.8.26, via-IR, `evm_version = cancun` (transient storage for v4), optimizer at 200 runs.
- Uniswap v4-core at `59d3ecf5` (v4.0.0 + 12 commits) and v4-periphery at `c6e4754d`.
- On mainnet these are Uniswap's own deployments. The PoolManager is at
  `0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1`.

## Build and test

Requires Foundry. From the repository root:

```bash
forge build
forge test                                    # 18 unit, 2 fuzz, 4 invariants (one suite), 5 audit probes and regressions
FORK_TESTS=true forge test --match-path test/ForkMainnet.t.sol   # 3 tests against the live Elysium mainnet state
forge coverage --ir-minimum --report summary
slither .                                     # config in slither.config.json
echidna . --contract SaleMathHarness --config echidna.yaml
medusa fuzz                                   # config in medusa.json
```

The fork tests read the public RPC by default. Set `ELYSIUM_RPC_URL` to use another node.

## Where we'd like the most attention

1. **`FairLaunch.finalize` and `openPool`.** The try/catch that turns any pool-opening failure into
   full refunds. Is there a way to force a sale that met its minimum into the failure path, or the
   reverse? (We measured the gas angle: see findings, P-01.)
2. **Pool opening price and amounts.** `SaleMath.liquidityAmounts`, `_sqrtPriceX96` and the
   1-wei-under-budget liquidity sizing in `unlockCallback`. Does the pool always open at the
   clearing price, and can settlement ever need more than the budget?
3. **HYPE and token solvency.** The contract pushes HYPE with a 50k gas cap and falls back to a pull
   balance (`pendingHype`). Can any ordering of commit, finalize, claim, collectFees, releaseDev and
   withdrawPending leave it owing more than it holds?
4. **The hook.** Can anyone create a pool with this hook other than a registered launch? Can anyone
   add liquidity during the ramp, or remove the launch's locked position? Is the fee override always
   within v4's limits?
5. **Factory bounds.** Do the bounds actually deliver what the product tells buyers? One case where
   they didn't, F-01, is fixed. We'd like the fix reviewed, and the other bounds checked the same way.

## Status of our own review

- **Tests:** 18 unit tests, 2 fuzz tests (1,000 runs each), 4 invariants (256 runs, 15,360 calls), 5 audit probes and regressions, and 3 mainnet-fork tests, all passing.
- **Coverage of `src/`:** 91% of lines (300/331), 61% of branches (57/94).
- **Fuzzing:** Echidna and Medusa on the settlement math (5 properties); Foundry invariants on a full launch (4 invariants).
- **Slither:** 38 results, all triaged in [findings.md](findings.md#static-analysis-triage).
- **Fixed:** one issue we found preparing this package, F-01 (High). It's fixed in the factory and the create form, with regression and fuzz tests. Nothing is open.

The contracts have no owner, no upgrade path and no pause. Fixes after deployment mean deploying a
new factory, which is why we want the review before mainnet use.
