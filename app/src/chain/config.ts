import { defineChain, type Address } from "viem";

const env = import.meta.env;

export const elysium = defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.elysium.kinetiq.xyz"] } },
  blockExplorers: { default: { name: "Elysium Explorer", url: "https://elysium.kinetiq.xyz" } },
});

export const elysiumTestnet = defineChain({
  id: 99801,
  name: "Elysium Testnet",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: ["https://testnet-rpc.elysium.kinetiq.xyz"] } },
  blockExplorers: { default: { name: "Elysium Testnet Explorer", url: "https://elysium.kinetiq.xyz/testnet-explorer" } },
  testnet: true,
});

export const localChain = defineChain({
  id: 31337,
  name: "Local (anvil)",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
  testnet: true,
});

const chains = { 99901: elysium, 99801: elysiumTestnet, 31337: localChain } as const;
const chainId = Number(env.VITE_CHAIN_ID || 99901) as keyof typeof chains;

export const CHAIN = chains[chainId] ?? elysium;
export const RPC_URL: string = env.VITE_RPC_URL || CHAIN.rpcUrls.default.http[0];
export const FACTORY = (env.VITE_FACTORY || "") as Address | "";
export const FROM_BLOCK = BigInt(env.VITE_FROM_BLOCK || 0);
export const INDEXER_URL: string = env.VITE_INDEXER_URL || "";
/** Swap router for trading. "test" = the repo's TestRouter (local/testnet), "universal" = Uniswap's Universal Router. */
export const ROUTER = (env.VITE_ROUTER || "") as Address | "";
export const ROUTER_KIND: "test" | "universal" = env.VITE_ROUTER_KIND === "test" ? "test" : "universal";
export const PERMIT2 = "0x000000000022D473030F116dDEE9F6B43aC78BA3" as Address;
/** Sample mode until a factory is configured: real Elysium coins stand in for launches. */
export const SAMPLE_MODE = !FACTORY;
export const HAS_EXPLORER = !!CHAIN.blockExplorers?.default.url;
export const explorerAddress = (a: string) => `${CHAIN.blockExplorers?.default.url ?? ""}/address/${a}`;
export const explorerTx = (h: string) => `${CHAIN.blockExplorers?.default.url ?? ""}/tx/${h}`;

/** Public source repository (e.g. https://github.com/org/repo). When set, every claim on /app/verify links to
 *  the exact lines at the commit this build came from. */
export const SOURCE_URL: string = (env.VITE_SOURCE_URL || "").replace(/\/$/, "");
/** Official X account, linked from the site footer with rel="me". */
export const X_URL: string = env.VITE_X_URL || "";
export const EXPLORER_URL: string = CHAIN.blockExplorers?.default.url ?? "";
export const UNISWAP_POOL_MANAGER = "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1";
