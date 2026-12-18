import { describe, expect, it } from "vitest";
import {
  caphrasGain, caphrasNeeded, CAPHRAS, chance, cumulative, defaultFsGain, expectedCost, expectedTaps, failstackValue, GROUPS, historyStats,
  levelName, softcapFs, stackBuild, STACK_TABLES, tap, tapChances, tapsForConfidence,
} from "./math";

/**
 * Reference: Garmoth's own functions, copied verbatim (minified) from its enhancing store module (getSoftcap T / getSuccessChance O),
 * bound to the extracted group table. Our port must give identical results for every group, level and failstack.
 */
const x = GROUPS as any;
const w = (e: number, t: number) => (x[e] ? x[e].data[t] : null);
const C = (e: number) => (x[e] ? x[e] : null);
// eslint-disable-next-line
function T(e: number, t: number) { let n = w(e, t), r = C(e); return !n || !r ? null : ((t: number, r: number) => { let i = r / 100; return t >= .9 || t >= i ? 0 : n.chance === 7.5 && (e == 9 || e == 100) ? 44 : Math.ceil((i - t) / (.1 * t)) })(n.chance / 100, Array.isArray(r.softcap) ? r.softcap[t] : r.softcap) }
// eslint-disable-next-line
function O(e: number, t: number, n: number) { let r = w(e, t); if (!r) return 0; let i = 0, a = r.chance / 100; if (a === 1) return 1; let o = T(e, t); if (!o) return a; let s = a / 10, c = a / 50; return i = o && n > o ? a + s * o + (n - o) * c : a + s * n, i > .9 && (i = .9), i }

describe("Garmoth chance formula", () => {
  it("matches Garmoth's functions for every group, level and failstack", () => {
    let checked = 0;
    for (const [gid, g] of Object.entries(GROUPS)) {
      for (let lv = 0; lv < g.data.length; lv++) {
        for (const fs of [0, 1, 10, 25, 44, 60, 100, 150, 250, 400]) {
          expect(chance(Number(gid), lv, fs)).toBeCloseTo(O(Number(gid), lv, fs), 12);
          checked++;
        }
        expect(softcapFs(Number(gid), lv)).toBe(T(Number(gid), lv) || 0);
      }
    }
    expect(checked).toBeGreaterThan(3000);
  });
  it("known Blackstar PRI numbers", () => {
    // Weapon (Blackstar), attempt +15 → PRI: base 13.0769 %, softcap 70 %
    expect(softcapFs(3, 15)).toBe(44);
    expect(chance(3, 15, 0)).toBeCloseTo(0.130769, 6);
    expect(chance(3, 15, 30)).toBeCloseTo(0.130769 + 0.0130769 * 30, 6);
    expect(chance(3, 15, 100)).toBeCloseTo(0.130769 + 0.0130769 * 44 + 56 * 0.00261538, 5);
    expect(chance(3, 0, 0)).toBe(1); // +0 → +1 is 100 %
  });
});

describe("attempt maths", () => {
  it("fixed chance: expected taps = 1/p and the curve is 1-(1-p)^n", () => {
    const p = chance(3, 18, 0);
    expect(expectedTaps(3, 18, 0, { gain: 0 })).toBeCloseTo(1 / p, 6);
    const c = cumulative(tapChances(3, 18, 0, { gain: 0, max: 10 }));
    expect(c[9]).toBeCloseTo(1 - (1 - p) ** 10, 10);
  });
  it("failstack growth lowers expected taps; pity caps them", () => {
    const a = expectedTaps(3, 16, 20, { gain: 0 });
    const b = expectedTaps(3, 16, 20, { gain: 3 });
    expect(b).toBeLessThan(a);
    const pity = GROUPS[3].data[16].pity!;
    const ps = tapChances(3, 16, 0, { gain: 0, usePity: true, max: pity + 2 });
    expect(ps[pity]).toBe(1);
    expect(cumulative(ps)[pity]).toBeCloseTo(1, 12);
    expect(expectedTaps(3, 16, 0, { gain: 0, usePity: true })).toBeLessThanOrEqual(pity + 1);
  });
  it("taps for a confidence level", () => {
    expect(tapsForConfidence([0.5, 0.5, 0.5], 0.75)).toBe(2);
    expect(tapsForConfidence([0.1], 0.5)).toBeNull();
  });
  it("default failstack gains", () => {
    expect(defaultFsGain(10, 20)).toBe(1);
    expect(defaultFsGain(15, 20)).toBe(2); // PRI attempt
    expect(defaultFsGain(19, 20)).toBe(6); // PEN attempt
    expect(defaultFsGain(0, 5)).toBe(2); // accessory PRI
    expect(defaultFsGain(4, 5)).toBe(6); // accessory PEN
  });
  it("level names", () => {
    expect(levelName(16, 20)).toBe("PRI (I)");
    expect(levelName(5, 5)).toBe("PEN (V)");
    expect(levelName(12, 20)).toBe("+12");
    expect(levelName(0, 20)).toBe("Base");
  });
});

