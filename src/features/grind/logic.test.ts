import { describe, expect, it } from "vitest";
import snapshot from "@/data/grind-spots.json";
import { amountFactor, dropTime, lootAmount, NO_BUFFS, rateFactor, crowd, elapsed, fit, isDead, lootProfile, lootSilver, pause, perHour, perSpotAverages, picksFor, resume, risk, sortRows, spotRows, totalApText, trimGrind, type GrindData, type SpotRow } from "./logic";

const row = (p: Partial<SpotRow>): SpotRow => ({
  id: 1, name: "Spot", zone: "", category: "", catColor: "", catSort: 0, ap: 300, dp: 350, cap: null, totalAp: null, totalDp: null, players: "1", cc: [], mobType: "", specials: [], marni: "",
  noteTitle: "", noteBody: "", highTrash: null, topTrash: null, trashHr: 0, baseTrashHr: 0, silverHr: 0, sessions: 0, hours: 0, start: "", end: "", items: [], icon: null, iconImg: null, url: "", ...p,
});

describe("fit", () => {
  it("unknown without gear", () => expect(fit(row({}), null, null).status).toBe("unknown"));
  it("ready / over / close / under", () => {
    expect(fit(row({}), 305, 360).status).toBe("ready");
    expect(fit(row({}), 330, 350).status).toBe("over");
    expect(fit(row({}), 290, 340).status).toBe("close");
    expect(fit(row({}), 270, 300).status).toBe("under");
  });
  it("low DP blocks 'ready'", () => expect(fit(row({}), 305, 320).status).toBe("close"));
  it("score peaks inside 0..25 AP over", () => {
    expect(fit(row({}), 310, 360).score).toBe(1);
    expect(fit(row({}), 280, 360).score).toBeCloseTo(1 - 20 / 60);
  });
});

describe("insights", () => {
  it("loot profile = trash share of silver", () => {
    const r = row({ silverHr: 100, items: [
      { key: "a", id: 1, name: "Trash", baseRate: 0, rate: 1, price: 80, taxed: false, value: 80, trash: true, img: null },
      { key: "b", id: 2, name: "Rare", baseRate: 0, rate: 1, price: 20, taxed: true, value: 20, trash: false, img: null },
    ] });
    const lp = lootProfile(r);
    expect(lp.trashShare).toBe(0.8);
    expect(lp.label).toMatch(/Steady/);
    expect(lp.topRares.map((i) => i.name)).toEqual(["Rare"]);
  });
  it("crowd by sessions per week", () => {
    expect(crowd(row({ sessions: 700, start: "2026-01-01", end: "2026-01-08" })).label).toBe("Popular");
    expect(crowd(row({ sessions: 10, start: "2026-01-01", end: "2026-01-08" })).label).toBe("Rarely grinded");
  });
  it("risk from CC and note wording", () => {
    expect(risk(row({ cc: ["stun", "bound", "knockdown"] })).label).toBe("High risk");
    expect(risk(row({ cc: ["stun", "bound"] })).label).toBe("Moderate risk");
    expect(risk(row({ noteBody: "mobs can one-shot you" })).label).toBe("High risk");
    expect(risk(row({})).label).toBe("Low risk");
  });
  it("picks: only ready/over, live spots, by silver/hr", () => {
    const rows = [row({ id: 1, ap: 280, silverHr: 1 }), row({ id: 2, ap: 300, silverHr: 5 }), row({ id: 3, ap: 340, silverHr: 9 }), row({ id: 4, ap: 280, silverHr: 9, category: "Dead" })];
    expect(picksFor(rows, 305, 400).map((p) => p.row.id)).toEqual([2, 1]);
    expect(picksFor(rows, null, null)).toEqual([]);
  });
  it("sort by fit puts doable spots first", () => {
    const rows = [row({ id: 1, ap: 340, silverHr: 9 }), row({ id: 2, ap: 300, silverHr: 5 })].map((r) => ({ row: r, fit: fit(r, 305, 400) }));
    expect(sortRows(rows, "fit", true).map((x) => x.row.id)).toEqual([2, 1]);
    expect(sortRows(rows, "silver", true).map((x) => x.row.id)).toEqual([1, 2]);
  });
});

describe("total AP requirement and caps", () => {
  // shape of Garmoth's GrindTracker.spots entry (Crypt of Resting Thoughts, 2026-12-19)
  const state = { pinia: { GrindTracker: { spots: { 262: { id: 262, name: "Crypt of Resting Thoughts", ap: "310", dp: "400", initial: 888, cap: 1130, total_dp: 440, mode: 0, drops: [] } } },
    GrindCollective: { collectives: [{ grindspot_id: 262, name: "Crypt of Resting Thoughts", total_minutes: 60, drops: [] }] } } };
  it("keeps Garmoth's total AP range and total DP", () => {
    const g = trimGrind(state, "test");
    expect(g.spots["262"]).toMatchObject({ ap: 310, dp: 400, totalAp: 888, cap: 1130, totalDp: 440 });
    expect(spotRows(g, null, 0.845)[0]).toMatchObject({ totalAp: 888, cap: 1130, totalDp: 440 });
  });
  it("wording: needed – cap, then total DP; missing parts left out", () => {
    expect(totalApText(row({ totalAp: 888, cap: 1130, totalDp: 440 }))).toBe("Total AP 888–1,130 · DP 440");
    expect(totalApText(row({ totalAp: null, cap: 1130, totalDp: null }))).toBe("Total AP cap 1,130");
    expect(totalApText(row({ totalAp: 888, cap: null, totalDp: null }))).toBe("Total AP 888+");
    expect(totalApText(row({}))).toBe(null);
  });
  it("the bundled snapshot has them", () => {
    const g = snapshot as unknown as GrindData;
    expect(Object.values(g.spots).filter((s) => s.totalAp && s.cap && s.totalDp).length).toBeGreaterThan(50);
  });
});

