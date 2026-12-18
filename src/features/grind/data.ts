import { useEffect, useMemo } from "react";
import { create } from "zustand";
import { getJsonMeta } from "@/services/http";
import { API, garmothPage, SITE } from "@/services/garmoth/core";
import { keptShare } from "@/services/marketService";
import { useSettings, type Region } from "@/store/settings";
import snapshot from "@/data/grind-spots.json";
import { useGrind } from "./store";
import { lootAmount, priceMap, spotRows, trimGrind, type DropBuffs, type GrindBuff, type GrindData, type PriceMap, type SpotRow } from "./logic";

/** Shared (non-persisted) grind data: Garmoth spots + collectives (live, 12 h) and per-region prices (6 h). */
interface GrindDataState {
  data: GrindData; live: boolean; stale: boolean; fetchedAt: number | null; loading: boolean; error: string | null;
  prices: PriceMap | null; priceRegion: string; pricesAt: number | null;
}
const SNAP = snapshot as unknown as GrindData;
export const useGrindData = create<GrindDataState>()(() => ({
  data: SNAP, live: false, stale: false, fetchedAt: null, loading: false, error: null, prices: null, priceRegion: "", pricesAt: null,
}));

let started = false;
export async function loadGrind(force = false) {
  if (useGrindData.getState().loading) return;
  useGrindData.setState({ loading: true, error: null });
  try {
    const path = "/grind-tracker/best-grind-spots/218"; // any spot page carries every spot + all collectives
    const { state, meta } = await garmothPage(path, { ttl: 12 * 3600, force });
    const data = trimGrind(state, `${SITE}${path}`, new Date(meta.fetchedAt * 1000).toISOString());
    useGrindData.setState({ data, live: true, stale: meta.stale, fetchedAt: meta.fetchedAt * 1000, loading: false });
  } catch (e) {
    // keep the bundled snapshot
    useGrindData.setState({ loading: false, error: e instanceof Error ? e.message : String(e) });
  }
}
export async function loadPrices(region: Region, force = false) {
  try {
    const { data, meta } = await getJsonMeta<any>(`${API}/grind-tracker/getGrindTracker?lang=us&region=${region}`, { ttl: 6 * 3600, force });
    useGrindData.setState({ prices: priceMap(data), priceRegion: region, pricesAt: meta.fetchedAt * 1000 });
  } catch {
    /* snapshot prices stay */
  }
}

/** Loot scroll Lv.1/Lv.2 and Golden Blessing of Agris have their own toggles. */
export const SPECIAL_BUFFS = new Set([1, 2, 39]);
/** Buffs that can't stack (Adventurer's Luck I–V, Node War Benefit 5–25 %, Golden Pig's Blessing…) share a group. */
export const buffGroup = (b: Pick<GrindBuff, "name">) =>
  b.name.replace(/\s*\((?:tier \d+|\d+ ?(?:min|days?|hours?)|\d+%)\)/gi, "").replace(/\s+(?:I{1,3}|IV|V|\d+(?:\.\d+)?%)$/i, "").trim().toLowerCase();
export const ECOLOGY = [0, 2, 3, 5, 7, 10, 12, 14, 16, 18, 20, 23, 25, 27, 30];

/** Total drop rate % / drop amount % of the buffs picked on the Grind Spots page. */
export function useDropBuffs(): DropBuffs & { list: GrindBuff[] } {
  const st = useGrind();
  const buffs = useGrindData((s) => s.data.buffs) ?? [];
  return useMemo(() => {
    const on = buffs.filter((b) => st.buffIds.includes(b.id) && !SPECIAL_BUFFS.has(b.id));
    const rate = (st.buffScroll ? 100 : 0) + st.buffEcology + on.reduce((a, b) => a + b.rate + b.uncapped, 0);
    const amount = lootAmount(st.buffScroll, st.buffAgris, st.buffCoin) + on.reduce((a, b) => a + b.amount, 0);
    return { rate, amount, list: on };
  }, [buffs, st.buffIds, st.buffScroll, st.buffAgris, st.buffCoin, st.buffEcology]);
}

/** All combat spots as rows at the user's region prices, tax settings and drop buffs. */
export function useSpotRows(): { rows: SpotRow[]; keep: number; byId: Map<number, SpotRow>; buffs: DropBuffs } {
  const region = useSettings((s) => s.region);
  const valuePack = useSettings((s) => s.valuePack), merchantRing = useSettings((s) => s.merchantRing), familyFame = useSettings((s) => s.familyFame);
  const st = useGrindData();
  useEffect(() => {
    if (!started) { started = true; void loadGrind(false); }
  }, []);
  useEffect(() => {
    if (useGrindData.getState().priceRegion !== region) void loadPrices(region);
  }, [region]);
  const keep = keptShare({ valuePack, merchantRing, familyFame });
  const { rate, amount } = useDropBuffs();
  return useMemo(() => {
    const buffs = { rate, amount };
    const rows = spotRows(st.data, st.priceRegion === region ? st.prices : null, keep, buffs);
    return { rows, keep, byId: new Map(rows.map((r) => [r.id, r])), buffs };
  }, [st.data, st.prices, st.priceRegion, region, keep, rate, amount]);
}

/** Price + taxed flag of a drop key (region prices when loaded, otherwise the payload/snapshot price). */
export function usePriceOf() {
  const st = useGrindData();
  const region = useSettings((s) => s.region);
  return useMemo(() => (key: string) => {
    const p = st.priceRegion === region ? st.prices?.[key] : undefined;
    const d = st.data.drops[key];
    return { price: p?.[0] ?? d?.price ?? 0, taxed: p ? p[1] : !!d?.tax };
  }, [st.prices, st.priceRegion, st.data, region]);
}