describe("tap simulation", () => {
  const cron = { "17": 100, "18": 591, "19": 3670 }; // Blackstar weapon crons (Garmoth item table)
  it("success consumes failstacks", () => {
    const { st, r } = tap(3, { level: 17, fs: 50, fails: 0, lost: false }, { gain: 4, useCron: true, raw: false, cron, accessory: false, rng: () => 0 });
    expect(r.success).toBe(true);
    expect(st).toEqual({ level: 18, fs: 0, fails: 0, lost: false });
  });
  it("cron protects; without crons gear downgrades; accessories are lost", () => {
    const fail = () => 0.999999;
    const a = tap(3, { level: 17, fs: 50, fails: 0, lost: false }, { gain: 4, useCron: true, raw: false, cron, accessory: false, rng: fail });
    expect(a.st).toEqual({ level: 17, fs: 54, fails: 1, lost: false });
    expect(a.r.cronsUsed).toBe(100);
    const b = tap(3, { level: 17, fs: 50, fails: 0, lost: false }, { gain: 4, useCron: false, raw: false, cron, accessory: false, rng: fail });
    expect(b.st.level).toBe(16);
    expect(b.r.downgraded).toBe(true);
    const c = tap(9, { level: 2, fs: 30, fails: 0, lost: false }, { gain: 4, useCron: false, raw: false, cron: { "2": 865 }, accessory: true, rng: fail });
    expect(c.st.lost).toBe(true);
    const d = tap(3, { level: 15, fs: 10, fails: 0, lost: false }, { gain: 2, useCron: false, raw: false, cron, accessory: false, rng: fail });
    expect(d.st.level).toBe(15); // PRI attempt: no downgrade (no cron cost at +15)
  });
  it("pity guarantees success", () => {
    const pity = GROUPS[3].data[16].pity!;
    const r = tap(3, { level: 16, fs: 0, fails: pity, lost: false }, { gain: 3, useCron: true, raw: false, cron, accessory: false, rng: () => 0.999 });
    expect(r.r.success).toBe(true);
    expect(r.r.pity).toBe(true);
  });
});

describe("costs, failstack value, caphras, history", () => {
  it("expected cost adds materials, crons and repair", () => {
    const prices = { material: () => 1000, cron: 3_000_000, memoryFragment: 2_000_000 };
    const c = expectedCost(3, 17, 60, { gain: 0, useCron: true, cron: { "17": 100 }, accessory: false }, prices);
    expect(c.taps).toBeCloseTo(1 / chance(3, 17, 60), 6);
    expect(c.crons).toBeCloseTo(c.fails * 100, 6);
    expect(c.total).toBeCloseTo(c.materials + c.crons * 3_000_000 + c.durability * 2_000_000, 3);
  });
  it("stacking tables (Garmoth optimizer)", () => {
    const b = stackBuild(STACK_TABLES.hunger.stacks, 100, 150);
    expect(b.reached).toBeGreaterThanOrEqual(150);
    expect(b.uses).toBeGreaterThan(0);
    expect(failstackValue(80, () => 1)).toBeNull();
    expect(failstackValue(150, (k) => (k === "hunger" ? 1_000_000_000 : 0))).toMatchObject({ item: "hunger", uses: b.uses });
  });
  it("caphras needed and stat gain", () => {
    const fam = CAPHRAS["20"].boss_mainhand;
    expect(caphrasNeeded(fam, 0, 2)).toBe(fam.caphras[1] + fam.caphras[2]);
    expect(caphrasGain(fam, 0, 20).ap).toBe(fam.stats[20].ap - fam.stats[0].ap);
  });
  it("history luck", () => {
    const h = historyStats([
      { at: 1, itemId: 1, name: "x", level: 17, fs: 50, success: true, expected: 0.4 },
      { at: 2, itemId: 1, name: "x", level: 17, fs: 50, success: false, expected: 0.4 },
    ]);
    expect(h).toMatchObject({ n: 2, wins: 1, rate: 0.5 });
    expect(h.luck).toBeCloseTo(1.25);
  });
});
