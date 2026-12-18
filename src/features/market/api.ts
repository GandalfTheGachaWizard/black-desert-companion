import { useEffect, useMemo } from "react";
import { change, quoteFor } from "@/services/marketService";
import { useSettings } from "@/store/settings";
import { useMarket } from "./store";
import { ensureQuotes, histKey, loadHot, useMarketData } from "./data";
import { hotChangePct, summaryOrder, watchKey } from "./logic";

/** Dashboard contract: shares the page's data store, so the dashboard never double-fetches. */
export interface WatchSummaryRow { id: number; sid: number; name: string; price: number | null; change24h: number | null; change7d: number | null; favorite: boolean }

export function useWatchlistSummary(limit: number): { rows: WatchSummaryRow[]; loading: boolean; fetchedAt: number | null } {
  const watch = useMarket((s) => s.watch);
  const region = useSettings((s) => s.region);
  const quotes = useMarketData((s) => s.quotes);
  const histories = useMarketData((s) => s.histories);
  const loading = useMarketData((s) => s.loading);
  const fetchedAt = useMarketData((s) => s.fetchedAt);
  useEffect(() => ensureQuotes(), [region, watch.length]);
  const rows = useMemo(() => {
    const all = watch.map((w): WatchSummaryRow => {
      const q = quoteFor(quotes[w.id], w.enh);
      const sid = q?.sid ?? w.enh;
      const h = histories[histKey(region, w.id, sid)] ?? [];
      const price = q?.basePrice || null;
      return { id: w.id, sid, name: q?.name ?? `Item ${w.id}`, price, change24h: change(h, price, 1), change7d: change(h, price, 7), favorite: w.fav };
    });
    // the same item can be watched at several levels; keep keys unique for the dashboard
    const seen = new Set<string>();
    return summaryOrder(all.filter((r) => (seen.has(`${r.id}:${r.sid}`) ? false : (seen.add(`${r.id}:${r.sid}`), true)))).slice(0, limit);
  }, [watch, quotes, histories, region, limit]);
  return { rows, loading: loading && !Object.keys(quotes).length, fetchedAt };
}

export function useMarketMovers(limit: number): { id: number; name: string; price: number; up: boolean; changePct: number | null }[] {
  const hot = useMarketData((s) => s.hot);
  const region = useSettings((s) => s.region);
  useEffect(() => void loadHot(false), [region]);
  return useMemo(
    () => hot.slice(0, limit).map((h) => ({ id: h.id, name: h.name, price: h.basePrice, up: h.priceChangeDirection !== 2, changePct: hotChangePct(h.basePrice, h.priceChangeDirection, h.priceChangeValue) })),
    [hot, limit],
  );
}

export { watchKey };
