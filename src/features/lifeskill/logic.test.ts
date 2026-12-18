import { describe, expect, it } from "vitest";
import snapshot from "@/data/lifeskill.json";
import {
  agrisAvg, buyPrice, craftRow, gatherRotation, gatherValue, levelLabel, masteryFromLevel, masteryShare, pickTier, planTree, rankCrafts, rollAvg, royalRows,
  secondsPerCraft, sellValue, shoppingList, DEFAULT_GATHER, type LifeData, type PriceBook, type Recipe, type Settings,
} from "./logic";

const d = snapshot as unknown as LifeData;
const S: Settings = {
  levels: { cooking: 81, alchemy: 81, processing: 81 }, mastery: { cooking: 1000, alchemy: 1000, processing: 1000 },
  timing: { cookingSeconds: 1.1, alchemySeconds: 1.1, processingSuccess: 100, processingMastery: 1000, massProcess: true },
  sellRare: true, sellSides: true, treasures: false, craftSubs: false,
};
const beer: Recipe = {
  s: "cooking", d: "", sec: null, q: 1, y: 2.5, ing: [{ id: 7001, q: 5, alt: [[7001, 5], [7006, 2]] }, { id: 9059, q: 6 }, { id: 9005, q: 2 }, { id: 9002, q: 1 }],
  yl: [
    { min: 31, max: null, l: [["product", 9213, 1, 1, 4], ["rare", 9283, 0.2, 1, 2], ["side", 9780, 0.01176, 1, 3]] },
    { min: 21, max: 30, l: [["product", 9213, 1, 1, 4], ["rare", 9283, 0.1, 1, 2]] },
    { min: null, max: 10, l: [["product", 9213, 1, 1, 2]] },
  ],
};
const mini: LifeData = { ...d, recipes: { 9213: beer }, treasures: [], salesPerDay: { 9213: 900000 } };
const pb = (prices: Record<number, number>, vendor: Record<string, number> = { 9059: 30, 9005: 20, 9002: 20 }): PriceBook => ({
  market: new Map(Object.entries(prices).map(([k, v]) => [Number(k), { price: v, stock: 1000, trades: 1 }])), keep: 0.845, vendor, fallback: { 9780: 20000 },
});

describe("levels & mastery", () => {
  it("level labels and mastery from level", () => {
    expect(levelLabel(81)).toBe("Guru 1");
    expect(levelLabel(31)).toBe("Professional 1");
    expect(masteryFromLevel(81)).toBe(555);
    expect(masteryFromLevel(130)).toBe(800);
  });
  it("mastery tables step every 50", () => {
    const t = { 0: 0, 50: 5, 1000: 17.8, 3000: 62.5 };
    expect(masteryShare(t, 1049)).toBeCloseTo(0.178);
    expect(masteryShare(t, 9999)).toBeCloseTo(0.625);
  });
  it("roll average", () => expect(rollAvg(1, 4, 0)).toBe(2.5));
});

describe("yields (BDO Workshop parity)", () => {
  it("picks the level's yield tier", () => {
    expect(pickTier(beer.yl, 25)!.min).toBe(21);
    expect(pickTier(beer.yl, 81)!.min).toBe(31);
    expect(pickTier(beer.yl, 5)!.max).toBe(10);
  });
  it("no level / no mastery = BDO Workshop's defaults (yield 2.5, rare 0.3 per craft)", () => {
    const r = craftRow(9213, mini, { ...S, levels: { cooking: 0, alchemy: 0, processing: 0 }, mastery: { cooking: 0, alchemy: 0, processing: 0 } }, pb({ 9213: 3000, 9283: 6000, 7001: 3000, 7006: 12500 }))!;
    expect(r.yields.product).toBeCloseTo(2.5);
    expect(r.yields.rare).toBeCloseTo(0.3);
  });
  it("mastery raises product and rare yield", () => {
    const lo = craftRow(9213, mini, { ...S, mastery: { ...S.mastery, cooking: 0 } }, pb({ 9213: 3000, 9283: 6000, 7001: 3000 }))!;
    const hi = craftRow(9213, mini, S, pb({ 9213: 3000, 9283: 6000, 7001: 3000 }))!;
    expect(hi.yields.product).toBeGreaterThan(lo.yields.product);
    expect(hi.yields.rare).toBeGreaterThan(lo.yields.rare);
  });
});

