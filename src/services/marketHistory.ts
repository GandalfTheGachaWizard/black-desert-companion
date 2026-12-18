import { trpc } from "@/services/garmoth/core";
import type { Region } from "@/store/settings";

/**
 * Price / stock / sales history of one market item, like Garmoth's market item page.
 * Source: Garmoth's market tracker (tRPC `market.getUpdates`: [epoch s, price, cumulative total trades, stock] every
 * 8 h for ≤ 30 days, daily beyond), merged with the samples this app records itself on every market refresh (finer
 * detail for the last 24 h) and the live quote. Units sold in a bucket = growth of the cumulative trade counter.
 */
export interface Sample { t: number; price: number; trades: number; stock: number } // t = epoch ms
export type HistRange = "24h" | "7d" | "30d" | "90d";
export const RANGES: { id: HistRange; label: string; days: number; bucketMs: number }[] = [
  { id: "24h", label: "24h", days: 1, bucketMs: 3600_000 },
  { id: "7d", label: "7d", days: 7, bucketMs: 86400_000 },
  { id: "30d", label: "30d", days: 30, bucketMs: 86400_000 },
  { id: "90d", label: "3 months", days: 90, bucketMs: 86400_000 },
];
export const rangeOf = (r: HistRange) => RANGES.find((x) => x.id === r) ?? RANGES[1];

const gRegion = (r: Region) => (r === "asia" ? "sea" : r);

/** Garmoth market tracker samples for the last `days` (oldest first). */
export async function getGarmothUpdates(id: number, sid: number, region: Region, days: number, force = false): Promise<Sample[]> {
  // a day of history only changes every few hours; 1 h keeps it fresh without hammering Garmoth
  const rows = await trpc<[number, number, number, number][]>("market.getUpdates", { mainKey: id, subKey: sid, days, region: gRegion(region) }, { ttl: 3600, force });
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => Array.isArray(r) && r.length >= 4)
    .map(([t, price, trades, stock]) => ({ t: t * 1000, price: Number(price) || 0, trades: Number(trades) || 0, stock: Number(stock) || 0 }));
}

// ------------------------------------------------------------------ own samples (recorded on every market refresh)
const LOCAL_KEY = "bdc-market-samples";
const LOCAL_KEEP_MS = 4 * 86400_000;
const LOCAL_MIN_GAP_MS = 5 * 60_000;
const hasStorage = typeof localStorage !== "undefined";
type LocalStore = Record<string, [number, number, number, number][]>; // key → [t, price, trades, stock]
let local: LocalStore | null = null;
const loadLocal = (): LocalStore => {
  if (local) return local;
  try { local = hasStorage ? JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "{}") : {}; } catch { local = {}; }
  return local!;
};
export const sampleKey = (region: string, id: number, sid: number) => `${region}:${id}:${sid}`;

/** Remember a live quote (price, cumulative trades, stock); at most one per 5 min per item, 4 days kept. */
export function recordSample(key: string, s: Sample, now = Date.now()) {
  if (!s.price && !s.trades) return;
  const st = loadLocal();
  const list = (st[key] ?? []).filter((x) => now - x[0] < LOCAL_KEEP_MS);
  const last = list[list.length - 1];
  if (last && s.t - last[0] < LOCAL_MIN_GAP_MS) list[list.length - 1] = [s.t, s.price, s.trades, s.stock];
  else list.push([s.t, s.price, s.trades, s.stock]);
  st[key] = list;
  // drop items not refreshed for 4 days
  for (const k of Object.keys(st)) if (!st[k].length || now - st[k][st[k].length - 1][0] > LOCAL_KEEP_MS) delete st[k];
  if (hasStorage) try { localStorage.setItem(LOCAL_KEY, JSON.stringify(st)); } catch { /* quota */ }
}
export function localSamples(key: string): Sample[] {
  return (loadLocal()[key] ?? []).map(([t, price, trades, stock]) => ({ t, price, trades, stock }));
}

