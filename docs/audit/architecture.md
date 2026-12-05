# Architecture

## Contracts

```mermaid
flowchart LR
  C[Creator] -->|createLaunch| F[LaunchFactory]
  F -->|deploys| L[FairLaunch]
  L -->|deploys, holds whole supply| T[LaunchToken]
  B[Buyers] -->|commit / claim| L
  L -->|initialize, modifyLiquidity, settle, take| PM[Uniswap v4 PoolManager]
  PM -->|beforeInitialize, beforeAddLiquidity, beforeSwap| H[FeeRampHook]
  H -->|isLaunch| F
  H -->|rampConfig| L
  S[Swappers via Universal Router] -->|swap| PM
```

| Contract | Deployed | State it owns | Who can change it |
|---|---|---|---|
| `FeeRampHook` | Once, at a mined CREATE2 address whose low bits encode its 3 callbacks | `factory` (set once), `ramps[poolId]` (written once per pool, at initialize) | `owner` may call `setFactory` exactly once. Nothing else. |
| `LaunchFactory` | Once | `isLaunch`, `launches[]` | Nobody: no owner, no setters |
| `FairLaunch` | One per launch, by the factory | Config (immutable after construction), commitments, sale state, pending HYPE | Only the lifecycle functions below. No owner. |
| `LaunchToken` | One per launch, by its FairLaunch | Balances, allowances | Nobody: no mint, burn, pause or owner. Burning is a transfer to `0x…dEaD`. |

## Lifecycle of one launch

```mermaid
stateDiagram-v2
  [*] --> Sale: createLaunch (supply minted to the launch)
  Sale --> Sale: commit() during [saleStart, saleEnd)
  Sale --> Failed: finalize() after saleEnd, total < minRaise or total == 0
  Sale --> Failed: finalize() after saleEnd, openPool() reverted (caught)
  Sale --> Live: finalize() after saleEnd, openPool() succeeded
  Failed --> Failed: claim() returns each commitment in full
  Live --> Live: claim() after openTime + rampDuration
  Live --> Live: collectFees() / releaseDev() / withdrawPending()
```

**Sale.** `commit()` is payable and accepts any amount above 0 while `saleStart <= now < saleEnd`.
There is no per-wallet cap and no allow-list. Commitments are public (the `Committed` event).

**Finalize.** `finalize()` is callable by anyone after `saleEnd`.
- **Below the minimum:** if `totalCommitted < minRaise` (or is 0), the state becomes `Failed` and the
  whole token supply is transferred to the burn address.
- **Otherwise:** it calls `this.openPool()` inside try/catch.
  - **`openPool` succeeds:**
    1. It fixes `acceptedRaise = min(totalCommitted, maxRaise)` (no cap if `maxRaise == 0`).
    2. It computes the pool amounts with `SaleMath.liquidityAmounts`.
    3. It sets `state = Live` and `openTime = now`. `openTime` must be set before `initialize`, because
       the hook reads it back through `rampConfig()`.
    4. It initializes the pool at the clearing price and adds full-range liquidity through `unlock`.
    5. It burns reserved tokens the pool didn't use, and pushes the HYPE the pool didn't use to the treasury.
  - **`openPool` reverts:** everything it did is rolled back and the sale fails with full refunds
    (the liveness fallback).

**Claim.**
- **Failed sale:** `claim()` returns the full commitment.
- **Live sale:** it opens at `openTime + rampDuration`, so nobody holds sale tokens during the ramp.
  It pays `tokensFor(c) = floor(saleSupply × c / total)` and `refundFor(c) = c − ceil(accepted × c / total)`.

**Fees.** `collectFees()`, callable by anyone, does a zero-liquidity `modifyLiquidity` to collect the
locked position's fees. It splits both currencies by the tax table fixed at creation (at most 4
recipients, summing to 10,000 bps), and the last recipient takes the rounding dust.

**Dev allocation.** It vests linearly over `devVesting`, starting at `openTime + rampDuration + devCliff`.
`releaseDev()` (callable by anyone) sends the vested amount to `cfg.dev`, which is the address that
called `createLaunch`.

