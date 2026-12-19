import SAILING from "@/data/sailing.json";

/**
 * Ship upgrade planner (BDO Workshop's Carrack Resource Management snapshot, src/data/sailing.json): what a
 * Carrack / Panokseon route or a set of ship gear needs, what you still miss, its Crow Coin price and how many days
 * the daily / weekly sailing quests take to cover it.
 */
export interface SailResource {
  id: string; name: string; item: number; sources: string[]; notes: string[]; exchange?: string;
  crow?: number; daily?: number; weekly?: number; barterTier?: number; barterYield?: number; barterLimit?: number | null;
}
export interface SailSection { label: string; item?: number; needs: [string, number][] }
export interface SailRoute { id: string; name: string; base: string | null; sections: SailSection[] }
export interface SailingData { source: string; takenAt: string; sourceLabels: Record<string, string>; ships: SailRoute[]; resources: SailResource[] }

export const SAIL = SAILING as unknown as SailingData;
export const RESOURCES = new Map(SAIL.resources.map((r) => [r.id, r]));

/** Route groups as the game presents them. */
export const ROUTE_GROUPS: { label: string; ids: string[] }[] = [
  { label: "Carrack", ids: ["advance", "balance", "volante", "valor"] },
  { label: "Carrack gear", ids: ["blue_gear", "yellow_gear"] },
  { label: "Panokseon", ids: ["panokseon", "panokseon_blue_gear", "panokseon_yellow_gear"] },
];
export const BASE_SHIP: Record<string, string> = { caravel: "Epheria Caravel", galleass: "Epheria Galleass" };

export interface PlanRow {
  res: SailResource; required: number; have: number; remaining: number;
  crowCost: number | null; // Crow Coins to buy what's missing (null = not sold for Crow Coins)
  perDay: number; // from daily + weekly quests
  days: number | null; // days of quests to cover the rest (null = no quest source)
}

/** Sum of every material a route needs (the same material can appear in several parts). */
export function routeNeeds(route: SailRoute): Map<string, number> {
  const need = new Map<string, number>();
  for (const s of route.sections) for (const [id, n] of s.needs) need.set(id, (need.get(id) ?? 0) + n);
  return need;
}

export function planRows(route: SailRoute, have: Record<string, number>): PlanRow[] {
  return [...routeNeeds(route)].map(([id, required]) => {
    const res = RESOURCES.get(id)!;
    const h = Math.max(0, Math.min(required, have[id] ?? 0));
    const remaining = required - h;
    const perDay = (res.daily ?? 0) + (res.weekly ?? 0) / 7;
    return { res, required, have: h, remaining, crowCost: res.crow ? remaining * res.crow : null, perDay, days: perDay > 0 ? Math.ceil(remaining / perDay) : null };
  });
}

/** Your stock of a material handed out to the parts in order (part 1 first), as the game consumes it. */
export function allocate(route: SailRoute, have: Record<string, number>): Map<string, number>[] {
  const left = new Map(Object.entries(have).map(([k, v]) => [k, Math.max(0, v)]));
  return route.sections.map((s) => {
    const got = new Map<string, number>();
    for (const [id, n] of s.needs) { const g = Math.min(n, left.get(id) ?? 0); got.set(id, g); left.set(id, (left.get(id) ?? 0) - g); }
    return got;
  });
}

export interface PlanSummary { required: number; have: number; progress: number; crowCoins: number; questDays: number | null; noQuest: number; done: number; total: number }
export function summarize(rows: PlanRow[]): PlanSummary {
  const required = rows.reduce((a, r) => a + r.required, 0);
  const have = rows.reduce((a, r) => a + r.have, 0);
  const open = rows.filter((r) => r.remaining > 0);
  const days = open.map((r) => r.days).filter((d): d is number => d !== null);
  return {
    required, have, progress: required ? have / required : 1,
    crowCoins: rows.reduce((a, r) => a + (r.crowCost ?? 0), 0),
    questDays: days.length ? Math.max(...days) : null,
    noQuest: open.filter((r) => r.days === null).length,
    done: rows.length - open.length, total: rows.length,
  };
}
