import { describe, expect, it } from "vitest";
import fixture from "../../../scripts/fixtures/garmoth-example.json";
import subset from "../../../scripts/fixtures/garmoth-items-subset.json";
import {
  applyToScore, bracketOf, BRACKETS, buffTotals, characterFromGarmoth, effectiveStats, enhLabel, enhLong, gearWorth, mergeSync, piecePrice,
  pieceStats, slugFrom, type BuffDef, type Db, type ItemDef, type SocketDef,
} from "./logic";

// Real Garmoth data (scripts/fixtures, anonymized copy of a public garmoth.com character and api.garmoth.com)
const db: Db = {
  items: new Map(Object.values(subset.items as Record<string, any>).map((v): [number, ItemDef] => [v.main_key, {
    id: v.main_key, name: v.name, rarity: v.rarity, type: v.type, img: v.img, enh: v.enhancements, sockets: v.crystals, group: v.group, classes: v.classes,
  }])),
  sockets: new Map((subset.crystals as any[]).map((v): [number, SocketDef] => [v.main_key, { id: v.main_key, name: v.lang, rarity: v.rarity, type: v.type, img: v.img, stats: v.stats, lightstone: !!v.is_lightstone }])),
};
const buffs = new Map((subset.consumables as any[]).map((v): [number, BuffDef] => [v.main_key, { id: v.main_key, name: v.name, type: v.type, img: v.img, stats: v.stats, rarity: v.rarity }]));
const char = characterFromGarmoth("XmPl3Chr4c", fixture as any, 1);

describe("labels & slugs", () => {
  it("Garmoth enhancement numerals", () => {
    expect(enhLabel(5, 6)).toBe("V"); // PEN accessory
    expect(enhLabel(4, 6)).toBe("IV"); // TET boss armour
    expect(enhLabel(15, 21)).toBe("+15");
    expect(enhLabel(20, 21)).toBe("V"); // PEN weapon
    expect(enhLabel(0, 21)).toBe("");
    expect(enhLong(17, 21)).toBe("DUO (II)");
    expect(enhLong(3, 6)).toBe("TRI (III)");
  });
  it("slug parsing", () => {
    expect(slugFrom("https://garmoth.com/character/XmPl3Chr4c")).toBe("XmPl3Chr4c");
    expect(slugFrom(" UpKkdNdTH7 ")).toBe("UpKkdNdTH7");
    expect(slugFrom("garmoth.com/guides")).toBeNull();
  });
});

describe("Garmoth payload → character", () => {
  it("maps class, presets and gear", () => {
    expect(char.key).toBe("garmoth:XmPl3Chr4c");
    expect(char.classId).toBe(24); // Woosa
    expect(char.level).toBe(62);
    expect(char.presets.length).toBe(2);
    expect(char.presets[0].name).toBe("Build #1");
    expect(char.presets[0].score).toMatchObject({ ap: 324, aap: 326, dp: 426, score: 751 });
    expect(char.presets[0].gear.helmet).toEqual({ id: 719897, enh: 4, cap: 0, sockets: [0, 0] });
    expect(char.presets[0].gear.artifact1?.sockets).toEqual([758001, 758001]);
    expect(char.presets[0].gear.book).toBeUndefined(); // empty slot (main_key 0)
  });
  it("re-sync keeps local edits of unchanged builds", () => {
    const edited = structuredClone(char);
    edited.presets[0].gear.helmet = { id: 719897, enh: 5, cap: 0, sockets: [0, 0] };
    const merged = mergeSync(edited, characterFromGarmoth("XmPl3Chr4c", fixture as any, 2));
    expect(merged.presets[0].gear.helmet?.enh).toBe(5);
    expect(merged.syncedAt).toBe(2);
  });
});

describe("stats", () => {
  const p = char.presets[0];
  it("main weapon AP counts for AP only, awakening for AAP only", () => {
    const main = pieceStats("main_weapon", p.gear.main_weapon, db);
    expect(main.ap).toBeGreaterThan(0);
    expect(main.aap).toBeUndefined();
    const awk = pieceStats("awakening_weapon", p.gear.awakening_weapon, db);
    expect(awk.aap).toBeGreaterThan(0);
    expect(awk.ap).toBeUndefined();
    expect(pieceStats("ring1", p.gear.ring1, db)).toMatchObject({ ap: 20, aap: 20, acc: 12 }); // Starlit ring PEN
  });
  it("lightstones add their stats", () => expect(pieceStats("artifact1", p.gear.artifact1, db).hap).toBe(4));
  it("untouched preset = Garmoth score", () => expect(effectiveStats(p, db, {}).score).toEqual({ ...p.score }));
  it("slot edits move the score by the exact item difference", () => {
    const edited = { ...p, gear: { ...p.gear, helmet: { ...p.gear.helmet!, enh: 5 }, ring1: { ...p.gear.ring1!, enh: 4 } } };
    const s = effectiveStats(edited, db, {}).score;
    expect(s.dp).toBe(426 + 3); // Labreska's Helmet TET 102 DP → PEN 105 DP
    expect(s.ap).toBe(324 - 3); // ring PEN 20 AP → TET 17 AP
    expect(s.aap).toBe(326 - 3);
    expect(s.score).toBe(Math.round((321 + 323) / 2 + 429));
  });
  it("buffs from Garmoth's consumable table", () => {
    const t = buffTotals([9692, 793], buffs, undefined, false);
    expect(t.eaam).toBe(30); // Simple Cron Meal: Extra AP Against Monsters
    expect(t.hap).toBe(10); // Giant's Draught: Hidden AP
    expect(t.hp).toBe(300);
    const s = applyToScore({ ap: 300, aap: 300, dp: 300, monsterap: 1000, totalap: 600 }, t);
    expect(s).toMatchObject({ ap: 300, monsterap: 1040, totalap: 610 });
  });
});

describe("brackets & worth", () => {
  it("AP bracket lookup (garmoth.com/brackets)", () => {
    const b = bracketOf(BRACKETS.ap, 324);
    expect(b.current).toMatchObject({ low: 321, high: 327, bonus: 205 });
    expect(b.toNext).toBe(4);
    expect(bracketOf(BRACKETS.ap, 50).current).toBeNull();
  });
  it("prices only the exact enhancement band", () => {
    const bands = [{ minEnhance: 0, maxEnhance: 0, basePrice: 100 }, { minEnhance: 5, maxEnhance: 5, basePrice: 900 }];
    expect(piecePrice(bands, 5)).toBe(900);
    expect(piecePrice(bands, 3)).toBeNull();
    const w = gearWorth({ ring1: { id: 1, enh: 5, cap: 0, sockets: [] }, ring2: { id: 1, enh: 3, cap: 0, sockets: [] } }, { 1: bands });
    expect(w).toEqual({ total: 900, priced: 1, unpriced: 1 });
  });
});
