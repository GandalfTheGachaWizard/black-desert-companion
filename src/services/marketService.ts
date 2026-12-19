import { getText, throttle } from "@/services/http";
import type { Region } from "@/store/settings";
import seed from "@/data/market-seed.json";

/**
 * Central Market adapter. Source: arsha.io (a public, read-only mirror of Pearl Abyss's official market API).
 * Read-only by design: no login, no buying/selling. Every call is rate-limited, cached on disk, and falls back
 * to the bundled snapshot (src/data/market-seed.json, real prices taken at build time) when offline.
 */
const ARSHA = "https://api.arsha.io";
const QUOTE_TTL = 10 * 60;
const HISTORY_TTL = 3 * 3600;
const DB_TTL = 7 * 86400;
const ARSHA_REGION: Record<Region, string> = {
  eu: "eu", na: "na", sa: "sa", mena: "mena", asia: "sea", jp: "jp", kr: "kr", ru: "ru", tw: "tw", console_eu: "console_eu", console_na: "console_na",
};
const r = (region: Region) => ARSHA_REGION[region] ?? "eu";
export const arshaRegion = r;

export interface Band {
  id: number; sid: number; name: string; minEnhance: number; maxEnhance: number;
  basePrice: number; currentStock: number; totalTrades: number; priceMin: number; priceMax: number;
  lastSoldPrice: number; lastSoldTime: number;
}
export interface Quote extends Band { bands: Band[] }
export interface HistoryPoint { t: number; price: number } // t = epoch ms
export interface Order { price: number; sellers: number; buyers: number }
export interface ItemInfo { id: number; name: string; grade: number }

export const GRADE_COLORS = ["#c8c8c8", "#8bd16a", "#5aa6f0", "#e8c34a", "#e8743a", "#e04848"];

/** Market tax: 35% base; Value Pack returns +30% of the remainder (65% × 1.30 = 84.5% kept),
 *  Merchant's Ring +5%, family fame +0.5 / 1 / 1.5% at 1000 / 4000 / 7000 fame. */
export function netAfterTax(price: number, o: { valuePack: boolean; merchantRing: boolean; familyFame?: number }): number {
  const fame = o.familyFame ?? 0;
  const fameBonus = fame >= 7000 ? 0.015 : fame >= 4000 ? 0.01 : fame >= 1000 ? 0.005 : 0;
  const mult = 1 + (o.valuePack ? 0.3 : 0) + (o.merchantRing ? 0.05 : 0) + fameBonus;
  return price * 0.65 * mult;
}
export const keptShare = (o: { valuePack: boolean; merchantRing: boolean; familyFame?: number }) => netAfterTax(1, o);

/** Pearl Abyss's market CDN icon (market items); Garmoth's item art as a fallback for the rest. */
export const itemIcon = (id: number) => `https://s1.pearlcdn.com/NAEU/TradeMarket/Common/img/BDO/item/${id}.png`;
export const itemIconFallback = (id: number) => `https://assets.garmoth.com/items/${id}.webp`;

async function arsha<T>(path: string, ttl: number, force = false): Promise<{ data: T; fetchedAt: number; stale: boolean }> {
  await throttle("arsha", 4);
  const res = await getText(`${ARSHA}${path}`, { ttl, force });
  return { data: JSON.parse(res.body) as T, fetchedAt: res.fetchedAt * 1000, stale: res.stale };
}

const asList = <T,>(x: T | T[]): T[] => (Array.isArray(x) ? x : [x]);

// ------------------------------------------------------------------ item database (~70k items, cached a week)
let dbPromise: Promise<Map<number, ItemInfo>> | null = null;
export function itemDb(): Promise<Map<number, ItemInfo>> {
  dbPromise ??= arsha<{ id: number; name: string; grade?: number }[]>("/util/db?name=all&lang=en", DB_TTL)
    .then(({ data }) => new Map(data.filter((d) => d.name).map((d) => [d.id, { id: d.id, name: d.name, grade: d.grade ?? 0 }])))
    .catch(() => {
      dbPromise = null;
      return new Map(Object.values(seed.items).map((i) => [i.id, { id: i.id, name: i.name, grade: i.grade }]));
    });
  return dbPromise;
}

export async function searchItems(text: string, limit = 40): Promise<ItemInfo[]> {
  const t = text.toLowerCase().trim();
  if (t.length < 2) return [];
  const db = await itemDb();
  const exact: ItemInfo[] = [], starts: ItemInfo[] = [], contains: ItemInfo[] = [];
  for (const it of db.values()) {
    const n = it.name.toLowerCase();
    if (n === t) exact.push(it);
    else if (n.startsWith(t)) starts.push(it);
    else if (n.includes(t)) contains.push(it);
  }
  const by = (a: ItemInfo, b: ItemInfo) => a.name.length - b.name.length || a.id - b.id;
  return [...exact, ...starts.sort(by), ...contains.sort(by)].slice(0, limit);
}

export async function itemName(id: number): Promise<string> {
  return (await itemDb()).get(id)?.name ?? `Item ${id}`;
}

// ------------------------------------------------------------------ quotes
export interface QuotesResult { quotes: Map<number, Band[]>; fetchedAt: number; stale: boolean; fromSeed: number[] }

