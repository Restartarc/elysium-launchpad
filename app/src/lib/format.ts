export const short = (a?: string, n = 4) => (a ? `${a.slice(0, 2 + n)}…${a.slice(-n)}` : "");

export function usd(n: number, opts: { compact?: boolean } = {}) {
  if (!isFinite(n)) return "—";
  const compact = opts.compact ?? Math.abs(n) >= 10_000;
  if (compact) {
    const abs = Math.abs(n);
    const [v, s] = abs >= 1e9 ? [n / 1e9, "B"] : abs >= 1e6 ? [n / 1e6, "M"] : abs >= 1e3 ? [n / 1e3, "K"] : [n, ""];
    return `$${trim(v.toFixed(Math.abs(v) >= 100 ? 0 : 1))}${s}`;
  }
  if (Math.abs(n) >= 1) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  return `$${smallNum(n)}`;
}

/** Prices like 0.00001234 → "0.0₄1234" (zeros compressed like trading terminals). */
export function smallNum(n: number, sig = 4) {
  if (n === 0) return "0";
  if (n >= 0.01) return trim(n.toFixed(4));
  const str = n.toFixed(20);
  const m = str.match(/^0\.(0+)(\d+)/);
  if (!m) return n.toPrecision(sig);
  const zeros = m[1].length;
  const digits = m[2].slice(0, sig).replace(/0+$/, "");
  if (zeros < 4) return `0.${m[1]}${digits}`;
  const sub = String(zeros).split("").map((d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]).join("");
  return `0.0${sub}${digits}`;
}

export function num(n: number, digits = 2) {
  if (!isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${trim((n / 1e9).toFixed(digits))}B`;
  if (abs >= 1e6) return `${trim((n / 1e6).toFixed(digits))}M`;
  if (abs >= 1e3) return `${trim((n / 1e3).toFixed(digits === 2 ? 1 : digits))}K`;
  return trim(n.toFixed(abs < 1 ? 4 : digits));
}

export const hype = (n: number) => `${num(n, n < 10 ? 3 : 2)} HYPE`;
export const pct = (n: number, d = 1) => `${trim(n.toFixed(d))}%`;
export const signedPct = (n: number) => `${n >= 0 ? "+" : ""}${trim(n.toFixed(Math.abs(n) >= 100 ? 0 : 1))}%`;
export const feePct = (pips: number) => `${trim((pips / 10_000).toFixed(2))}%`;
const trim = (s: string) => (s.includes(".") ? s.replace(/\.?0+$/, "") : s);

export function age(ms: number, now = Date.now()) {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return `${Math.floor(s)}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 60) return `${Math.floor(s / 86400)}d`;
  return `${Math.floor(s / (86400 * 30))}mo`;
}

export function countdown(sec: number) {
  if (sec <= 0) return "0s";
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

/** Deterministic 32-bit hash for sample-mode values and identicons. */
export function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const rand = (seed: string, i: number) => (hash(`${seed}:${i}`) % 10_000) / 10_000;