**HYPE payouts.** Every HYPE payout (refunds, treasury, tax) goes through `_sendHype`, a call capped
at 50,000 gas. If it fails, the amount is added to `pendingHype[to]`, which that address later pulls
with `withdrawPending()` (all gas forwarded).

## Money flows

| From | To | When | Amount |
|---|---|---|---|
| Buyer | FairLaunch | `commit` | `msg.value` |
| FairLaunch | PoolManager | `finalize` → `openPool` | `acceptedRaise × lpShareBps / 10_000`, less a few wei of rounding (guaranteed by the factory since F-01) |
| FairLaunch | Treasury | `finalize` → `openPool` | `acceptedRaise − HYPE used by the pool` |
| FairLaunch | Buyer | `claim` | Failed: the commitment. Live: the oversubscription refund. |
| PoolManager | FairLaunch → tax recipients | `collectFees` | LP fees on the locked position, by bps |
| Tokens: FairLaunch | PoolManager / burn / buyers / dev / tax recipients | `openPool`, `_fail`, `claim`, `releaseDev`, `collectFees` | Pool amount, unused reserve, sale share, vested dev share, fee tokens |

The supply is split at creation into `saleSupply + lpReserve + devAllocation`, with `lpReserve`
taking the rounding dust. Nothing is minted later.

## Roles and trust

| Role | Powers | Trust needed |
|---|---|---|
| Hook `owner` (deployer) | `setFactory` once; the deploy script does it in the same run | None after deployment |
| Creator | Chooses parameters within the factory bounds at creation; receives the treasury HYPE and the vested dev tokens | Bounded by the factory. Buyers see every parameter before committing. |
| Buyers | `commit`, `claim`, `withdrawPending` | None |
| Anyone | `finalize`, `collectFees`, `releaseDev`, swaps through the PoolManager | None |
| PoolManager | Calls the hook and `unlockCallback`; the only accepted sender of plain HYPE transfers | Uniswap v4 is trusted |

## External assumptions

- **Uniswap v4 behaves as specified** at the pinned version and as deployed on Elysium. Specifically:
  - A zero-delta `modifyLiquidity` collects fees.
  - Native currency sorts first (`currency0 = address(0)`).
  - `OVERRIDE_FEE_FLAG` from `beforeSwap` sets the LP fee for that swap on a dynamic-fee pool.
  - Hooks are called only for the flags encoded in the hook address.
- **`block.timestamp` on Elysium** (Arbitrum Orbit) is monotonic and close to wall-clock time. The sale
  window, ramp, claims and vesting all depend on it. Orbit sequencers can shift timestamps by limited
  amounts. We assume minutes-scale windows make that irrelevant.
- **The CREATE2 deployer** at `0x4e59b44847b379578588920cA78FbF26c0B4956C` exists on Elysium. The
  deploy script checks this.

## Parameter bounds (LaunchFactory)

| Parameter | Bound | Reason |
|---|---|---|
| `totalSupply` | 1e18 to 1e33 | Keeps every `mulDiv` far from overflow |
| `saleBps + lpBps + devBps` | = 10,000. `saleBps > 0`, `lpBps > 0`, `devBps <= 2,000` | Dev share at most 20% |
| `lpBps × 10,000 >= saleBps × lpShareBps` | always | The pool's token reserve can pair the promised share of the raise at the clearing price (F-01) |
| `saleStart` | at most 7 days ahead; past or 0 means now | |
| `saleDuration` | 60 s to 1 day | |
| `minRaise` | at least 0.01 HYPE | Avoids dust pools |
| `maxRaise` | 0 (no cap) or at least `minRaise` | |
| `lpShareBps` | 5,000 to 10,000 | At least half the raise is locked |
| `rampDuration` | 60 s to 1 hour (`MIN_RAMP_DURATION`, `MAX_RAMP_DURATION`; see I-01) | |
| `startFee` / `floorFee` | at most 50% / at most 5%; `floorFee <= startFee` | |
| `tickSpacing` | within v4's min and max | |
| `devCliff`, `devVesting` | each at most 4 years | |
| Tax table | 1 to 4 recipients, non-zero addresses, sum = 10,000 bps. The creator's own address or treasury must be labelled `isTeam`. | |
| Metadata URI | at most 48,000 bytes, emitted once in an event, never stored | |
