export type LaunchState = "sale" | "ramp" | "live" | "failed";
/** [unix seconds, open, high, low, close, volume] in USD */
export type Candle = [number, number, number, number, number, number];

export interface TaxRecipient { to: string; bps: number; isTeam: boolean; label?: string }

export interface Flag {
  kind: "sell" | "transfer";
  who: "dev" | "dev-linked";
  wallet: string;
  to: string;
  amount: number; // tokens
  tx: string;
  block: number;
}

export interface Fairness {
  devShareBps: number;
  saleShareBps: number;
  lpShareBps: number;
  raiseToPoolBps: number;
  teamTaxBps: number;
  /** from the indexer; undefined when not connected */
  devLinkedPct?: number;
  devLinkedWallets?: number;
  /** share of the sale committed by the dev or dev-linked wallets (indexer) */
  devLinkedCommitPct?: number;
  devLinkedCommitters?: number;
  top10Pct?: number;
  top10ClusterPct?: number;
  flags?: Flag[];
}

export interface Launch {
  id: string; // FairLaunch address (sample mode: the token address)
  token: string;
  name: string;
  symbol: string;
  image: string;
  description?: string;
  socials?: { x?: string; telegram?: string; website?: string };
  creator: string;
  createdAt: number; // ms
  state: LaunchState;
  saleStart: number; // ms
  saleEnd: number; // ms
  openTime?: number; // ms
  rampDuration: number; // s
  startFee: number; // pips
  floorFee: number; // pips
  devCliff: number; // s
  devVesting: number; // s
  minRaise: number; // HYPE
  maxRaise: number; // HYPE (0 = uncapped)
  committed: number; // HYPE
  accepted: number; // HYPE
  committers?: number;
  totalSupply: number;
  priceUsd: number;
  priceHype: number;
  /** par: the clearing price every buyer paid in the sale (HYPE per token); unset until it clears */
  parHype?: number;
  mcapUsd: number;
  change24h: number;
  volume24h: number;
  volume1h: number;
  trades24h: number;
  holders?: number;
  liquidityUsd: number;
  candles: Candle[];
  fairness: Fairness;
  tax: TaxRecipient[];
  sample: boolean;
  sampleSource?: string;
  /** Uniswap v4 pool key (live mode) */
  poolKey?: { currency0: `0x${string}`; currency1: `0x${string}`; fee: number; tickSpacing: number; hooks: `0x${string}` };
}

export function stateAt(l: Pick<Launch, "state" | "saleEnd" | "openTime" | "rampDuration">, now: number): LaunchState {
  if (l.state === "failed") return "failed";
  if (now < l.saleEnd && l.state === "sale") return "sale";
  if (l.openTime && now < l.openTime + l.rampDuration * 1000) return "ramp";
  return l.state === "sale" ? "sale" : "live";
}

export function feeAt(l: Pick<Launch, "openTime" | "rampDuration" | "startFee" | "floorFee">, now: number) {
  if (!l.openTime) return l.startFee;
  const e = (now - l.openTime) / 1000;
  if (e <= 0) return l.startFee;
  if (e >= l.rampDuration) return l.floorFee;
  return l.startFee - ((l.startFee - l.floorFee) * e) / l.rampDuration;
}
