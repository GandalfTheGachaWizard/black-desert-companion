import { useMemo } from "react";
import { useActiveCharacter } from "@/features/character/api";
import { useGrind } from "./store";
import { useSpotRows } from "./data";
import { picksFor } from "./logic";

/**
 * The AP/DP used for spot fit. Garmoth's spot recommendations are the AP you hit with: AAP for Awakening,
 * AP otherwise. Comes from the main character in the Character Planner; manual numbers when there is none
 * (or when the user switches to them).
 */
export function useMyGear(): { ap: number | null; dp: number | null; source: "character" | "manual" | "none"; label: string } {
  const ch = useActiveCharacter();
  const useManual = useGrind((s) => s.useManual), manualAp = useGrind((s) => s.manualAp), manualDp = useGrind((s) => s.manualDp);
  return useMemo(() => {
    if (ch && !useManual && (ch.stats.ap || ch.stats.aap)) {
      const awak = ch.spec === "awak";
      const ap = awak ? ch.stats.aap || ch.stats.ap : ch.stats.ap || ch.stats.aap;
      return { ap, dp: ch.stats.dp || null, source: "character" as const, label: `${ch.name} · ${ch.preset} (${awak ? "AAP" : "AP"} ${ap} / DP ${ch.stats.dp})` };
    }
    if (manualAp) return { ap: manualAp, dp: manualDp || null, source: "manual" as const, label: `Manual: ${manualAp} AP / ${manualDp || "?"} DP` };
    return { ap: null, dp: null, source: "none" as const, label: "No gear yet" };
  }, [ch, useManual, manualAp, manualDp]);
}

/** Dashboard contract: best spots for the given AP/DP. */
export function useGrindPicks(ap: number | null, dp: number | null, n: number): { id: number; name: string; silverHr: number; ap: number | null; dp: number | null; fit: string; category: string }[] {
  const { rows } = useSpotRows();
  return useMemo(
    () => picksFor(rows, ap, dp, n).map(({ row, fit }) => ({ id: row.id, name: row.name, silverHr: row.silverHr, ap: row.ap, dp: row.dp, fit: fit.label, category: row.category })),
    [rows, ap, dp, n],
  );
}
