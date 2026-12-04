# Mainnet deploy and canary

Par goes live in two stages. First a quiet canary: the contracts are deployed to Elysium mainnet, the
site stays unannounced, and the team runs a few small launches with its own HYPE. The public launch
comes after the audit.

## What the deploy does

`script/deploy-mainnet.sh` wraps `script/Deploy.s.sol`. It sends three transactions from your wallet:

1. Deploys `FeeRampHook` at a mined CREATE2 address. The address bits tell Uniswap v4 which callbacks the hook uses.
2. Deploys `LaunchFactory`, pointed at Uniswap's PoolManager and the hook.
3. Calls `hook.setFactory(factory)`. This works once only.

After step 3 nothing has an owner. Your deployer key has no further power over the contracts, and
there is no pause, upgrade or fee switch. A mistake can't be patched; it's fixed by deploying a new
factory and pointing the app at it.

**Measured:** the full deploy costs about 0.0072 HYPE in gas (simulated against mainnet on 2026-12-04).

## Before you start

- **Foundry keystore.** Import the deployer key once. It's stored encrypted, and the script only asks for its password:
  ```bash
  cast wallet import par-deployer --interactive
  ```
  Use a fresh wallet that holds only what the deploy and canary need.
- **Funds.** About 0.05 HYPE for gas, plus whatever you'll commit in the canary launches (a few HYPE).
- **RPC (optional).** Put your private node in `.env` as `ELYSIUM_RPC_URL=…`. Without it the script uses the
  public RPC. The script never prints this value.

## Deploy

```bash
script/deploy-mainnet.sh check 0xYourDeployerAddress
```
Simulates all three transactions against live mainnet: right chain, PoolManager present, enough
balance, hook address mined, wiring correct. Sends nothing and needs no key.

```bash
script/deploy-mainnet.sh deploy par-deployer
```
Reads the keystore, runs the simulation again, shows what it will send, and waits for you to type
`deploy mainnet`. Then it broadcasts and writes `deployments/99901.json` (addresses and the block to
index from). Commit that file: it's the record of what is live.

If the run stops halfway, run it again. A hook already at the mined address is reused, and a hook
that's already linked stops the script before it sends anything.

```bash
script/deploy-mainnet.sh env
```
Prints the app and indexer settings for the deployed addresses.

Verify the source on the explorer (Blockscout). Confirm the API URL on the explorer first:
```bash
forge verify-contract <hook> FeeRampHook --chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/
forge verify-contract <factory> LaunchFactory --chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/
```

## Wire up the app and indexer

1. Run the indexer with the command `env` prints, on a host with a persistent disk, behind HTTPS.
2. Build the app with the `VITE_*` values from `env`, plus `VITE_INDEXER_URL`. With `VITE_FACTORY` set,
   sample mode turns off and the app reads the chain.
3. Host the app (Vercel, Netlify or Cloudflare Pages) with a rewrite of every path to `index.html`,
   so links like `/app/t/0x…` open directly. HTTPS is required for the install prompt.

## Canary

Run these yourselves before telling anyone, each with a few HYPE:

| # | Launch | What it proves |
|---|---|---|
| 1 | 5-minute sale, 2–3 wallets commit, meets its minimum | commit, finalize, pool opens at the clearing price, fee ramp, buy and sell through the Universal Router, claim |
| 2 | 5-minute sale, minimum set above what you commit | the failed path: finalize marks it failed, everyone claims a full refund |
| 3 | sale with a cap you exceed | pro-rata fill and refund of the excess |

For each one, check:
- the token page matches the chain
- the indexer flags the wallets you funded from the deployer
- the explorer shows the locked liquidity

## Not before the audit

Launches hold other people's HYPE during every sale. Keep the site unannounced, and keep the
factory out of public lists, until an external audit of `src/` is done and its findings are fixed.
A fix after the audit means a new deploy: run this guide again and point the app at the new factory.
