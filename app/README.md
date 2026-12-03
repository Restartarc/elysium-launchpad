# Par: the launchpad app

Par is the frontend for the fair-launch contracts in this repo. It's a React + Vite PWA with a floating left rail and a Pons-style launches board. Every icon has a custom tooltip, and token rows carry gmgn-style metric badges.

**"Every buyer pays par."** The brand mark is an equals sign: two bars of equal length, the top one lit in orange. It stands for one clearing price for every buyer.

## Run

```bash
npm install
npm run dev
```

With no factory configured, the app runs in **sample mode**. Real Elysium coins stand in for launches. Their names, images, prices and hourly candles are real, snapshotted from GeckoTerminal by `scripts/snapshot.mjs`, with images saved to `public/sample/`. Their sale states and fairness figures are illustrative, and every one is marked "Sample".

**Live mode.** Set these in `.env.local`:

| Variable | Value |
|---|---|
| `VITE_CHAIN_ID` | `99901` Elysium · `99801` testnet · `31337` anvil |
| `VITE_RPC_URL` | RPC endpoint (defaults to the chain's public RPC) |
| `VITE_FACTORY` | LaunchFactory address. Setting it turns sample mode off. |
| `VITE_FROM_BLOCK` | The factory's deploy block |
| `VITE_INDEXER_URL` | fairidx URL, for dev-linked share, clusters and sell flags (optional) |
| `VITE_ROUTER` / `VITE_ROUTER_KIND` | Trading. `universal` = Uniswap Universal Router (Elysium: `0x1B341FDD55d56F8E08409A2C25DDFad93Eb03C1a`). `test` = the repo's TestRouter (local). |
| `VITE_UR_HOP_PRICE` | Leave unset. The Universal Router on Elysium takes the swap params without `minHopPriceX36` (verified on a mainnet fork). |

On chain `31337` the wallet picker also offers anvil's unlocked test accounts, so every flow can be clicked through without an extension. They're never offered on Elysium.

## What's on-chain, and how

- **Token metadata** (image, description, links) goes in one `LaunchMetadata` event emitted by the factory at creation. The image is resized in the browser to a 256px WebP and embedded as a `data:` URI, so there's no IPFS or server involved, and it can't be swapped after launch.
- **Prices** come from the pool's `slot0`, read through `PoolManager.extsload`. **Candles** come from the pool's `Swap` events.
- **Clock:** sale, ramp and vesting states follow the chain's block time, not the browser's.

## Tested

Testing used the in-app browser plus Chrome:
- **Every route at 375px and desktop width:** no horizontal overflow, no console errors.
- **Local chain (anvil), through the UI:** create a launch with an image upload, commit, finalize, buy during the fee ramp, claim, sell. The indexer flagged the dev-funded sybils at 37.5% of the sale.
- **Elysium mainnet fork, against the real PoolManager, Universal Router and Permit2:** buy and sell through the UI.
- **PWA, in Chrome:** the service worker activates and precaches the app. With the server stopped, an unvisited route still loads offline. The manifest has 192/512 and maskable icons, plus shortcuts.

## Scripts

| Command | What it does |
|---|---|
| `node scripts/snapshot.mjs` | Refreshes the sample data from GeckoTerminal. It's throttled to the free API's limits. |
| `node scripts/icons.mjs` | Regenerates the PWA icons and the social card from the mark. |
| `npm run build` | Production build plus the service worker, in `dist/`. |
