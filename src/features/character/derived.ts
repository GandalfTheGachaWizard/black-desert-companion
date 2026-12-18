import { useMemo } from "react";
import { notify } from "@/services/notificationService";
import { useCharacter } from "./store";
import { fetchCharacter } from "./garmoth";
import { useGarmothData } from "./useGarmoth";
import { buffTotals, effectiveStats, SERVER_BUFFS, SLOTS, sumStats, VELLS_HEART, type Character, type EffectiveStats, type Preset } from "./logic";

/** Character + preset + effective stats for a character key (the viewed one by default). */
export function useCharView(key?: string | null): { char: Character | null; idx: number; preset: Preset | null; stats: EffectiveStats | null; vellEquipped: boolean } {
  const st = useCharacter();
  const db = useGarmothData((s) => s.db);
  const buffDefs = useGarmothData((s) => s.buffs);
  const k = key === undefined ? st.viewKey ?? st.mainKey : key;
  const char = st.characters.find((c) => c.key === k) ?? null;
  const idx = char ? Math.min(st.presetIdx[char.key] ?? 0, char.presets.length - 1) : 0;
  const preset = char?.presets[idx] ?? null;
  const vellEquipped = !!(preset && db && /Vell's Heart/i.test(db.items.get(preset.gear.alchemy_stone?.id ?? 0)?.name ?? ""));
  const stats = useMemo(() => {
    if (!preset || !db) return null;
    const buffs = sumStats(
      buffTotals(st.buffs, buffDefs ?? new Map(), db.items.get(VELLS_HEART), st.vellOn && !vellEquipped),
      st.serverBuff?.sun ? SERVER_BUFFS.sun : {}, st.serverBuff?.moon ? SERVER_BUFFS.moon : {},
    );
    return effectiveStats(preset, db, buffs);
  }, [preset, db, buffDefs, st.buffs, st.vellOn, st.serverBuff, vellEquipped]);
  return { char, idx, preset, stats, vellEquipped };
}

let syncing: Promise<string[]> | null = null;
/** Re-download every Garmoth character; keeps the cached copy (and reports) on failure. */
export function syncAll(force = true): Promise<string[]> {
  if (syncing) return syncing;
  syncing = (async () => {
    const errors: string[] = [];
    for (const c of useCharacter.getState().characters) {
      if (c.source !== "garmoth" || !c.slug) continue;
      try {
        useCharacter.getState().upsert(await fetchCharacter(c.slug, force));
      } catch (e) {
        errors.push(`${c.name || c.slug}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (errors.length) notify("Garmoth sync failed", errors.join("\n"), { kind: "system", push: false, sound: false });
    return errors;
  })().finally(() => { syncing = null; });
  return syncing;
}

export const slotCount = (p: Preset | null) => (p ? SLOTS.filter((s) => p.gear[s.key]).length : 0);
