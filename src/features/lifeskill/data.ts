import { useEffect, useMemo, useState } from "react";
import { getQuotes, keptShare } from "@/services/marketService";
import { useSettings } from "@/store/settings";
import { useLife } from "./store";
import type { LifeData, MarketPrice, PriceBook, Settings } from "./logic";

/** The BDO Workshop snapshot (~MBs): loaded on first use, not with the app. */
let dataPromise: Promise<LifeData> | null = null;
export const loadLifeData = () => (dataPromise ??= import("@/data/lifeskill.json").then((m) => m.default as unknown as LifeData));
export function useLifeData(): LifeData | null {
  const [d, setD] = useState<LifeData | null>(null);
  useEffect(() => { let on = true; void loadLifeData().then((x) => on && setD(x)); return () => { on = false; }; }, []);
  return d;
}

/** Calculator settings from the persisted store. */
export function useCalcSettings(): Settings {
  const s = useLife();
  return useMemo(() => ({
    levels: s.levels, mastery: s.mastery, sellRare: s.sellRare, sellSides: s.sellSides, treasures: s.treasures, craftSubs: s.craftSubs,
    timing: { cookingSeconds: s.cookingSeconds, alchemySeconds: s.alchemySeconds, processingSuccess: s.processingSuccess, processingMastery: s.mastery.processing, massProcess: s.massProcess },
  }), [s.levels, s.mastery, s.sellRare, s.sellSides, s.treasures, s.craftSubs, s.cookingSeconds, s.alchemySeconds, s.processingSuccess, s.massProcess]);
}

/** Prices already fetched this session, per region (switching tabs / views doesn't re-ask arsha). */
const session = new Map<string, { at: number; stale: boolean; market: Map<number, MarketPrice>; asked: Set<number> }>();
const SESSION_TTL = 30 * 60_000;

/** Marketplace Tracker prices (arsha.io, same cache as the Market page) for a set of item ids, in the user's region and tax. */
export function usePriceBook(d: LifeData | null, ids: number[]): { pb: PriceBook | null; loading: boolean; done: number; total: number; fetchedAt: number | null; stale: boolean; reload: () => void } {
  const region = useSettings((s) => s.region);
  const valuePack = useSettings((s) => s.valuePack), merchantRing = useSettings((s) => s.merchantRing), familyFame = useSettings((s) => s.familyFame);
  const key = useMemo(() => [...new Set(ids)].sort((a, b) => a - b).join(","), [ids]);
  const [state, setState] = useState<{ market: Map<number, MarketPrice>; fetchedAt: number | null; stale: boolean; loading: boolean; done: number; total: number }>({ market: new Map(), fetchedAt: null, stale: false, loading: false, done: 0, total: 0 });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!key) return;
    let on = true;
    const wanted = key.split(",").map(Number);
    let mem = session.get(region);
    if (!mem || Date.now() - mem.at > SESSION_TTL || nonce > 0) { mem = { at: Date.now(), stale: false, market: new Map(), asked: new Set() }; session.set(region, mem); }
    const memo = mem;
    const market = memo.market;
    const all = wanted.filter((id) => !memo.asked.has(id));
    if (!all.length) { setState({ market: new Map(market), fetchedAt: memo.at, stale: memo.stale, loading: false, done: wanted.length, total: wanted.length }); return; }
    setState({ market: new Map(market), fetchedAt: null, stale: false, loading: true, done: 0, total: all.length });
    (async () => {
      let fetchedAt = Date.now(), stale = false, done = 0;
      // 30 ids per arsha call (bigger batches are slower on arsha's side), 4 calls in flight; the table fills in as they land
      const chunks: number[][] = [];
      for (let i = 0; i < all.length; i += 30) chunks.push(all.slice(i, i + 30));
      let next = 0, lastPaint = 0;
      const worker = async () => {
        while (on && next < chunks.length) {
          const c = chunks[next++];
          const r = await getQuotes(c, region, nonce > 0, 30 * 60);
          fetchedAt = Math.min(fetchedAt, r.fetchedAt); stale ||= r.stale;
          for (const [id, bands] of r.quotes) {
            const b = bands.find((x) => x.minEnhance === 0) ?? bands[0];
            // arsha answers for non-market items too (NPC base price, never traded): those aren't market items
            if (b && !(b.totalTrades === 0 && b.priceMax === 0 && b.currentStock === 0)) market.set(id, { price: b.basePrice || b.lastSoldPrice || 0, stock: b.currentStock ?? 0, trades: b.totalTrades ?? 0 });
          }
          c.forEach((id) => memo.asked.add(id));
          memo.stale ||= r.stale;
          done += c.length;
          if (on && (Date.now() - lastPaint > 1500 || done >= all.length)) {
            lastPaint = Date.now();
            setState({ market: new Map(market), fetchedAt, stale, loading: done < all.length, done, total: all.length });
          }
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (on) setState({ market: new Map(market), fetchedAt, stale, loading: false, done: all.length, total: all.length });
    })();
    return () => { on = false; };
  }, [key, region, nonce]);
  const keep = keptShare({ valuePack, merchantRing, familyFame });
  const pb = useMemo<PriceBook | null>(() => (d ? { market: state.market, keep, vendor: d.vendor, fallback: d.fallback } : null), [d, state.market, keep]);
  return { pb, loading: state.loading, done: state.done, total: state.total, fetchedAt: state.fetchedAt, stale: state.stale, reload: () => setNonce((n) => n + 1) };
}

export const itemName = (d: LifeData | null, id: number) => d?.items[id]?.[0] ?? `Item ${id}`;
export const itemGrade = (d: LifeData | null, id: number) => d?.items[id]?.[1] ?? 0;