// ------------------------------------------------------------------ maths (pure)
/** Merge sources, oldest first; samples closer than 60 s collapse (the later wins). */
export function mergeSamples(...lists: Sample[][]): Sample[] {
  const all = lists.flat().filter((s) => Number.isFinite(s.t) && s.t > 0).sort((a, b) => a.t - b.t);
  const out: Sample[] = [];
  for (const s of all) {
    const last = out[out.length - 1];
    if (last && s.t - last.t < 60_000) out[out.length - 1] = s;
    else out.push(s);
  }
  return out;
}

export interface Bucket { t: number; sold: number | null; price: number | null; stock: number | null }
export interface HistoryView {
  points: Sample[]; // inside the range
  buckets: Bucket[]; // sold per hour (24h) or per day
  sold: number | null; // units sold in the range
  soldPerDay: number | null;
  change: number | null; // % price change over the range
  low: number | null; high: number | null; avg: number | null;
  stockNow: number | null; stockAvg: number | null;
}

/**
 * Slice `samples` to the range ending `now` and aggregate units sold per bucket. Trades are a cumulative counter, so the
 * sale between two samples is their difference (a counter reset or a gap shows as no data, never negative). The sample
 * just before the range start is used as the baseline so the first bucket isn't lost.
 */
export function historyView(samples: Sample[], range: HistRange, now = Date.now()): HistoryView {
  const { days, bucketMs } = rangeOf(range);
  const from = now - days * 86400_000;
  const sorted = [...samples].sort((a, b) => a.t - b.t);
  const inRange = sorted.filter((s) => s.t >= from && s.t <= now + 60_000);
  const before = sorted.filter((s) => s.t < from).pop();
  const chain = before ? [before, ...inRange] : inRange;

  const start = Math.floor(from / bucketMs) * bucketMs;
  const n = Math.max(1, Math.ceil((now - start) / bucketMs));
  const buckets: Bucket[] = Array.from({ length: n }, (_, i) => ({ t: start + i * bucketMs, sold: null, price: null, stock: null }));
  const at = (t: number) => Math.min(n - 1, Math.max(0, Math.floor((t - start) / bucketMs)));
  let sold: number | null = null;
  for (let i = 1; i < chain.length; i++) {
    if (chain[i].t <= from) continue; // that interval ended before the range
    const d = chain[i].trades - chain[i - 1].trades;
    if (!(d >= 0) || !chain[i - 1].trades) continue;
    // spread a delta that spans several buckets evenly over them (Garmoth's 8 h / daily samples into hourly buckets)
    const a = Math.max(chain[i - 1].t, from), b = chain[i].t;
    const first = at(a), last = at(b);
    const span = Math.max(1, last - first + 1);
    for (let k = first; k <= last; k++) buckets[k].sold = (buckets[k].sold ?? 0) + d / span;
    sold = (sold ?? 0) + d;
  }
  for (const s of inRange) {
    const b = buckets[at(s.t)];
    b.price = s.price || b.price;
    b.stock = s.stock;
  }
  const prices = inRange.map((s) => s.price).filter((p) => p > 0);
  const stocks = inRange.map((s) => s.stock);
  const startPrice = sorted.filter((x) => x.t <= from && x.price > 0).pop()?.price;
  const first = startPrice || prices[0];
  const lastPrice = prices[prices.length - 1];
  const spanDays = chain.length > 1 ? (chain[chain.length - 1].t - Math.max(chain[0].t, from)) / 86400_000 : 0;
  return {
    // carry the last value before the range to its left edge so the lines span the whole range
    points: before && (!inRange.length || inRange[0].t > from) ? [{ ...before, t: from }, ...inRange] : inRange,
    buckets,
    sold: sold === null ? null : Math.round(sold),
    soldPerDay: sold === null || spanDays < 0.25 ? null : sold / spanDays,
    change: first && lastPrice ? ((lastPrice - first) / first) * 100 : null,
    low: prices.length ? Math.min(...prices) : null,
    high: prices.length ? Math.max(...prices) : null,
    avg: prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null,
    stockNow: stocks.length ? stocks[stocks.length - 1] : null,
    stockAvg: stocks.length ? stocks.reduce((a, b) => a + b, 0) / stocks.length : null,
  };
}
