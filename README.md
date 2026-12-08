# Par: fair launches on Elysium

Par is a token launchpad on Elysium, quoted in native HYPE. This repository holds all of it: the contracts, the web app, the indexer behind the fairness flags, and the audit package.

- **One clearing price for the whole sale**, so being first in the window gains nothing
- **A fee ramp** at pool open, so the snipe doesn't just move to the first block after the sale
- **Locked liquidity** in a Uniswap v4 pool, at least half the raise
- **A public tax table** fixed at launch
- **A vested, public dev allocation**, at most 20% of supply

The bids are public, not sealed. A single clearing price takes away the reason to snipe, so sealing isn't needed for that. See "Why not sealed" below.

## Check it yourself

- **`/app/verify` on the site** lists every claim with the contract lines that enforce it and the tests that prove it, then reads the deployed contracts from the chain in your browser. Its evidence is generated from this repository at build time (`app/proof.config.ts`), so the line numbers always match the commit the site was built from.
- **`/par.json`** publishes the same evidence, the deployment and the source commit as JSON.
- **`docs/audit/`** is the audit package: architecture, threat model, invariants and findings.

## Status

> **Live on Elysium mainnet. Internally audited.** Deployed on 2026-12-06 from commit `6f771e8`, with source verified on the explorer. The internal audit's findings are in [`docs/audit/findings.md`](docs/audit/findings.md): F-01 (high) and I-01 (informational), both fixed before the deploy. No external audit has been done yet; the package for one is ready in `docs/audit/`. Use small amounts until an external report is published here.
>
> | Contract | Address |
> |---|---|
> | `LaunchFactory` | [`0x758f4C1551301873130b42F13f6b1E4cA8cCd56C`](https://elysium.kinetiq.xyz/address/0x758f4C1551301873130b42F13f6b1E4cA8cCd56C) |
> | `FeeRampHook` | [`0xa58B1240bf0926CaA0Afc8ee9D621ad00AA66880`](https://elysium.kinetiq.xyz/address/0xa58B1240bf0926CaA0Afc8ee9D621ad00AA66880) |
> | Uniswap v4 `PoolManager` (Uniswap's) | [`0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1`](https://elysium.kinetiq.xyz/address/0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1) |
>
> Chain 99901, from block 18,386,025. The same addresses and block are in [`deployments/99901.json`](deployments/99901.json). The hook's one-time `setFactory` has been called, so no address can change either contract.
>
> **37 tests pass:** 27 unit and fuzz tests (each fuzz test runs 1,000 times), 4 invariants over 15,360 random calls, and 6 tests on a fork of Elysium mainnet. `forge test` reports 34 because it groups the invariants. The fork tests also run against the live deployment: `FORK_TESTS=true PAR_FACTORY=0x758f4C1551301873130b42F13f6b1E4cA8cCd56C forge test --mc ForkMainnetTest` creates launches on the real factory and buys and sells through Uniswap's Universal Router, the route the site uses. Tested with Foundry 1.10.1 against v4-periphery `c6e4754` and v4-core `59d3ecf`. Runtime sizes: factory 20.9 KB, launch 10.7 KB, hook 3.7 KB, all under the 24 KB limit.
>
> - **Audit finding F-01 (High), fixed.** A supply split with a small pool reserve could send most of the raise to the creator instead of the pool. The factory now rejects such splits. See `docs/audit/findings.md`.
> - **Audit item I-01, fixed.** The factory now requires a fee ramp of at least 60 seconds, so claims and outside liquidity can never open in the pool's first block.
> - **Slither 0.11.4:** 38 results, all triaged in `docs/audit/findings.md`. Two led to fixes: HYPE pushes carry a 50k gas cap, so a gas-burning tax recipient can't block `collectFees()`, and the hook's constructor rejects a zero owner.
> - **Mainnet fork test** (`test/ForkMainnet.t.sol`). The full lifecycle runs against **Uniswap's real v4 PoolManager on Elysium mainnet**, on a local fork: sale, finalize, the pool opening at the clearing price, the dynamic-fee ramp, claims, a sell, and fee collection. A stranger can't create a pool with our hook. Nothing is sent on-chain. Run it with `FORK_TESTS=true forge test --mc ForkMainnetTest`; it's skipped by default.
> - **Echidna 2.4.0 and Medusa 1.5.1:** all 5 settlement properties hold, over 100,080 and 200,000 calls.

## Repository

| Folder | What it is |
|---|---|
| `src/` | The contracts (below) |
| `test/` | Unit, fuzz, invariant, fork and audit-probe tests; the Echidna/Medusa harness |
| `script/` | Deploy scripts, including `deploy-mainnet.sh` with its preflight checks |
| `app/` | The web app: landing page, launches board, token pages, create form, claims, Verify page |
| `indexer/` | Reads launches from the chain and computes the off-chain fairness flags (dev-linked wallets, holder clusters) |
| `docs/` | The audit package, the mainnet deploy runbook and the hosting guide |

## Contracts

| File | What it does |
|---|---|
| `src/LaunchFactory.sol` | Creates launches and enforces fixed limits (below). The creator is recorded as the public dev address. There is no owner. |
| `src/FairLaunch.sol` | Runs one launch: sale, then finalize, then the locked pool, then claims, fee routing and dev vesting. Also exposes `fairnessCard()`. |
| `src/FeeRampHook.sol` | Uniswap v4 hook (details below). |
| `src/LaunchToken.sol` | Fixed-supply ERC20 with no owner, mint, tax, blacklist or pause. |
| `src/libraries/SaleMath.sol` | Pro-rata settlement. Rounding always favours the contract. |

The hook does three things and holds no funds:

- **Pool creation:** only launches registered with the factory can create a pool that uses it.
- **Fee ramp:** the LP fee decays linearly from `startFee` to `floorFee` over `rampDuration`.
- **No outside liquidity during the ramp:** nobody else can add liquidity until the ramp ends.

### Lifecycle

1. **Sale.** `commit()` HYPE during `[saleStart, saleEnd)`.
2. **`finalize()`.** Anyone can call it after the sale ends.
   - **Below `minRaise`:** the sale fails. Every committer gets a full refund and the whole supply is burned.
   - **Otherwise:** the contract creates the HYPE/token pool **at exactly the clearing price**. It adds full-range liquidity that has no removal path. The fee ramp starts.
   - **If opening the pool reverts for any reason:** the sale falls back to refunds. Funds can't get stuck.
3. **`claim()`.** Opens when the ramp ends. You get your tokens plus any refund from an oversubscribed sale. Nobody holds sale tokens during the ramp, so nobody can seed a second pool that has no ramp.
4. **`collectFees()`.** Anyone can call it. It splits the locked position's LP fees, both HYPE and tokens, by the tax table. The table is fixed at creation and capped at 4 recipients. Any recipient that is the creator or the treasury must be marked `isTeam`, which drives the team badge.
5. **`releaseDev()`.** Pays out the dev allocation linearly after the ramp plus a cliff, always to the creator's public address.

### Factory limits (product policy, fixed at deploy)

| Parameter | Limit |
|---|---|
| Sale window | 1 min – 1 day |
| Fee ramp | at most 1 hour |
| Start fee | at most 50% |
| Floor fee (the ongoing "tax") | at most 5% |
| Dev allocation | at most 20% of supply |
| Raise paired into the pool | at least 50% |
| Minimum raise | at least 0.01 HYPE |
| Tax recipients | 1–4, summing to 100% |

## Setup

```bash
./setup.sh
```

This installs Foundry if it's missing (via the official installer, `curl -L https://foundry.paradigm.xyz | bash`). Then it initializes git, installs `forge-std` and `uniswap/v4-periphery` (which brings `v4-core` with it), and runs `forge build --sizes` and `forge test`.

## Tests

| File | Covers |
|---|---|
| `test/FairLaunch.t.sol` | Uniform price, the pool opening at the clearing price, claims locked during the ramp, oversubscription refunds, failed-sale refunds, the fee ramp's values, a buy at open costing about 30% more than after the ramp, the guards on pool creation and outside liquidity, tax-table payouts, dev vesting, the fairness card, the factory limits, and a fuzz test that settlement is solvent and uniform |
| `test/Invariant.t.sol` | Random sequences of commit, time passing, finalize, claim, buy, sell, collect and releaseDev. Checks after each step: the contract can always cover the HYPE and tokens it owes, supply stays fixed, liquidity stays locked, and the accepted raise stays within limits |
| `test/AuditProbes.t.sol` | Questions raised while preparing the audit: finalize can't be gas-griefed into failure, the F-01 and I-01 regressions, and a fuzz test that the pool always gets its promised share of the raise |
| `test/ForkMainnet.t.sol` | The full lifecycle against Uniswap's v4 PoolManager on a fork of Elysium mainnet (needs `FORK_TESTS=true`) |
| `test/echidna/SaleMathHarness.sol` | The same settlement properties without Foundry, for Echidna or Medusa |

```bash
forge test -vv
forge test --match-contract InvariantTest -vv
```

Fuzzers and static analysis, which you install yourself:

```bash
echidna test/echidna/SaleMathHarness.sol --contract SaleMathHarness --config echidna.yaml
medusa fuzz
slither .
```

**Hook checks the tests cover:**
- The permission bits in the hook's address are validated in its constructor.
- Every callback is restricted to the PoolManager.
- `beforeInitialize` rejects pools that weren't created by a launch.
- No return deltas are enabled, so the hook can't take or create balances.
- The launch settles every currency it owes inside `unlock`, and checks the amounts against its budget.
- `beforeAddLiquidity` blocks just-in-time liquidity during the ramp.

## Deploy

```bash
script/deploy-mainnet.sh check <deployer address>   # simulate only
script/deploy-mainnet.sh deploy <keystore>          # asks you to type "deploy mainnet"
```

This mines a CREATE2 salt so the hook's address carries the right permission bits, deploys the hook and the factory, links them, and checks the wiring afterwards. It targets Elysium's v4 PoolManager (`0xE2e1…23F1`, from Uniswap's deployments page). The full runbook, including source verification and the canary launches, is in `docs/mainnet-deploy.md`.

Par is already deployed; see Status. `deploy` refuses to run while `deployments/99901.json` exists, so a second factory can't be deployed by accident.

## Local demo (contracts + fairness card)

1. Start a local chain:

   ```bash
   anvil
   ```

2. Deploy a pool manager, the hook and the factory, then create a launch and commit 25 HYPE to it. The key below is anvil's public test key.

   ```bash
   forge script script/LocalDemo.s.sol --rpc-url http://127.0.0.1:8545 --broadcast --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
   ```

3. End the 2-minute sale:

   ```bash
   cast rpc evm_increaseTime 130 && cast rpc evm_mine
   ```

4. Finalize the launch, using the FairLaunch address the script printed:

   ```bash
   cast send <FairLaunch> "finalize()" --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
   ```

5. Serve the page:

   ```bash
   python3 -m http.server 8765 --directory web
   ```

6. Open `http://127.0.0.1:8765/?launch=<FairLaunch>&rpc=http://127.0.0.1:8545`.

The page's demo modes need no chain at all.

## Why not sealed

The design review found three problems with sealing:
- A plain commit-reveal leaks the bid amounts, through the escrowed deposits.
- Bidders get a free option to skip revealing when it suits them.
- It hides a dev's own sybil wallets just as well as it hides buyers.

A uniform clearing price removes the sniping incentive without any of that. Wallets and amounts can stay public, which keeps the dev-clustering on the fairness card possible. If buyers turn out to want hidden bids specifically, threshold encryption is the upgrade path, not commit-reveal.

## Known limits and open items

- **Internally audited, not externally audited.** See Status.
- **Recipients that need more than 50k gas** to receive HYPE (unusual) get it as a pending balance and must call `withdrawPending()`. Tax recipients and the treasury should be EOAs or simple contracts.
- **Contract size:** the factory embeds the launch's creation code, which embeds the token's. It's 20.9 KB today, so there's about 3.1 KB of headroom before token deployment has to move into its own deployer.
- **Buyers during the ramp can still create other pools.** They hold tokens and pay the ramp fee. Only sale claimers are locked out until the ramp ends.
- **Fees go only to the launch's own position.** After the ramp, outside LPs earn their share of fees, and that share doesn't go to the tax table.
- **`isTeam` is only enforced for the creator's own address and treasury.** The creator could route tax to another wallet they control. The UI should flag every recipient that isn't the burn address or a known contract.
- **Dev-wallet sell flags and funding clustering are off-chain.** They come from the indexer in `indexer/`, which reads the same public chain data, not from these contracts.
- **Elysium assumptions:** the CREATE2 deployer exists there (the script checks), and Cancun opcodes are available (they are wherever v4 runs).
- **Not built yet:** the shielded-holding integration and the HyperCore graduation path.
