import { create } from "zustand";
import {
  getHistory, getHotList, getQuotes, itemDb, quoteFor, type Band, type HistoryPoint, type HotItem,
} from "@/services/marketService";
import { notify } from "@/services/notificationService";
import { recordSample, sampleKey } from "@/services/marketHistory";
import { useSettings } from "@/store/settings";
import { silver } from "@/lib/format";
import { useMarket } from "./store";
import { crossing, watchKey, type AlertDir } from "./logic";

/**
 * Live market data shared by the Marketplace page, its background job and the dashboard (not persisted:
 * the http layer already caches on disk). One store so nothing is fetched twice.
 */
interface MarketData {
  region: string;
  quotes: Record<number, Band[]>;
  fetchedAt: number | null;
  stale: boolean;
  fromSeed: number;
  loading: boolean;
  error: string | null;
  histories: Record<string, HistoryPoint[]>; // "<region>:<id>:<sid>"
  hot: HotItem[];
  hotLoading: boolean;
  grades: Record<number, number>;
}

export const useMarketData = create<MarketData>()(() => ({
  region: "", quotes: {}, fetchedAt: null, stale: false, fromSeed: 0, loading: false, error: null,
  histories: {}, hot: [], hotLoading: false, grades: {},
}));

export const histKey = (region: string, id: number, sid: number) => `${region}:${id}:${sid}`;
const region = () => useSettings.getState().region;

let quoteRun: Promise<void> | null = null;
/** Refresh quotes of every watched item (+ extra ids), then check alerts and lazily fill 90-day histories. */
export function refreshQuotes(force = false, extra: number[] = []): Promise<void> {
  if (quoteRun && !force) return quoteRun;
  const run = (async () => {
    const reg = region();
    const ids = [...useMarket.getState().watch.map((w) => w.id), ...extra];
    useMarketData.setState((s) => ({ loading: true, error: null, ...(s.region !== reg ? { region: reg, quotes: {} } : {}) }));
    try {
      const res = await getQuotes(ids, reg, force);
      const quotes = { ...useMarketData.getState().quotes };
      for (const [id, bands] of res.quotes) quotes[id] = bands;
      useMarketData.setState({ quotes, fetchedAt: res.fetchedAt, stale: res.stale, fromSeed: res.fromSeed.length, loading: false });
      if (!res.stale) recordSamples(reg, res.quotes, res.fetchedAt);
      useMarket.getState().set({ lastRefresh: Date.now() });
      checkAlerts();
      void loadGrades();
      void fillHistories(force);
    } catch (e) {
      useMarketData.setState({ loading: false, error: e instanceof Error ? e.message : String(e) });
    }
  })().finally(() => {
    if (quoteRun === run) quoteRun = null;
  });
  quoteRun = run;
  return run;
}

/** Keep our own price / stock / trades samples of watched items (finer 24 h history than Garmoth's 8 h tracker). */
function recordSamples(reg: string, quotes: Map<number, Band[]>, at: number) {
  for (const w of useMarket.getState().watch) {
    const q = quoteFor(quotes.get(w.id), w.enh);
    if (q) recordSample(sampleKey(reg, w.id, q.sid), { t: at, price: q.basePrice, trades: q.totalTrades, stock: q.currentStock });
  }
}

/** Ensure quotes exist for the current region (cheap when already loaded). */
export function ensureQuotes(): void {
  const s = useMarketData.getState();
  if (s.loading) return;
  const missing = useMarket.getState().watch.some((w) => !s.quotes[w.id]);
  if (s.region !== region() || s.fetchedAt === null || missing) void refreshQuotes(false);
}

const histInflight = new Set<string>();
export async function loadHistory(id: number, sid: number, force = false): Promise<void> {
  const reg = region();
  const k = histKey(reg, id, sid);
  if (histInflight.has(k) || (!force && useMarketData.getState().histories[k])) return;
  histInflight.add(k);
  try {
    const h = await getHistory(id, sid, reg, force);
    useMarketData.setState((s) => ({ histories: { ...s.histories, [k]: h } }));
  } finally {
    histInflight.delete(k);
  }
}

/** Histories for watched rows, selected row first; the service throttles arsha to 4 calls/s. */
async function fillHistories(force: boolean) {
  const { watch, selected } = useMarket.getState();
  const quotes = useMarketData.getState().quotes;
  const order = [...watch].sort((a, b) => Number(watchKey(b) === selected) - Number(watchKey(a) === selected) || Number(b.fav) - Number(a.fav));
  await Promise.allSettled(order.map((w) => {
    const q = quoteFor(quotes[w.id], w.enh);
    return q ? loadHistory(w.id, q.sid, force) : Promise.resolve();
  }));
}

/** Quotes for one item outside the watchlist (hot-list rows opened in the inspector). */
export async function ensureItem(id: number): Promise<void> {
  if (useMarketData.getState().quotes[id]) return;
  const res = await getQuotes([id], region());
  const bands = res.quotes.get(id);
  if (bands) useMarketData.setState((s) => ({ quotes: { ...s.quotes, [id]: bands } }));
}

export async function loadHot(force = false): Promise<void> {
  if (useMarketData.getState().hotLoading) return;
  useMarketData.setState({ hotLoading: true });
  const hot = await getHotList(region(), force);
  useMarketData.setState({ hot, hotLoading: false });
  void loadGrades();
}

async function loadGrades() {
  const db = await itemDb();
  const ids = new Set([...useMarket.getState().watch.map((w) => w.id), ...useMarketData.getState().hot.map((h) => h.id)]);
  const grades: Record<number, number> = {};
  for (const id of ids) grades[id] = db.get(id)?.grade ?? 0;
  useMarketData.setState((s) => ({ grades: { ...s.grades, ...grades } }));
}

/** Price alerts: notify once each time a rule's condition starts to hold. */
export function checkAlerts(): void {
  const m = useMarket.getState();
  const { quotes, fetchedAt } = useMarketData.getState();
  const held = { ...m.alertHeld };
  let changed = false;
  for (const w of m.watch) {
    const q = quoteFor(quotes[w.id], w.enh);
    if (!q) continue;
    for (const dir of ["below", "above"] as AlertDir[]) {
      const k = `${watchKey(w)}:${dir}`;
      const { fire, held: now } = crossing(held[k], dir, w[dir], q.basePrice);
      if (now !== !!held[k]) { held[k] = now; changed = true; }
      if (fire) {
        notify(`${q.name} ${dir === "below" ? "dropped to" : "rose to"} ${silver(q.basePrice)}`,
          `Your ${dir === "below" ? "buy" : "sell"} alert at ${silver(w[dir])} triggered (stock ${q.currentStock.toLocaleString("en-US")}).`,
          { kind: "market", dedupeKey: `market:${k}:${fetchedAt}` });
      }
    }
  }
  if (changed) m.set({ alertHeld: held });
}
