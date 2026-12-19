import { describe, expect, it } from "vitest";
import { allocate, planRows, routeNeeds, RESOURCES, ROUTE_GROUPS, SAIL, summarize } from "./sailingLogic";

const advance = SAIL.ships.find((s) => s.id === "advance")!;

describe("ship upgrade planner", () => {
  it("has every route and every material it references", () => {
    expect(ROUTE_GROUPS.flatMap((g) => g.ids).sort()).toEqual(SAIL.ships.map((s) => s.id).sort());
    for (const s of SAIL.ships) for (const sec of s.sections) for (const [id, n] of sec.needs) { expect(RESOURCES.has(id)).toBe(true); expect(n).toBeGreaterThan(0); }
  });

  it("adds up a material used by several parts", () => {
    const need = routeNeeds(advance);
    const bySection = advance.sections.flatMap((s) => s.needs).filter(([id]) => id === "deep_tide_timber").reduce((a, [, n]) => a + n, 0);
    expect(need.get("deep_tide_timber")).toBe(bySection);
  });

  it("subtracts what you have, prices the rest in Crow Coins and estimates quest days", () => {
    const rows = planRows(advance, { brilliant_pearl_shard: 5, moon_vein_flax: 10_000 });
    const pearl = rows.find((r) => r.res.id === "brilliant_pearl_shard")!;
    expect(pearl.required).toBe(35);
    expect(pearl.remaining).toBe(30);
    expect(pearl.crowCost).toBe(30 * 400);
    expect(pearl.days).toBeNull(); // bartering / Crow shop only
    const flax = rows.find((r) => r.res.id === "moon_vein_flax")!;
    expect(flax.have).toBe(flax.required); // never more than needed
    expect(flax.remaining).toBe(0);
    const tear = rows.find((r) => r.res.id === "tear_of_ocean")!;
    expect(tear.perDay).toBeCloseTo(1 + 2 / 7);
    expect(tear.days).toBe(Math.ceil(tear.remaining / (1 + 2 / 7)));
  });

  it("summarises progress", () => {
    const empty = summarize(planRows(advance, {}));
    expect(empty.progress).toBe(0);
    expect(empty.crowCoins).toBeGreaterThan(0);
    const all = Object.fromEntries([...routeNeeds(advance)].map(([k, v]) => [k, v]));
    const full = summarize(planRows(advance, all));
    expect(full.progress).toBe(1);
    expect(full.crowCoins).toBe(0);
    expect(full.done).toBe(full.total);
  });

  it("hands your stock to the parts in order", () => {
    const parts = allocate(advance, { deep_tide_timber: 150 });
    const got = parts.map((p) => p.get("deep_tide_timber") ?? 0);
    expect(got.reduce((a, b) => a + b, 0)).toBe(Math.min(150, routeNeeds(advance).get("deep_tide_timber")!));
    expect(got[0]).toBe(advance.sections[0].needs.find(([id]) => id === "deep_tide_timber")?.[1]);
  });
});
