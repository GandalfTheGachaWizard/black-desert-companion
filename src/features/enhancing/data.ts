import { useEffect, useMemo } from "react";
import { create } from "zustand";
import { getQuotes, itemDb, type Band } from "@/services/marketService";
import { useSettings } from "@/store/settings";
import { useGarmoth } from "@/features/character/useGarmoth";
import type { ItemDef } from "@/features/character/logic";
import { DEFAULT_PRICES, GROUPS, MATERIAL_IDS, defaultFsGain, levelCount } from "./math";
import { useEnhancing } from "./store";

/** Live material prices (arsha.io) with Garmoth's default prices as labelled fallback. */
const KEY_BY_ID = new Map<number, string>(Object.entries(MATERIAL_IDS).filter(([, v]) => v).map(([k, v]) => [Number(v), k]));
export const MATERIAL_LIST = [...new Set([
  ...Object.values(GROUPS).flatMap((g) => g.data.map((s) => s.material.id)).filter((x): x is number => !!x),
  ...Object.values(MATERIAL_IDS).filter((x): x is number => !!x),
])];

interface PriceState { region: string; quotes: Record<number, Band[]>; names: Record<number, string>; loading: boolean; fetchedAt: number | null; stale: boolean }
const usePriceState = create<PriceState>()(() => ({ region: "", quotes: {}, names: {}, loading: false, fetchedAt: null, stale: false }));

export function useMaterialPrices() {
  const region = useSettings((s) => s.region);
  const st = usePriceState();
  useEffect(() => {
    if (st.region === region || st.loading) return;
    usePriceState.setState({ loading: true, region });
    Promise.all([getQuotes(MATERIAL_LIST, region), itemDb()]).then(([q, db]) => {
      const names: Record<number, string> = {};
      for (const id of MATERIAL_LIST) names[id] = db.get(id)?.name ?? `Item ${id}`;
      usePriceState.setState({ quotes: Object.fromEntries(q.quotes), names, loading: false, fetchedAt: q.fetchedAt, stale: q.stale });
    }).catch(() => usePriceState.setState({ loading: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region]);
  return useMemo(() => {
    const live = (id: number) => st.quotes[id]?.find((b) => b.minEnhance === 0)?.basePrice ?? st.quotes[id]?.[0]?.basePrice ?? 0;
    /** price + where it came from */
    const priceOf = (id: number): { price: number; source: "market" | "garmoth default" | "none" } => {
      const p = live(id);
      if (p > 0) return { price: p, source: "market" };
      const k = KEY_BY_ID.get(id);
      if (k && DEFAULT_PRICES[k]) return { price: DEFAULT_PRICES[k], source: "garmoth default" };
      return { price: 0, source: "none" };
    };
    const byKey = (k: string) => {
      const id = MATERIAL_IDS[k];
      if (id) { const p = priceOf(id); if (p.price) return p; }
      return { price: DEFAULT_PRICES[k] ?? 0, source: DEFAULT_PRICES[k] ? "garmoth default" as const : "none" as const };
    };
    return { priceOf, byKey, names: st.names, loading: st.loading, fetchedAt: st.fetchedAt, stale: st.stale };
  }, [st]);
}

/** Every Garmoth item that has an enhancement table. */
export function useEnhanceables(): { items: ItemDef[]; db: ReturnType<typeof useGarmoth>["db"]; loading: boolean; error: string | null; reload: () => void } {
  const g = useGarmoth();
  const items = useMemo(() => (g.db ? [...g.db.items.values()].filter((i) => i.enhGroup !== null && i.enhGroup !== undefined && GROUPS[i.enhGroup]) : []), [g.db]);
  return { items, db: g.db, loading: g.loading, error: g.error, reload: g.reload };
}

/** Selected item + its group and level count. */
export function useSelected() {
  const { db } = useEnhanceables();
  const itemId = useEnhancing((s) => s.itemId);
  const item = db?.items.get(itemId) ?? null;
  const groupId = item?.enhGroup ?? null;
  const n = groupId !== null ? levelCount(groupId) : 0;
  const accessory = !!item && item.type >= 8 && item.type <= 11;
  return { item, groupId, n, accessory };
}

export function useGain(level: number, n: number) {
  const gains = useEnhancing((s) => s.gains);
  return gains[`${n}:${level}`] ?? defaultFsGain(level, n);
}
