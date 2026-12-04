import { encodeAbiParameters, formatEther, keccak256, parseAbiItem, type Address, type Hex } from "viem";
import { erc20Abi, factoryAbi, launchAbi, poolManagerAbi } from "./abi";
import { FACTORY, FROM_BLOCK, INDEXER_URL } from "./config";
import { publicClient } from "./wallet";
import type { Candle, Launch, LaunchState, TaxRecipient } from "../data/types";

const STATES: LaunchState[] = ["sale", "live", "failed"];
const pmAbiExtra = [parseAbiItem("function poolManager() view returns (address)")] as const;
type PoolKey = { currency0: Address; currency1: Address; fee: number; tickSpacing: number; hooks: Address };

export const poolId = (k: PoolKey) =>
  keccak256(encodeAbiParameters(
    [{ type: "address" }, { type: "address" }, { type: "uint24" }, { type: "int24" }, { type: "address" }],
    [k.currency0, k.currency1, k.fee, k.tickSpacing, k.hooks],
  ));

/** HYPE per token from the pool's sqrtPriceX96 (token0 = HYPE, token1 = launch token, both 18 decimals). */
const hypePerToken = (sqrtPriceX96: bigint) => {
  const p = Number(sqrtPriceX96) / 2 ** 96;
  return p ? 1 / (p * p) : 0;
};

async function slot0(pm: Address, id: Hex) {
  const slot = keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [id, 6n]));
  const word = await publicClient.readContract({ address: pm, abi: poolManagerAbi, functionName: "extsload", args: [slot] });
  return BigInt(word) & ((1n << 160n) - 1n);
}

let hypeUsd = 0;
export async function refreshHypeUsd() {
  try {
    const r = await fetch("https://api.geckoterminal.com/api/v2/simple/networks/elysium/token_price/0xba876237b0f021a6c6d852d6c26e107997cc5e81");
    const j = await r.json();
    const v = Number(Object.values(j.data.attributes.token_prices)[0]);
    if (v > 0) hypeUsd = v;
  } catch {}
  return hypeUsd;
}
export const getHypeUsd = () => hypeUsd;

function parseMetadata(uri: string): { image?: string; description?: string; socials?: Launch["socials"] } {
  try {
    const json = uri.startsWith("data:application/json;base64,") ? atob(uri.split(",")[1])
      : uri.startsWith("data:application/json,") ? decodeURIComponent(uri.slice("data:application/json,".length)) : "";
    if (!json) return {};
    const m = JSON.parse(json);
    const safe = (u?: string) => (typeof u === "string" && /^(https:\/\/|data:image\/(webp|png|jpeg);base64,)/.test(u) ? u : undefined);
    return {
      image: safe(m.image),
      description: typeof m.description === "string" ? m.description.slice(0, 500) : undefined,
      socials: { x: safe(m.x), telegram: safe(m.telegram), website: safe(m.website) },
    };
  } catch { return {}; }
}

