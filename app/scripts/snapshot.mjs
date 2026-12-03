// Snapshot real Elysium coins from GeckoTerminal for the app's sample mode.
// Writes src/data/sample.json: tokens (real name, ticker, image, market data, pool, created time)
// plus hourly candles. Images stay on GeckoTerminal's CDN and are runtime-cached by the service worker.
//   node scripts/snapshot.mjs
// The free API allows ~30 calls/min, so calls are spaced 2.5s apart.
import { writeFileSync, mkdirSync } from "node:fs";

const API = "https://api.geckoterminal.com/api/v2";
const NET = "elysium";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await fetch(API + path, { headers: { accept: "application/json" } });
    if (r.status === 429) { await sleep(15000); continue; }
    if (!r.ok) throw new Error(`${r.status} ${path}`);
    await sleep(2500);
    return r.json();
  }
  throw new Error(`rate limited: ${path}`);
}

const realImage = (u) => u && !/missing/.test(u);
const pools = new Map();
const tokens = new Map();

for (const path of [
  `/networks/${NET}/pools?page=1&sort=h24_volume_usd_desc&include=base_token,dex`,
  `/networks/${NET}/pools?page=2&sort=h24_volume_usd_desc&include=base_token,dex`,
  `/networks/${NET}/new_pools?page=1&include=base_token,dex`,
  `/networks/${NET}/trending_pools?page=1&include=base_token,dex`,
]) {
  const d = await get(path);
  for (const inc of d.included || []) if (inc.type === "token") tokens.set(inc.id, inc.attributes);
  for (const p of d.data || []) {
    const bt = p.relationships.base_token.data.id;
    const t = tokens.get(bt);
    if (!t || !realImage(t.image_url)) continue;
    if (["WHYPE", "HYPE", "USDC", "USDT0", "USDT", "kHYPE", "UETH", "UBTC"].includes(t.symbol)) continue;
    const key = t.address.toLowerCase();
    if (pools.has(key)) continue;
    const a = p.attributes;
    pools.set(key, {
      token: t.address, name: t.name, symbol: t.symbol, image: t.image_url,
      pool: a.address, dex: p.relationships.dex.data.id, createdAt: a.pool_created_at,
      priceUsd: Number(a.base_token_price_usd), priceHype: Number(a.base_token_price_quote_token),
      fdvUsd: Number(a.fdv_usd || 0), mcapUsd: Number(a.market_cap_usd || a.fdv_usd || 0),
      change24h: Number(a.price_change_percentage?.h24 || 0), change1h: Number(a.price_change_percentage?.h1 || 0),
      volume24h: Number(a.volume_usd?.h24 || 0), volume1h: Number(a.volume_usd?.h1 || 0),
      buys24h: a.transactions?.h24?.buys || 0, sells24h: a.transactions?.h24?.sells || 0,
      liquidityUsd: Number(a.reserve_in_usd || 0),
    });
  }
  console.log(path, "->", pools.size, "tokens with real images");
}

const list = [...pools.values()].sort((a, b) => b.mcapUsd - a.mcapUsd).slice(0, 36);
for (const [i, t] of list.entries()) {
  try {
    const d = await get(`/networks/${NET}/pools/${t.pool}/ohlcv/hour?aggregate=1&limit=168&currency=usd`);
    t.candles = (d.data?.attributes?.ohlcv_list || []).map(([ts, o, h, l, c, v]) => [ts, o, h, l, c, v]).reverse();
  } catch (e) {
    t.candles = [];
  }
  console.log(`candles ${i + 1}/${list.length} ${t.symbol}: ${t.candles.length}`);
}

let hype = null;
try {
  const d = await get(`/networks/${NET}/tokens/0xba876237b0f021a6c6d852d6c26e107997cc5e81`);
  hype = { image: d.data.attributes.image_url, priceUsd: Number(d.data.attributes.price_usd) };
} catch {}

mkdirSync(new URL("../src/data/", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../src/data/sample.json", import.meta.url),
  JSON.stringify({ source: "GeckoTerminal (Elysium)", takenAt: new Date().toISOString(), hype, tokens: list.filter((t) => t.candles.length >= 12) }),
);
console.log("wrote", list.length, "tokens");