describe("prices & economics", () => {
  it("buys at the cheaper of vendor and market; sells after tax", () => {
    const p = pb({ 9059: 10, 9213: 1000 });
    expect(buyPrice(9059, p)).toBe(10);
    expect(buyPrice(9005, p)).toBe(20);
    expect(buyPrice(123456, p)).toBeNull();
    expect(sellValue(9213, p)).toBeCloseTo(845);
    expect(sellValue(9780, p)).toBe(20000); // not on market: fallback value
  });
  it("picks the cheapest alternative ingredient", () => {
    const r = craftRow(9213, mini, S, pb({ 9213: 3000, 9283: 6000, 7001: 3000, 7006: 5000 }))!;
    expect(r.ingredients[0]).toMatchObject({ id: 7006, qty: 2 }); // 2 × 5000 < 5 × 3000
    expect(r.cost).toBe(10000 + 6 * 30 + 2 * 20 + 20);
  });
  it("silver per hour = profit per craft × crafts per hour", () => {
    const r = craftRow(9213, mini, S, pb({ 9213: 3000, 9283: 6000, 7001: 3000 }))!;
    expect(r.seconds).toBe(1.1);
    expect(r.perHour).toBeCloseTo((r.profit / 1.1) * 3600);
  });
  it("mass processing divides the time of mass-processable crafts", () => {
    const heat: Recipe = { s: "processing", d: "Heating", sec: 6, q: 1, y: 2.5, ing: [], yl: [] };
    const t = secondsPerCraft(heat, S.timing, d);
    expect(t).toBeLessThan(6);
    expect(secondsPerCraft(heat, { ...S.timing, massProcess: false }, d)).toBe(6);
    expect(secondsPerCraft({ ...heat, d: "Simple Alchemy" }, S.timing, d)).toBe(6);
  });
});

describe("planner", () => {
  it("shopping list sums what to buy", () => {
    const p = pb({ 9213: 3000, 7001: 3000 });
    const tree = planTree(9213, 100, mini, S, p, {});
    const list = shoppingList(tree);
    expect(list.find((x) => x.id === 7001)?.qty).toBe(500);
    expect(list.find((x) => x.id === 9059)?.qty).toBe(600);
  });
});

describe("snapshot", () => {
  it("has recipes, gathering and royal workshop data", () => {
    expect(Object.keys(d.recipes).length).toBeGreaterThan(100);
    expect(d.gathering.rotations.length).toBeGreaterThan(5);
    expect(d.royal.recipes.length).toBeGreaterThan(10);
  });
  it("ranks crafts with flat prices without crashing", () => {
    const flat: PriceBook = { market: new Map(Object.keys(d.items).map((k) => [Number(k), { price: 1000, stock: 1, trades: 1 }])), keep: 0.845, vendor: d.vendor, fallback: d.fallback };
    const rows = rankCrafts(d, S, flat);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows[0].perHour).toBeGreaterThanOrEqual(rows[rows.length - 1].perHour);
  });
  it("gathering: mastery and Agris raise output", () => {
    const rot = d.gathering.rotations[0];
    const flat: PriceBook = { market: new Map(Object.keys(d.items).map((k) => [Number(k), { price: 1000, stock: 1, trades: 1 }])), keep: 1, vendor: {}, fallback: {} };
    const lo = gatherValue(gatherRotation(rot, d.gathering, { ...DEFAULT_GATHER, mastery: 500 }), d.gathering, flat).total;
    const hi = gatherValue(gatherRotation(rot, d.gathering, DEFAULT_GATHER), d.gathering, flat).total;
    expect(hi).toBeGreaterThan(lo);
    expect(agrisAvg(2, 4)).toBeCloseTo((3 + 4 + 6) / 3);
  });
  it("royal workshop: trade goods get the bargain bonus", () => {
    const empty: PriceBook = { market: new Map(), keep: 1, vendor: {}, fallback: {} };
    const a = royalRows(d, empty, 1, false), b = royalRows(d, empty, 100, true);
    const trade = a.find((r) => r.recipe.sale.kind === "trade")!;
    expect(b.find((r) => r.recipe.id === trade.recipe.id)!.sale).toBeGreaterThan(trade.sale);
  });
});

describe("life-skill table sorting", () => {
  it("sorts by the chosen column, nulls last in both directions, text A→Z", async () => {
    const { sortBy } = await import("./widgets");
    const rows = [{ n: "b", v: 2 }, { n: "a", v: null }, { n: "c", v: 5 }];
    const cols = [{ id: "v", get: (r: (typeof rows)[number]) => r.v }, { id: "n", get: (r: (typeof rows)[number]) => r.n, text: true }];
    expect(sortBy(rows, cols, { key: "v", desc: true }).map((r) => r.n)).toEqual(["c", "b", "a"]);
    expect(sortBy(rows, cols, { key: "v", desc: false }).map((r) => r.n)).toEqual(["b", "c", "a"]);
    expect(sortBy(rows, cols, { key: "n", desc: false }).map((r) => r.n)).toEqual(["a", "b", "c"]);
  });
});
