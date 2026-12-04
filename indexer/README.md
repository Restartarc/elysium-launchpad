# fairidx: the fairness-card indexer

This fills in the fairness card's "indexer" tiles: dev-linked share, top-10 concentration by funding cluster, and flags for dev or dev-linked sells and transfers. It uses only the Python standard library (3.9+): RPC over `urllib`, SQLite, and `http.server`.

## What it computes, per launch

| Field | Meaning |
|---|---|
| `devLinked`, `devLinkedWallets`, `devLinkedPct` | Current holders tied to the dev. A wallet is tied if it was funded by the dev within **2 hops**, or shares a funder with the dev within 2 hops, or **received the launch's tokens from a tied wallet**. That last rule means moving the bag to a fresh wallet doesn't launder it. |
| `devLinkedEver` | Tied wallets ever seen, including ones that have since emptied |
| `top10Pct`, `top10ClusterPct` | Top-10 share by raw wallet, and with wallets merged by funding cluster. Contracts (pool, routers, launch, burn) are excluded. |
| `devHoldingPct` | The dev's own wallet |
| `flags[]` | Every outgoing token move by the dev or a tied wallet, in chain order. A move into a contract counts as a **sell**. A move to a wallet counts as a **transfer**, and that wallet is watched from then on. |

**Hubs:** a funder of 20 or more known wallets (`--hub-fanout`), such as an exchange, bridge or faucet, never links wallets.

## Run

On a server: see [docs/hosting.md](../docs/hosting.md) (Docker, Fly.io, settings through `FAIRIDX_*` environment variables).


**Local (anvil):** funding comes from scanning the blocks.

```bash
python3 -m fairidx --rpc http://127.0.0.1:8545 --factory <LaunchFactory> --from-block 0 --scan-funding
```

**Elysium mainnet or testnet:** funding comes from the Blockscout explorer API, which is rate limited to about 4 requests per second.

```bash
python3 -m fairidx --rpc <rpc url> --factory <LaunchFactory> --from-block <factory deploy block> --explorer https://elysium.kinetiq.xyz/api
```

It serves two endpoints on `127.0.0.1:8799`:
- `GET /launch/<FairLaunch address>` returns the summary.
- `GET /health` returns the indexer's state.

CORS is open, so the fairness card can call it directly. On the card, enter the URL in live mode's indexer field, or add `&indexer=http://127.0.0.1:8799` to the page URL.

## Tests

The unit tests cover the analysis, which is pure logic with no network:

```bash
python3 -m unittest discover -s tests -t .
```

The end-to-end check runs a sybil scenario on anvil and indexes it:

```bash
anvil &
demo/local_scenario.sh
```

In the scenario, the dev funds three fresh wallets, and they buy 24 of the 64 HYPE sale next to two honest buyers. One sybil then sells half its tokens, and another moves its whole bag to a wallet that was never funded with HYPE. Expected result:
- 3 dev-linked holders with **15.625%** of supply, one of them the never-funded wallet
- one **sell** flag and one **transfer** flag
- both honest buyers unlinked

## Limits

- **Only the first funding transfer counts.** A wallet first funded by an exchange and topped up by the dev later isn't linked by funding. It is still caught if it receives tokens from a linked wallet.
- **2 hops only.** Longer funding chains get through. Raising `hops` catches more but adds false positives.
- **Bridge deposits** link to the aliased sender on the parent chain, and aren't traced back into HyperEVM.
- **Scan mode is for local chains only.** It reads every block.
- **It re-summarizes every launch on each sync.** That's fine for tens of launches. Hundreds would need incremental summaries.