async function indexerSummary(launch: string) {
  if (!INDEXER_URL) return null;
  try {
    const r = await fetch(`${INDEXER_URL.replace(/\/$/, "")}/launch/${launch.toLowerCase()}`);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

function bucketCandles(points: { t: number; p: number; v: number }[], bucket: number): Candle[] {
  const out: Candle[] = [];
  for (const { t, p, v } of points) {
    const b = Math.floor(t / bucket) * bucket;
    const last = out[out.length - 1];
    if (last && last[0] === b) { last[2] = Math.max(last[2], p); last[3] = Math.min(last[3], p); last[4] = p; last[5] += v; }
    else out.push([b, last ? last[4] : p, Math.max(p, last ? last[4] : p), Math.min(p, last ? last[4] : p), p, v]);
  }
  return out;
}

export async function loadLaunch(addr: Address, created: { block: bigint; dev: Address; token: Address }, meta?: string): Promise<Launch> {
  const read = <T>(functionName: string, args: unknown[] = []) =>
    publicClient.readContract({ address: addr, abi: launchAbi, functionName: functionName as never, args: args as never }) as Promise<T>;
  const [cfg, card, tax, st, total, accepted, open, key, pm] = await Promise.all([
    read<Record<string, bigint | number | Address>>("config"), read<Record<string, bigint | number | Address>>("fairnessCard"),
    read<{ to: Address; bps: number; isTeam: boolean }[]>("taxRecipients"), read<number>("state"),
    read<bigint>("totalCommitted"), read<bigint>("acceptedRaise"), read<bigint>("openTime"), read<PoolKey>("poolKey"),
    publicClient.readContract({ address: addr, abi: pmAbiExtra, functionName: "poolManager" }),
  ]);
  const [name, symbol, supplyRaw, createdBlock] = await Promise.all([
    publicClient.readContract({ address: created.token, abi: erc20Abi, functionName: "name" }),
    publicClient.readContract({ address: created.token, abi: erc20Abi, functionName: "symbol" }),
    publicClient.readContract({ address: created.token, abi: erc20Abi, functionName: "totalSupply" }),
    publicClient.getBlock({ blockNumber: created.block }),
  ]);
  const state = STATES[st] ?? "sale";
  const id = poolId(key);
  const usd = getHypeUsd();
  let priceHype = 0, candles: Candle[] = [], volume24h = 0, volume1h = 0, trades24h = 0;
  if (state === "live") {
    priceHype = hypePerToken(await slot0(pm, id));
    const swaps = await publicClient.getLogs({ address: pm, event: poolManagerAbi[1], args: { id }, fromBlock: created.block });
    const blocks = [...new Set(swaps.map((s) => s.blockNumber!))];
    const times = new Map(await Promise.all(blocks.map(async (b) => [b, Number((await publicClient.getBlock({ blockNumber: b })).timestamp)] as const)));
    const now = Date.now() / 1000;
    const pts = swaps.map((s) => {
      const t = times.get(s.blockNumber!)!;
      const v = Math.abs(Number(formatEther(s.args.amount0! < 0n ? -s.args.amount0! : s.args.amount0!)));
      if (t > now - 86400) { volume24h += v * usd; trades24h++; }
      if (t > now - 3600) volume1h += v * usd;
      return { t, p: hypePerToken(s.args.sqrtPriceX96!) * usd, v: v * usd };
    });
    candles = bucketCandles(pts, 300);
    if (!candles.length && priceHype) candles = [[Math.floor(Number(open)), priceHype * usd, priceHype * usd, priceHype * usd, priceHype * usd, 0]];
  }
  const supply = Number(formatEther(supplyRaw));
  const ix = await indexerSummary(addr);
  const m = meta ? parseMetadata(meta) : {};
  const n = (x: unknown) => Number(x);
  return {
    id: addr, token: created.token, name, symbol, image: m.image ?? "", description: m.description, socials: m.socials,
    creator: created.dev, createdAt: Number(createdBlock.timestamp) * 1000, state,
    saleStart: n(cfg.saleStart) * 1000, saleEnd: n(cfg.saleEnd) * 1000, openTime: n(open) ? n(open) * 1000 : undefined,
    rampDuration: n(cfg.rampDuration), startFee: n(cfg.startFee), floorFee: n(cfg.floorFee), devCliff: n(cfg.devCliff), devVesting: n(cfg.devVesting),
    minRaise: Number(formatEther(cfg.minRaise as bigint)), maxRaise: Number(formatEther(cfg.maxRaise as bigint)),
    committed: Number(formatEther(total)), accepted: Number(formatEther(accepted)),
    totalSupply: supply, priceHype, priceUsd: priceHype * usd, mcapUsd: priceHype * usd * supply,
    parHype: state === "live" && (cfg.saleSupply as bigint) > 0n ? Number(formatEther(accepted)) / Number(formatEther(cfg.saleSupply as bigint)) : undefined,
    change24h: candles.length > 1 ? ((candles[candles.length - 1][4] - candles[0][1]) / candles[0][1]) * 100 : 0,
    volume24h, volume1h, trades24h, holders: ix?.holders, committers: ix?.committers, liquidityUsd: 0, candles,
    fairness: {
      devShareBps: n(card.devShareBps), saleShareBps: n(card.saleShareBps), lpShareBps: n(card.lpShareOfSupplyBps),
      raiseToPoolBps: n(card.raiseToPoolBps), teamTaxBps: n(card.teamTaxBps),
      devLinkedPct: ix?.devLinkedPct, devLinkedWallets: ix?.devLinkedWallets, devLinkedCommitPct: ix?.devLinkedCommitPct, devLinkedCommitters: ix?.devLinkedCommitters, top10Pct: ix?.top10Pct, top10ClusterPct: ix?.top10ClusterPct,
      flags: ix?.flags?.map((f: Record<string, string | number>) => ({ ...f, amount: Number(BigInt(f.amount as string) / 10n ** 18n) })),
    },
    tax: tax.map((t): TaxRecipient => ({ to: t.to, bps: t.bps, isTeam: t.isTeam })),
    sample: false,
    poolKey: { ...key, fee: Number(key.fee), tickSpacing: Number(key.tickSpacing) },
  };
}

export async function loadAllLaunches(): Promise<Launch[]> {
  if (!FACTORY) return [];
  await refreshHypeUsd();
  const [created, metas] = await Promise.all([
    publicClient.getLogs({ address: FACTORY as Address, event: factoryAbi[0], fromBlock: FROM_BLOCK }),
    publicClient.getLogs({ address: FACTORY as Address, event: factoryAbi[1], fromBlock: FROM_BLOCK }),
  ]);
  const meta = new Map(metas.map((m) => [m.args.launch!.toLowerCase(), m.args.uri!]));
  const all = await Promise.all(created.map((c) =>
    loadLaunch(c.args.launch!, { block: c.blockNumber!, dev: c.args.dev!, token: c.args.token! }, meta.get(c.args.launch!.toLowerCase()))
      .catch((e) => { console.warn("launch", c.args.launch, e); return null; })));
  return all.filter((x): x is Launch => !!x);
}
