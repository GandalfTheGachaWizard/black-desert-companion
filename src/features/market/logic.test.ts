import { describe, expect, it } from "vitest";
import { alertHolds, crossing, enhLabel, filterRows, hotChangePct, sortRows, summaryOrder, taxBreakdown, type Row } from "./logic";

const row = (p: Partial<Row>): Row => ({
  key: p.name ?? "x", id: 1, enh: 0, name: "x", cat: "Materials", fav: false, price: null, change24h: null, change7d: null,
  stock: null, trades: null, lastSold: null, hasAlert: false, ...p,
});

describe("taxBreakdown", () => {
  it("keeps 65% without value pack", () => {
    const t = taxBreakdown(1_000_000, 2, { valuePack: false, merchantRing: false, familyFame: 0 });
    expect(t.gross).toBe(2_000_000);
    expect(t.net).toBeCloseTo(1_300_000);
    expect(t.tax).toBeCloseTo(700_000);
  });
  it("value pack keeps 84.5%, ring and fame add on top", () => {
    expect(taxBreakdown(100, 1, { valuePack: true, merchantRing: false, familyFame: 0 }).keptPct).toBeCloseTo(84.5);
    expect(taxBreakdown(100, 1, { valuePack: true, merchantRing: true, familyFame: 0 }).keptPct).toBeCloseTo(87.75);
    expect(taxBreakdown(100, 1, { valuePack: true, merchantRing: true, familyFame: 7000 }).keptPct).toBeCloseTo(88.725);
  });
  it("clamps negatives", () => expect(taxBreakdown(-5, 3, { valuePack: true, merchantRing: false, familyFame: 0 }).gross).toBe(0));
});

describe("alerts", () => {
  it("holds", () => {
    expect(alertHolds("below", 100, 100)).toBe(true);
    expect(alertHolds("below", 100, 101)).toBe(false);
    expect(alertHolds("above", 100, 150)).toBe(true);
    expect(alertHolds("above", null, 150)).toBe(false);
    expect(alertHolds("below", 100, null)).toBe(false);
  });
  it("fires once per crossing", () => {
    let held: boolean | undefined;
    const seq = [120, 95, 90, 110, 80].map((p) => {
      const r = crossing(held, "below", 100, p);
      held = r.held;
      return r.fire;
    });
    expect(seq).toEqual([false, true, false, false, true]);
  });
  it("fires on first observation when already past the threshold", () => expect(crossing(undefined, "above", 10, 20).fire).toBe(true));
});

describe("rows", () => {
  const rows = [row({ name: "b", price: 5, change7d: -20 }), row({ name: "a", price: null, fav: true }), row({ name: "c", price: 9, cat: "Gear", change7d: 3 })];
  it("sorts with nulls last both ways", () => {
    expect(sortRows(rows, { key: "price", desc: false }).map((r) => r.name)).toEqual(["b", "c", "a"]);
    expect(sortRows(rows, { key: "price", desc: true }).map((r) => r.name)).toEqual(["c", "b", "a"]);
    expect(sortRows(rows, { key: "name", desc: true }).map((r) => r.name)).toEqual(["c", "b", "a"]);
  });
  it("filters by category and favourites", () => {
    expect(filterRows(rows, "Gear", false).map((r) => r.name)).toEqual(["c"]);
    expect(filterRows(rows, "All", true).map((r) => r.name)).toEqual(["a"]);
  });
  it("summary: favourites first, then biggest 7d move", () => {
    const s = summaryOrder(rows.map((r) => ({ name: r.name, favorite: r.fav, change7d: r.change7d })));
    expect(s.map((r) => r.name)).toEqual(["a", "b", "c"]);
  });
});

describe("hot list + labels", () => {
  it("hot change %", () => {
    expect(hotChangePct(8_600_000, 2, 1_450_000)).toBeCloseTo(-14.43, 1);
    expect(hotChangePct(635_000, 1, 150_000)).toBeCloseTo(30.93, 1);
    expect(hotChangePct(100, 1, 0)).toBeNull();
  });
  it("enhancement labels", () => {
    expect(enhLabel(0, 20)).toBe("");
    expect(enhLabel(15, 20)).toBe("+15");
    expect(enhLabel(20, 20)).toBe("PEN");
    expect(enhLabel(4, 5)).toBe("TET");
  });
});
