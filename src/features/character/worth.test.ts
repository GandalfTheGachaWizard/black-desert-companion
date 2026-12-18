import { describe, expect, it } from "vitest";
import fixture from "../../../scripts/fixtures/garmoth-worth-subset.json";
import type { ItemDef } from "./logic";
import { caphrasStones, failstackCosts, gearWorth, makeValuer, materialPrices, type ValuationDb } from "./worth";

/**
 * Golden values: Garmoth's own (minified) gear-planner valuation functions run on the same item/price subset
 * (scripts/fixtures/garmoth-worth-subset.json). The port must reproduce them exactly.
 */
function db(): ValuationDb {
  const items = new Map<number, ItemDef>();
  for (const v of Object.values(fixture.items as Record<string, any>)) {
    items.set(Number(v.main_key), {
      id: Number(v.main_key), name: v.name, rarity: 0, type: Number(v.type) || 0, img: null, enh: v.enhancements, sockets: 0, group: null, classes: null,
      enhGroup: v.chance === null ? null : Number(v.chance), cron: v.cron ?? null, craft: v.craft ?? null,
      parentId: v.parent_id ? Number(v.parent_id) : null, transform: v.transform ?? null, caphrasCategory: v.caphras_category ?? null,
    });
  }
  return { items, prices: fixture.prices as Record<string, number>, crystalPrice: () => 0 };
}

describe("gear worth (Garmoth valuation)", () => {
  it("reproduces Garmoth's value for market, enhanced and crafted endgame gear", () => {
    const v = makeValuer(db());
    for (const e of fixture.expected) {
      const r = v.value(e.id, e.level);
      expect(r.value, `${e.id} lvl ${e.level}`).toBeCloseTo(e.value, 0);
    }
  });

  it("values unsellable gear: Sovereign from 2× PEN Blackstar, Kharazad from Deboreka", () => {
    const d = db();
    const v = makeValuer(d);
    expect(v.value(747205, 0)).toMatchObject({ value: 2 * d.prices["715009_20"], source: "craft", marketPrice: 0 });
    const khar = v.value(11697, 5);
    expect(khar.marketPrice).toBe(0);
    expect(khar.value).toBe(d.prices["11653_4"]); // Kharazad I = one TET Deboreka Necklace
  });

  it("enhanced levels climb from the level below; a recipe that skips levels can be cheaper (Kharazad IX from PEN Deboreka)", () => {
    const d = db();
    const v = makeValuer(d);
    for (let l = 6; l <= 8; l++) expect(v.value(11697, l).value).toBeGreaterThan(v.value(11697, l - 1).value);
    expect(v.value(11697, 9)).toMatchObject({ value: d.prices["11653_5"], source: "craft" });
  });

  it("failstack build cost starts at 0 and never decreases", () => {
    const c = failstackCosts(materialPrices(db()));
    expect(c[0]).toBe(0);
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]);
    expect(Number.isFinite(c[300])).toBe(true);
  });

  it("sums gear, caphras and sockets per piece", () => {
    const d = db();
    const w = gearWorth({ main_weapon: { id: 739463, enh: 20, cap: 0, sockets: [0, 0] }, necklace: { id: 11697, enh: 5, cap: 0, sockets: [] }, ring1: { id: 999999, enh: 0, cap: 0, sockets: [] } }, d);
    expect(w.gear).toBeCloseTo(d.prices["739463_20"] + d.prices["11653_4"], 0);
    expect(w.total).toBe(w.gear + w.caphras + w.crystals + w.lightstones + w.reforge);
    expect(w.pieces.find((p) => p.slot === "ring1")?.value).toBe(0);
  });

  it("caphras stones only count for items with a caphras family", () => {
    const def = { caphrasCategory: null } as unknown as ItemDef;
    expect(caphrasStones(def, { id: 1, enh: 20, cap: 5, sockets: [] })).toBe(0);
  });
});