/** Current price/stock bands for many items (batched 30 ids per call). */
export async function getQuotes(ids: number[], region: Region, force = false, ttl = QUOTE_TTL): Promise<QuotesResult> {
  const uniq = [...new Set(ids.map(Number))].sort((a, b) => a - b);
  const quotes = new Map<number, Band[]>();
  let fetchedAt = Date.now(), stale = false;
  const fromSeed: number[] = [];
  for (let k = 0; k < uniq.length; k += 30) {
    const chunk = uniq.slice(k, k + 30);
    try {
      const res = await arsha<Band | Band[] | (Band | Band[])[]>(`/v2/${r(region)}/GetWorldMarketSubList?id=${chunk.join(",")}&lang=en`, ttl, force);
      fetchedAt = Math.min(fetchedAt, res.fetchedAt);
      stale ||= res.stale;
      if (chunk.length === 1) quotes.set(chunk[0], asList(res.data as Band | Band[]));
      else for (const entry of asList(res.data as (Band | Band[])[])) for (const b of asList(entry)) quotes.set(b.id, [...(quotes.get(b.id) ?? []), b]);
    } catch {
      stale = true;
      for (const id of chunk) {
        const s = (seed.quotes as Record<string, Band[]>)[String(id)];
        if (s) { quotes.set(id, s); fromSeed.push(id); }
      }
    }
  }
  return { quotes, fetchedAt, stale, fromSeed };
}

export function quoteFor(bands: Band[] | undefined, enh = 0): Quote | null {
  if (!bands?.length) return null;
  const b = bands.find((x) => x.minEnhance <= enh && enh <= x.maxEnhance) ?? bands.find((x) => x.sid === enh) ?? bands[0];
  return { ...b, bands };
}
export const maxEnhance = (bands: Band[] | undefined) => Math.max(0, ...(bands ?? []).map((b) => b.maxEnhance));

// ------------------------------------------------------------------ history / orders / hot
/** ~90 daily prices, oldest first. */
export async function getHistory(id: number, sid: number, region: Region, force = false): Promise<HistoryPoint[]> {
  try {
    const res = await arsha<{ history?: Record<string, number> } | { history?: Record<string, number> }[]>(
      `/v2/${r(region)}/GetMarketPriceInfo?id=${id}&sid=${sid}&lang=en`, HISTORY_TTL, force);
    const d = Array.isArray(res.data) ? res.data[0] : res.data;
    return Object.entries(d?.history ?? {}).map(([t, p]) => ({ t: Number(t), price: Number(p) })).sort((a, b) => a.t - b.t);
  } catch {
    return (seed.history as Record<string, HistoryPoint[]>)[`${id}:${sid}`] ?? [];
  }
}

export async function getOrders(id: number, sid: number, region: Region): Promise<Order[]> {
  const res = await arsha<{ orders?: Order[] } | { orders?: Order[] }[]>(`/v2/${r(region)}/GetBiddingInfoList?id=${id}&sid=${sid}&lang=en`, 60);
  const d = Array.isArray(res.data) ? res.data[0] : res.data;
  return (d?.orders ?? []).sort((a, b) => a.price - b.price);
}

// ------------------------------------------------------------------ browse by in-game category
export interface ListItem { id: number; name: string; currentStock: number; totalTrades: number; basePrice: number; mainCategory: number; subCategory: number }
/** Every item listed in one Central Market sub-category (the in-game category tree, src/data/market-categories.json). */
export async function getCategoryList(main: number, sub: number, region: Region, force = false): Promise<{ items: ListItem[]; fetchedAt: number; stale: boolean }> {
  const res = await arsha<ListItem[] | { status?: number }>(`/v2/${r(region)}/GetWorldMarketList?mainCategory=${main}&subCategory=${sub}&lang=en`, QUOTE_TTL, force);
  return { items: Array.isArray(res.data) ? res.data : [], fetchedAt: res.fetchedAt, stale: res.stale };
}

export interface HotItem { id: number; sid: number; name: string; basePrice: number; currentStock: number; lastSoldPrice: number; priceChangeDirection: number; priceChangeValue?: number }
export async function getHotList(region: Region, force = false): Promise<HotItem[]> {
  try {
    return (await arsha<HotItem[]>(`/v2/${r(region)}/GetWorldMarketHotList?lang=en`, 1800, force)).data ?? [];
  } catch {
    return [];
  }
}

// ------------------------------------------------------------------ trend maths (pure)
const DAY = 86400_000;
/** % change of `current` vs the price `days` ago; null without data. */
export function change(hist: HistoryPoint[], current: number | null | undefined, days: number): number | null {
  if (!hist.length || !current) return null;
  const cutoff = hist[hist.length - 1].t - days * DAY;
  const past = hist.filter((h) => h.t <= cutoff);
  const ref = past.length ? past[past.length - 1].price : null;
  return ref ? ((current - ref) / ref) * 100 : null;
}
export function average(hist: HistoryPoint[], days: number): number | null {
  if (!hist.length) return null;
  const cutoff = hist[hist.length - 1].t - days * DAY;
  const v = hist.filter((h) => h.t > cutoff && h.price).map((h) => h.price);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
export function lastDays(hist: HistoryPoint[], days: number): HistoryPoint[] {
  if (!hist.length) return [];
  const cutoff = hist[hist.length - 1].t - days * DAY;
  return hist.filter((h) => h.t > cutoff);
}