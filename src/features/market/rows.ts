import { useMemo } from "react";
import { change, quoteFor } from "@/services/marketService";
import { useSettings } from "@/store/settings";
import { useMarket } from "./store";
import { histKey, useMarketData } from "./data";
import { hotChangePct, watchKey, type Row } from "./logic";

/** Watchlist + hot list → table rows (price/changes from the shared data store). */
export function useRows(): { watchRows: Row[]; hotRows: Row[] } {
  const watch = useMarket((s) => s.watch);
  const region = useSettings((s) => s.region);
  const { quotes, histories, hot } = useMarketData();
  return useMemo(() => {
    const watchRows = watch.map((w): Row => {
      const q = quoteFor(quotes[w.id], w.enh);
      const h = q ? histories[histKey(region, w.id, q.sid)] ?? [] : [];
      const price = q?.basePrice || null;
      return {
        key: watchKey(w), id: w.id, enh: w.enh, name: q?.name ?? `Item ${w.id}`, cat: w.cat, fav: w.fav, price,
        change24h: change(h, price, 1), change7d: change(h, price, 7),
        stock: q?.currentStock ?? null, trades: q?.totalTrades ?? null, lastSold: q?.lastSoldTime ? q.lastSoldTime * 1000 : null,
        hasAlert: !!(w.below || w.above),
      };
    });
    const watched = new Set(watch.map((w) => w.id));
    const hotRows = hot.map((h): Row => ({
      key: `hot:${h.id}:${h.sid}`, id: h.id, enh: h.sid, name: h.name, cat: null, fav: watched.has(h.id), price: h.basePrice || null,
      change24h: hotChangePct(h.basePrice, h.priceChangeDirection, h.priceChangeValue),
      change7d: null, stock: h.currentStock, trades: null, lastSold: null, hasAlert: false,
    }));
    return { watchRows, hotRows };
  }, [watch, quotes, histories, hot, region]);
}