describe("snapshot → rows", () => {
  const g = snapshot as unknown as GrindData;
  it("has spots with silver/hr from collectives", () => {
    const rows = spotRows(g, null, 0.845);
    expect(rows.length).toBeGreaterThan(40);
    expect(rows[0].silverHr).toBeGreaterThan(rows[rows.length - 1].silverHr);
    const live = rows.filter((r) => !isDead(r));
    expect(live.every((r) => r.items.length > 0)).toBe(true);
  });
  it("taxed drops are reduced by the kept share", () => {
    const a = spotRows(g, null, 1), b = spotRows(g, null, 0.5);
    const ra = a.find((r) => r.items.some((i) => i.taxed))!;
    const rb = b.find((r) => r.id === ra.id)!;
    expect(rb.silverHr).toBeLessThan(ra.silverHr);
  });
});

describe("drop buffs (Garmoth collective math)", () => {
  it("item drop amount → trash multiplier", () => {
    expect(amountFactor(0)).toBe(1);
    expect(amountFactor(100)).toBe(2);
    expect(amountFactor(150)).toBeCloseTo(2.42); // Agris: 150 - 8
    expect(amountFactor(350)).toBeCloseTo(4.39); // 350 - 3 - 8
    expect(amountFactor(150, { agris: 2.45 })).toBe(2.45); // measured ratio wins
  });
  it("loot toggles and rate", () => {
    expect(lootAmount(2, false, false)).toBe(100);
    expect(lootAmount(1, true, true)).toBe(300);
    expect(lootAmount(0, false, true)).toBe(0); // coin needs Agris
    expect(rateFactor(100)).toBe(2);
  });
  it("drop time wording", () => {
    expect(dropTime(120)).toBe("2.00 per min");
    expect(dropTime(6)).toBe("every 10 min");
    expect(dropTime(0.5)).toBe("every 2h 0m");
  });
  it("buffs scale trash by amount and other drops by rate", () => {
    const g = snapshot as unknown as GrindData;
    const base = spotRows(g, null, 1, NO_BUFFS), buffed = spotRows(g, null, 1, { rate: 100, amount: 100 });
    const b0 = base.find((r) => r.trashHr > 0 && !r.specials.includes("no-scroll") && !g.meta[String(r.id)]?.dropRatios)!;
    const b1 = buffed.find((r) => r.id === b0.id)!;
    expect(b1.trashHr).toBeCloseTo(b0.trashHr * 2);
    const rare0 = b0.items.find((i) => !i.trash && i.key !== "820905_0")!;
    expect(b1.items.find((i) => i.key === rare0.key)!.rate).toBeCloseTo(rare0.rate * 2);
  });
});

describe("session timer & silver", () => {
  it("elapsed excludes pauses and survives restarts (timestamps only)", () => {
    let r = { spotId: 1, startedAt: 0, pausedAt: null as number | null, pausedMs: 0 };
    expect(elapsed(r, 60_000)).toBe(60_000);
    r = pause(r, 60_000);
    expect(elapsed(r, 600_000)).toBe(60_000);
    r = resume(r, 120_000);
    expect(elapsed(r, 180_000)).toBe(120_000);
    expect(elapsed(null)).toBe(0);
  });
  it("loot silver applies tax to taxed items only", () => {
    const prices: Record<string, { price: number; taxed: boolean }> = { a: { price: 100, taxed: false }, b: { price: 1000, taxed: true } };
    expect(lootSilver({ a: 10, b: 2 }, (k) => prices[k], 0.845)).toBeCloseTo(1000 + 1690);
  });
  it("silver/hr and per-spot averages are time weighted", () => {
    expect(perHour(1e6, 30 * 60_000)).toBe(2e6);
    expect(perHour(1e6, 10_000)).toBe(0);
    const avg = perSpotAverages([
      { id: "1", at: 0, spotId: 7, spotName: "X", ms: 3600_000, silver: 100, counts: {}, agris: false, lootScroll: false, note: "" },
      { id: "2", at: 0, spotId: 7, spotName: "X", ms: 2 * 3600_000, silver: 500, counts: {}, agris: false, lootScroll: false, note: "" },
    ], new Map([[7, 300]]));
    expect(avg).toEqual([{ spotId: 7, name: "X", mine: 200, community: 300, sessions: 2, hours: 3 }]);
  });
});