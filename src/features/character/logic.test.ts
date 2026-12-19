import { describe, expect, it } from "vitest";
import fixture from "../../../scripts/fixtures/garmoth-example.json";
import subset from "../../../scripts/fixtures/garmoth-items-subset.json";
import {
  applyToScore, bracketOf, BRACKETS, buffTotals, characterFromGarmoth, effectiveStats, enhLabel, enhLong, gearWorth, mergeSync, piecePrice,
  pieceStats, slugFrom, crystalOptions, canPlace, overLimit, activeCrystals, mergeSynced, isDirty, presetsFromGarmoth, crystalBody, buffBody, type BuffDef, type Db, type ItemDef, type SocketDef,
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

describe("crystal presets (Garmoth's rules: src/data/crystal-rules.json)", () => {
  // real api.garmoth.com/api/crystals entries (2026-12-19)
  const sock = (id: number, name: string, group: string, stats: Record<string, number>, lightstone = false): [number, SocketDef] =>
    [id, { id, name, rarity: 3, type: 0, img: null, stats, lightstone, group }];
  const sockets = new Map<number, SocketDef>([
    sock(15631, "Black Magic Crystal - Hystria", "hystria", { ms: 1, wl: 20, stam: 275 }),
    sock(15261, "JIN Dawn Crystal - All AP", "kharazad", { hap: 4 }),
    sock(15641, "Ancient Spirit's Crystal - Swiftness", "ancient-spirit", { ms: 2 }),
    sock(15721, "Secrua's Flaming Crystal", "aos", { asaed: 5 }),
    sock(15286, "WON Crystal of Dusky Ruin", "edania", { mdr: 5, edtae: 15 }),
    sock(758001, "Lightstone of Fire: Rage", "unlimited", { hap: 2 }, true),
    sock(900001, "Test AP crystal", "unlimited", { ap: 5 }),
  ]);
  const ids = (slot: number) => crystalOptions(slot, sockets).map((s) => s.id).sort();

  it("each slot offers only the crystals Garmoth allows there", () => {
    expect(ids(1)).toEqual([15286, 15631, 900001]); // no lightstones, Secrua (aos), Kharazad or Ancient Spirit
    expect(ids(15)).toEqual([15641]);
    expect(ids(30)).toEqual([15261]);
    expect(ids(18)).toEqual([]); // not a crystal slot
  });

  it("group limits: a third Hystria crystal is refused, swapping one in place is fine", () => {
    const two = { 1: 15631, 2: 15631 };
    expect(canPlace(two, 3, 15631, sockets)).toBe(false);
    expect(canPlace(two, 2, 15631, sockets)).toBe(true);
    expect(canPlace(two, 3, 15286, sockets)).toBe(true);
    expect(overLimit({ 1: 15631, 2: 15631, 3: 15631 }, sockets)).toEqual([{ group: "hystria", count: 3, max: 2 }]);
  });

  it("a build uses its linked crystal preset, else the Garmoth one with the same id, else its imported crystals", () => {
    const builds = [{ id: "a", garmothId: 77, owner: "u", name: "Grind", crystals: { 1: 15286 }, synced: null }];
    const p = { ...char.presets[0], crystals: { 1: 15631 } };
    expect(activeCrystals({ ...p, crystalPreset: "a" }, builds)).toEqual({ 1: 15286 });
    expect(activeCrystals({ ...p, crystalPreset: null }, builds)).toEqual({});
    expect(activeCrystals({ ...p, crystalBuildId: 77 }, builds)).toEqual({ 1: 15286 });
    expect(activeCrystals({ ...p, crystalBuildId: 5 }, builds)).toEqual({ 1: 15631 });
  });

  it("with unknown starting crystals (older data) the score is not changed by crystals", () => {
    const sdb: Db = { ...db, sockets };
    const p = { ...char.presets[0], crystals: null };
    expect(effectiveStats(p, sdb, {}, { 1: 15286, 2: 900001 }).score.ap).toBe(p.score.ap);
  });
  it("changing crystals moves the score by the difference from the imported crystals", () => {
    const sdb: Db = { ...db, sockets };
    const p = { ...char.presets[0], crystals: { 1: 15286 } };
    const same = effectiveStats(p, sdb, {}, { 1: 15286 });
    expect(same.score.ap).toBe(p.score.ap);
    const more = effectiveStats(p, sdb, {}, { 1: 15286, 2: 900001 });
    expect(more.score.ap).toBe((p.score.ap ?? 0) + 5);
  });
});

describe("re-syncing presets from Garmoth", () => {
  const body = (b: { name: string; crystals: Record<string, number> }) => JSON.stringify({ name: b.name, crystals: b.crystals });
  const mk = (id: string, garmothId: number | null, name: string, crystals: Record<string, number>, synced = true) =>
    ({ id, garmothId, owner: "u1", name, crystals, synced: synced ? body({ name, crystals }) : null });
  it("updates clean presets, keeps unsaved edits and local presets, adds new ones, drops ones deleted on Garmoth", () => {
    const local = [
      mk("g:1", 1, "Grind", { 1: 10 }),                                          // clean → replaced by Garmoth's copy
      { ...mk("g:2", 2, "PvP", { 1: 20 }), name: "PvP (edited)" },              // unsaved local edit → kept
      mk("g:3", 3, "Old", { 1: 30 }),                                            // gone from Garmoth, clean → dropped
      mk("l:x", null, "Mine", { 1: 40 }, false),                                 // never saved → kept
    ];
    const fresh = [mk("g:1", 1, "Grind", { 1: 11 }), mk("g:2", 2, "PvP", { 1: 21 }), mk("g:4", 4, "New", { 1: 50 })];
    const out = mergeSynced(local, fresh, "u1", body, true);
    expect(out.map((b) => b.id)).toEqual(["g:1", "g:2", "l:x", "g:4"]);
    expect(out[0].crystals).toEqual({ 1: 11 });
    expect(out[1]).toMatchObject({ name: "PvP (edited)", crystals: { 1: 20 } });
    expect(isDirty(out[1], body)).toBe(true);
    expect(isDirty(out[0], body)).toBe(false);
  });
  it("an incomplete list (public only, or a failed download) never deletes presets", () => {
    const local = [mk("g:1", 1, "Private", { 1: 10 })];
    expect(mergeSynced(local, [], "u1", body, false)).toEqual(local);
  });
  it("another owner's presets are left alone", () => {
    const other = { ...mk("g:9", 9, "Theirs", { 1: 1 }), owner: "u2" };
    expect(mergeSynced([other], [], "u1", body, true)).toEqual([other]);
  });
});

describe("Garmoth preset lists → app presets", () => {
  // shapes of api.garmoth.com/api/crystals/builds/<user> and /consumables/builds/<user>
  const crystals = { own: [{ id: 77, name: "Grind", crystals: { 1: "15631", 2: 15286, 99: 1 }, public: 1 }, { id: 78, name: "", crystals: [] }],
    other: [{ id: 5, name: "Friend's", crystals: { 1: 15286 } }] };
  const consumables = { own: [{ id: 3511497, name: "Grind food", consumables: [9692, "795"] }] };
  it("keeps the user's own presets (editable) and others' (read-only), numbers only, real slots only", () => {
    const r = presetsFromGarmoth("u1", crystals, consumables);
    expect(r.crystals).toEqual([
      { id: "g:77", garmothId: 77, owner: "u1", name: "Grind", crystals: { 1: 15631, 2: 15286 }, synced: crystalBody({ name: "Grind", crystals: { 1: 15631, 2: 15286 } }) },
      { id: "g:78", garmothId: 78, owner: "u1", name: "Crystal preset 78", crystals: {}, synced: crystalBody({ name: "Crystal preset 78", crystals: {} }) },
      { id: "g:5", garmothId: 5, owner: null, name: "Friend's", crystals: { 1: 15286 }, synced: crystalBody({ name: "Friend's", crystals: { 1: 15286 } }), readOnly: true },
    ]);
    expect(r.consumables).toEqual([
      { id: "g:3511497", garmothId: 3511497, owner: "u1", name: "Grind food", consumables: [9692, 795], synced: buffBody({ name: "Grind food", consumables: [9692, 795] }) },
    ]);
  });
  it("missing or broken lists give no presets", () => expect(presetsFromGarmoth("u1", null, { own: "x" })).toEqual({ owner: "u1", crystals: [], consumables: [] }));
});

describe("starting crystals of imported builds", () => {
  it("a build without a Garmoth crystal preset starts from no crystals; one with a preset waits for its download", () => {
    const fx = structuredClone(fixture as any);
    const builds = fx.pinia?.GearBuilder?.builds ?? fx.builds;
    builds[0].crystal_build_id = 77;
    builds[1].crystal_build_id = null;
    const c = characterFromGarmoth("XmPl3Chr4c", fx.pinia?.GearBuilder ?? fx, 1);
    expect(c.presets[0].crystals).toBeNull();
    expect(c.presets[1].crystals).toEqual({});
  });
});

describe("re-sync keeps the crystal preset chosen in the app", () => {
  it("per build, matched by Garmoth build id", () => {
    const old = { ...char, presets: char.presets.map((p, i) => (i === 0 ? { ...p, crystalPreset: "l:mine" } : p)) };
    const merged = mergeSync(old, characterFromGarmoth("XmPl3Chr4c", fixture as any, 2));
    expect(merged.presets[0].crystalPreset).toBe("l:mine");
    expect(merged.presets[1].crystalPreset).toBeUndefined();
  });
});
