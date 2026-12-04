import { rand } from "../lib/format";
import { asset } from "../components/icons";
import type { Candle, Launch } from "./types";

const BURN = "0x000000000000000000000000000000000000dead";

/** Sample mode: real Elysium coins (names, images, prices, candles from GeckoTerminal) stand in for
 *  Par launches. Their fairness figures and sale states are illustrative, generated per coin, and
 *  every sample coin is labelled as such in the UI. */
type Snapshot = typeof import("./sample.json");
let raw: Snapshot;
export const SAMPLE_INFO = { source: "", takenAt: "", hypeUsd: 0 };

function creatorFor(seed: string) {
  let h = "";
  for (let i = 0; i < 5; i++) h += Math.floor(rand(seed, 100 + i) * 0xffffffff).toString(16).padStart(8, "0");
  return `0x${h}`;
}

/** Loads the snapshot on demand so it never weighs on live-mode bundles. */
export async function sampleLaunches(now = Date.now()): Promise<Launch[]> {
  raw = (await import("./sample.json")).default as Snapshot;
  Object.assign(SAMPLE_INFO, { source: raw.source, takenAt: raw.takenAt, hypeUsd: raw.hype?.priceUsd ?? 0 });
  const toks = [...raw.tokens].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  return toks.map((t, i): Launch => {
    const seed = t.token.toLowerCase();
    const r = (k: number) => rand(seed, k);
    // the two newest coins are shown mid-sale, the next one inside its fee ramp, the rest live
    const state = i < 2 ? "sale" : "live";
    const created = +new Date(t.createdAt);
    const saleMinutes = [18, 47][i] ?? 5;
    const saleEnd = state === "sale" ? now + saleMinutes * 60_000 - Math.floor(r(1) * 40) * 1000 : created + 5 * 60_000;
    const openTime = state === "sale" ? undefined : i === 2 ? now - 70_000 : saleEnd;
    const rampDuration = 300;
    const devBps = [500, 800, 1000, 1500, 2000][Math.floor(r(2) * 5)];
    const teamTaxBps = r(3) < 0.35 ? [2500, 4000, 5000][Math.floor(r(4) * 3)] : 0;
    const linked = r(5) < 0.3 ? 2 + r(6) * 12 : r(5) < 0.55 ? r(6) * 3 : 0;
    const top10 = 12 + r(7) * 38;
    const committed = state === "sale" ? 40 + r(8) * 400 : (t.liquidityUsd / (SAMPLE_INFO.hypeUsd || 60)) * 0.6;
    const candles = (t.candles as Candle[]).map((c) => c.map(Number) as Candle);
    const flags = linked > 5 && r(9) < 0.6
      ? [{ kind: "sell" as const, who: "dev-linked" as const, wallet: creatorFor(seed + "s"), to: "0x0000000000000000000000000000000000000000", amount: 4_000_000 + r(10) * 20_000_000, tx: "", block: 0 }]
      : [];
    return {
      id: t.token, token: t.token, name: t.name, symbol: t.symbol, image: asset(t.image),
      creator: creatorFor(seed), createdAt: state === "sale" ? now - (saleMinutes > 20 ? 8 : 3) * 60_000 : created,
      state, saleStart: state === "sale" ? now - 4 * 60_000 : created, saleEnd, openTime, rampDuration,
      startFee: 300_000, floorFee: [5_000, 10_000, 10_000, 20_000][Math.floor(r(11) * 4)],
      devCliff: 86_400, devVesting: 30 * 86_400,
      minRaise: 1, maxRaise: r(12) < 0.4 ? Math.round(committed * 0.8) : 0,
      committed, accepted: committed, committers: 12 + Math.floor(r(13) * 300),
      totalSupply: 1_000_000_000,
      priceUsd: state === "sale" ? 0 : t.priceUsd, priceHype: state === "sale" ? 0 : t.priceHype,
      parHype: state === "sale" ? undefined : t.priceHype / [0.42, 0.78, 1.3, 2.1, 3.6, 6.2][Math.floor(r(16) * 6)],
      mcapUsd: state === "sale" ? 0 : t.mcapUsd, change24h: state === "sale" ? 0 : t.change24h,
      volume24h: state === "sale" ? 0 : t.volume24h, volume1h: state === "sale" ? 0 : t.volume1h,
      trades24h: state === "sale" ? 0 : t.buys24h + t.sells24h,
      holders: state === "sale" ? undefined : 40 + Math.floor(r(14) * 2400),
      liquidityUsd: t.liquidityUsd, candles: state === "sale" ? [] : candles,
      fairness: {
        devShareBps: devBps, saleShareBps: 5000, lpShareBps: 10000 - 5000 - devBps,
        raiseToPoolBps: [5000, 7000, 8000, 10000][Math.floor(r(15) * 4)], teamTaxBps,
        devLinkedPct: linked, devLinkedWallets: linked ? 1 + Math.floor(linked / 2) : 0,
        devLinkedCommitPct: state === "sale" ? linked * 1.6 : undefined, devLinkedCommitters: state === "sale" && linked ? 1 + Math.floor(linked / 2) : undefined,
        top10Pct: top10, top10ClusterPct: top10 + linked * 0.8, flags,
      },
      tax: teamTaxBps
        ? [{ to: BURN, bps: 10000 - teamTaxBps, isTeam: false }, { to: creatorFor(seed), bps: teamTaxBps, isTeam: true }]
        : [{ to: BURN, bps: 6000, isTeam: false }, { to: creatorFor(seed + "b"), bps: 4000, isTeam: false, label: "Buyback" }],
      sample: true, sampleSource: (t as { imageSource?: string }).imageSource,
    };
  });
}
