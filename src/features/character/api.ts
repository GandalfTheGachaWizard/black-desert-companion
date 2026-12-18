import { useEffect, useMemo } from "react";
import { create } from "zustand";
import { getQuotes, type Band } from "@/services/marketService";
import { useSettings } from "@/store/settings";
import { useCharacter } from "./store";
import { useCharView } from "./derived";
import { ensureGarmoth, useGarmothData } from "./useGarmoth";
import { classByGid, gearIds, gearWorth, SLOTS, type Spec } from "./logic";

export { GearWheel } from "./GearWheel";

/** Dashboard contract: the main character with its current preset (buffs applied). */
export function useActiveCharacter(): null | {
  key: string; name: string; className: string; paId: number; spec: Spec; level: number; preset: string;
  stats: { ap: number; aap: number; dp: number; accuracy: number | null; evasion: number | null; dr: number | null };
  gear: Partial<Record<string, { itemId: number; enh: number; name: string }>>;
} {
  const mainKey = useCharacter((s) => s.mainKey);
  const db = useGarmothData((s) => s.db);
  useEffect(() => void ensureGarmoth(), []);
  const { char, preset, stats } = useCharView(mainKey);
  return useMemo(() => {
    if (!char || !preset) return null;
    const cls = classByGid(char.classId);
    const sc = stats?.score ?? preset.score;
    const gear: Partial<Record<string, { itemId: number; enh: number; name: string }>> = {};
    for (const s of SLOTS) {
      const p = preset.gear[s.key];
      if (p) gear[s.key] = { itemId: p.id, enh: p.enh, name: db?.items.get(p.id)?.name ?? `Item ${p.id}` };
    }
    return {
      key: char.key, name: char.name || cls?.name || "Character", className: cls?.name ?? "Unknown", paId: cls?.paId ?? 0, spec: char.spec,
      level: char.level, preset: preset.name,
      stats: { ap: sc.ap ?? 0, aap: sc.aap ?? 0, dp: sc.dp ?? 0, accuracy: sc.acc ?? null, evasion: sc.meev ?? null, dr: sc.mldr ?? null },
      gear,
    };
  }, [char, preset, stats, db]);
}

/** Market value of the shown preset's gear (each piece at its exact enhancement band, arsha.io). */
interface WorthCache { key: string; quotes: Record<number, Band[]>; loading: boolean }
const useWorthCache = create<WorthCache>()(() => ({ key: "", quotes: {}, loading: false }));

export function useGearWorth(charKey?: string | null): { total: number; priced: number; unpriced: number; loading: boolean } {
  const mainKey = useCharacter((s) => s.mainKey);
  const { preset } = useCharView(charKey === undefined ? mainKey : charKey);
  const region = useSettings((s) => s.region);
  const ids = preset ? gearIds(preset.gear) : [];
  const key = `${region}:${ids.join(",")}`;
  const cache = useWorthCache();
  useEffect(() => {
    if (!ids.length || useWorthCache.getState().key === key) return;
    useWorthCache.setState({ key, loading: true });
    getQuotes(ids, region)
      .then((r) => { if (useWorthCache.getState().key === key) useWorthCache.setState({ quotes: Object.fromEntries(r.quotes), loading: false }); })
      .catch(() => useWorthCache.setState({ loading: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return useMemo(() => {
    if (!preset) return { total: 0, priced: 0, unpriced: 0, loading: false };
    return { ...gearWorth(preset.gear, cache.quotes), loading: cache.loading };
  }, [preset, cache.quotes, cache.loading]);
}
