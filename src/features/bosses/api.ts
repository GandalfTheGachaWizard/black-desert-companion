import { useEffect, useMemo } from "react";
import { useNow } from "@/lib/hooks";
import { useSettings } from "@/store/settings";
import { bossImage, bossName } from "@/services/garmoth/core";
import { useWars } from "./wars";
import { ensureSchedule, useBossData } from "./data";
import { nextWar, upcoming, type WarKind } from "./schedule";

/** Dashboard contract: next `n` world-boss spawns in the selected region. */
export function useUpcomingBosses(n: number): { key: string; when: number; bosses: { id: string; name: string; image: string; location?: string }[] }[] {
  useEffect(ensureSchedule, []);
  const schedule = useBossData((s) => s.schedule);
  const region = useSettings((s) => s.region);
  const now = useNow(30_000);
  const minute = Math.floor(now / 60_000);
  return useMemo(
    () => upcoming(schedule, region, minute * 60_000, n).map((sp) => ({ key: sp.key, when: sp.when, bosses: sp.bosses.map((id) => ({ id, name: bossName(id), image: bossImage(id) })) })),
    [schedule, region, minute, n],
  );
}

/** Dashboard contract: the war in progress or the next one, from the guild's war schedule. */
export function useNextWar(): null | { kind: WarKind; label: string; when: number; endsAt: number } {
  const wars = useWars((s) => s.wars);
  const now = useNow(30_000);
  const minute = Math.floor(now / 60_000);
  return useMemo(() => {
    const w = nextWar(wars, minute * 60_000);
    return w ? { kind: w.kind, label: w.label, when: w.when, endsAt: w.endsAt } : null;
  }, [wars, minute]);
}