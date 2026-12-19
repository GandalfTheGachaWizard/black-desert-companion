import bracketData from "@/data/character.json";
import crystalRules from "@/data/crystal-rules.json";

/**
 * Pure Character Planner logic (tested in logic.test.ts): Garmoth payload → characters, enhancement labels,
 * stat sums from Garmoth's item data, edit deltas, buffs, brackets and gear worth.
 *
 * Stat truth: AP/AAP/DP (and Accuracy/Evasion/DR/Monster AP when Garmoth's score has them) come from the imported Garmoth
 * score, which includes everything Garmoth knows (class base, sets, caphras, crystals, addons…). Editing a slot changes them by
 * exactly the difference between the new and the imported piece's stats from Garmoth's item table (api.garmoth.com
 * /api/equipment/items: per-enhancement-level stats). Set bonuses and caphras levels are not recomputed.
 */

// ------------------------------------------------------------------ classes (Garmoth id ↔ Pearl Abyss id), from bdocomp/classhub.py
export const CLASSES: { slug: string; name: string; gid: number; paId: number }[] = [
  ["warrior", "Warrior", 5, 0], ["ranger", "Ranger", 1, 4], ["sorceress", "Sorceress", 2, 8], ["berserker", "Berserker", 0, 12],
  ["tamer", "Tamer", 3, 16], ["musa", "Musa", 8, 20], ["maehwa", "Maehwa", 9, 21], ["valkyrie", "Valkyrie", 4, 24],
  ["kunoichi", "Kunoichi", 11, 25], ["ninja", "Ninja", 10, 26], ["wizard", "Wizard", 7, 28], ["witch", "Witch", 6, 31],
  ["striker", "Striker", 13, 19], ["mystic", "Mystic", 14, 23], ["lahn", "Lahn", 15, 11], ["archer", "Archer", 16, 29],
  ["dark-knight", "Dark Knight", 12, 27], ["shai", "Shai", 17, 17], ["guardian", "Guardian", 18, 5], ["hashashin", "Hashashin", 19, 1],
  ["nova", "Nova", 20, 9], ["sage", "Sage", 21, 2], ["corsair", "Corsair", 22, 10], ["drakania", "Drakania", 23, 7],
  ["woosa", "Woosa", 24, 30], ["maegu", "Maegu", 25, 15], ["scholar", "Scholar", 26, 6], ["dosa", "Dosa", 27, 33],
  ["deadeye", "Deadeye", 28, 34], ["wukong", "Wukong", 29, 3], ["seraph", "Seraph", 30, 32], ["agent", "Agent", 31, 35],
].map(([slug, name, gid, paId]) => ({ slug: slug as string, name: name as string, gid: gid as number, paId: paId as number }));
export const classByGid = (gid: number) => CLASSES.find((c) => c.gid === gid);

export type Spec = "awak" | "succ" | "asc" | "";
export const SPEC_NAMES: Record<Spec, string> = { awak: "Awakening", succ: "Succession", asc: "Ascension", "": "" };

// ------------------------------------------------------------------ slots (Garmoth keys and item types)
export type SlotKey =
  | "helmet" | "armor" | "gloves" | "shoes" | "main_weapon" | "sub_weapon" | "awakening_weapon"
  | "necklace" | "earring1" | "earring2" | "ring1" | "ring2" | "belt" | "artifact1" | "artifact2" | "alchemy_stone" | "book" | "outfit_armor";
export const SLOTS: { key: SlotKey; label: string; type: number }[] = [
  { key: "helmet", label: "Helmet", type: 1 }, { key: "armor", label: "Armor", type: 2 }, { key: "gloves", label: "Gloves", type: 3 },
  { key: "shoes", label: "Shoes", type: 4 }, { key: "main_weapon", label: "Main Weapon", type: 5 }, { key: "awakening_weapon", label: "Awakening Weapon", type: 6 },
  { key: "sub_weapon", label: "Sub-weapon", type: 7 }, { key: "ring1", label: "Ring", type: 8 }, { key: "ring2", label: "Ring", type: 8 },
  { key: "necklace", label: "Necklace", type: 9 }, { key: "belt", label: "Belt", type: 10 }, { key: "earring1", label: "Earring", type: 11 },
  { key: "earring2", label: "Earring", type: 11 }, { key: "alchemy_stone", label: "Alchemy Stone", type: 12 }, { key: "book", label: "Book", type: 13 },
  { key: "artifact1", label: "Artifact", type: 17 }, { key: "artifact2", label: "Artifact", type: 17 },
  { key: "outfit_armor", label: "Outfit", type: 16 },
];
export const SLOT_BY_KEY = Object.fromEntries(SLOTS.map((s) => [s.key, s])) as Record<SlotKey, (typeof SLOTS)[number]>;
export const NO_CAPHRAS = new Set<SlotKey>(["necklace", "earring1", "earring2", "ring1", "ring2", "belt", "artifact1", "artifact2", "alchemy_stone", "book", "outfit_armor"]);
/** Placeholder art name on assets.garmoth.com/icons/placeholder/<name>.png */
export const placeholderName = (k: SlotKey) => k.replace(/[12]$/, "");

export interface GearPiece { id: number; enh: number; cap: number; sockets: number[] } // sockets: reforge stones / lightstones (0 = empty)
export type Gear = Partial<Record<SlotKey, GearPiece>>;
export type Score = Record<string, number>;

export interface Preset {
  id: string;
  name: string;
  score: Score; // Garmoth score or manual entry
  gear: Gear;
  baseGear: Gear; // gear the score belongs to (edits are measured against it)
  crystalBuildId?: number | null; // Garmoth crystal preset of this build
  crystals?: Record<string, number> | null; // crystals the score was taken with: slot (1..17, 30..35 Kharazad) → crystal id
  crystalPreset?: string | null; // CrystalBuild.id chosen in the app (null = no crystals; absent = Garmoth's crystalBuildId)
}
/** A named crystal preset (Garmoth "crystal build"). `synced` = JSON of {name, crystals} as last loaded from / saved to Garmoth. */
export interface CrystalBuild { id: string; garmothId: number | null; owner: string | null; name: string; crystals: Record<string, number>; synced: string | null; readOnly?: boolean }
/** A named set of consumables (Garmoth "consumable build"). */
export interface BuffPreset { id: string; garmothId: number | null; owner: string | null; name: string; consumables: number[]; synced: string | null; readOnly?: boolean }
export interface Character {
  key: string; // "garmoth:<slug>" or "manual:<id>"
  source: "garmoth" | "manual";
  slug?: string;
  userUrl?: string; // Garmoth owner id (crystal presets live under it)
  name: string;
  classId: number; // Garmoth class id
  spec: Spec;
  level: number;
  presets: Preset[];
  syncedAt: number | null;
}

// ------------------------------------------------------------------ labels
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const TIER_NAMES = ["", "PRI", "DUO", "TRI", "TET", "PEN", "HEX", "SEP", "OCT", "NOV", "DEC"];
/**
 * Garmoth's enhancement badge: items with ≤10 levels (accessories, boss armour families, Kharazad…) show I–X; items with
 * 20 levels show +1…+15 then I–V (PRI…PEN). `levels` = number of enhancement rows of the item (incl. +0).
 */
export function enhLabel(enh: number, levels: number): string {
  if (!enh) return "";
  if (levels <= 11) return ROMAN[enh] ?? String(enh);
  return enh <= 15 ? `+${enh}` : ROMAN[enh - 15] ?? String(enh);
}
/** Long form for menus: "PEN (V)", "+15", "TET (IV)". */
export function enhLong(enh: number, levels: number): string {
  if (!enh) return "+0";
  if (levels <= 11) return `${TIER_NAMES[enh] ?? enh} (${ROMAN[enh]})`;
  return enh <= 15 ? `+${enh}` : `${TIER_NAMES[enh - 15]} (${ROMAN[enh - 15]})`;
}

/** Slug from a Garmoth share link or a bare slug. */
export function slugFrom(text: string): string | null {
  const t = text.trim();
  const m = t.match(/garmoth\.com\/character\/([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{6,16}$/.test(t) ? t : null;
}

// ------------------------------------------------------------------ Garmoth payload → character
interface GarmothGear { main_key?: number | string; enhlvl?: number | string; caplvl?: number | string; crystals?: (number | string)[] }
export interface GarmothBuilder {
  character?: { class?: number | string; spec?: string; level?: number | string; name?: string; user_url?: string } | null;
  builds?: { build_id?: number; name?: string; score?: Score; gear?: Record<string, GarmothGear | null>; crystal_build_id?: number | null }[] | null;
}
export function gearFromGarmoth(g: Record<string, GarmothGear | null> | undefined): Gear {
  const out: Gear = {};
  for (const s of SLOTS) {
    const p = g?.[s.key];
    const id = Number(p?.main_key ?? 0);
    if (!p || !id) continue;
    out[s.key] = { id, enh: Number(p.enhlvl ?? 0) || 0, cap: Number(p.caplvl ?? 0) || 0, sockets: (p.crystals ?? []).map(Number).map((x) => x || 0) };
  }
  return out;
}
export function characterFromGarmoth(slug: string, gb: GarmothBuilder, now = Date.now()): Character {
  const ch = gb.character;
  if (!ch) throw new Error("Character not found or not public on Garmoth.");
  const presets: Preset[] = [];
  for (const b of gb.builds ?? []) {
    const sc = b.score ?? {};
    if (!(sc.ap || sc.dp)) continue; // empty builds
    const gear = gearFromGarmoth(b.gear ?? undefined);
    presets.push({
      id: String(b.build_id ?? presets.length), name: (b.name ?? "").trim() || `Build #${presets.length + 1}`, score: { ...sc }, gear, baseGear: structuredClone(gear),
      // starting crystals: none without a Garmoth crystal preset; otherwise filled in when that preset is downloaded
      crystalBuildId: b.crystal_build_id ? Number(b.crystal_build_id) : null, crystals: b.crystal_build_id ? null : {},
    });
  }
  if (!presets.length) throw new Error("This Garmoth character has no filled builds.");
  const spec = (["awak", "succ", "asc"].includes(String(ch.spec)) ? ch.spec : "") as Spec;
  return { key: `garmoth:${slug}`, source: "garmoth", slug, userUrl: ch.user_url ?? undefined, name: ch.name ?? "", classId: Number(ch.class ?? -1), spec, level: Number(ch.level ?? 0) || 0, presets, syncedAt: now };
}

/** Re-sync keeps the user's local edits to presets that still exist (matched by Garmoth build id). */
export function mergeSync(old: Character | undefined, fresh: Character): Character {
  if (!old) return fresh;
  return {
    ...fresh,
    presets: fresh.presets.map((p) => {
      const o = old.presets.find((x) => x.id === p.id);
      const q = o && o.crystalPreset !== undefined ? { ...p, crystalPreset: o.crystalPreset } : p; // crystal preset picked in the app
      return o && JSON.stringify(o.gear) !== JSON.stringify(o.baseGear) && JSON.stringify(o.baseGear) === JSON.stringify(p.baseGear) ? { ...q, gear: o.gear } : q;
    }),
  };
}

// ------------------------------------------------------------------ stats
export interface CraftRecipe { ids: number[]; qty: number; enhlvl: number; to_lvl?: number }
export interface ItemDef { id: number; name: string; rarity: number; type: number; img: string | null; enh: Record<string, number>[]; sockets: number; group: string | null; classes: number[] | null;
  enhGroup?: number | null; cron?: Record<string, number> | null; sorting?: number;
  /** Garmoth valuation: recipes (Sovereign, Kharazad…), upgrade chain parent + its materials, caphras family */
  craft?: CraftRecipe[] | null; parentId?: number | null; transform?: number[] | null; caphrasCategory?: string | null }
export interface SocketDef { id: number; name: string; rarity: number; type: number; img: string | null; stats: Record<string, number>; lightstone: boolean;
  group?: string | null; price?: number | null; hidden?: boolean; sorting?: number }
export interface Db { items: Map<number, ItemDef>; sockets: Map<number, SocketDef>; prices?: Record<string, number> }
export type Stats = Record<string, number>;

const add = (into: Stats, s: Record<string, number> | undefined, mul = 1) => {
  for (const [k, v] of Object.entries(s ?? {})) if (typeof v === "number" && Number.isFinite(v)) into[k] = (into[k] ?? 0) + v * mul;
};
export function itemStats(def: ItemDef | undefined, enh: number): Record<string, number> {
  if (!def || !def.enh.length) return {};
  return def.enh[Math.max(0, Math.min(enh, def.enh.length - 1))] ?? {};
}
/** Stats of one slot: item row at its enhancement level + socketed reforge stones / lightstones. AP→AP/AAP split per slot. */
export function pieceStats(slot: SlotKey, p: GearPiece | undefined, db: Db): Stats {
  const s: Stats = {};
  if (!p) return s;
  const row = itemStats(db.items.get(p.id), p.enh);
  add(s, row);
  for (const id of p.sockets) if (id) add(s, db.sockets.get(id)?.stats);
  const ap = s.ap ?? 0;
  delete s.ap;
  if (slot !== "awakening_weapon") s.ap = ap; // main weapon AP does not count for AAP and vice versa
  if (slot !== "main_weapon") s.aap = ap;
  return s;
}
export function gearStats(gear: Gear, db: Db): Stats {
  const s: Stats = {};
  for (const sl of SLOTS) add(s, pieceStats(sl.key, gear[sl.key], db));
  return s;
}
export function diffStats(a: Stats, b: Stats): Stats {
  const out: Stats = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = (a[k] ?? 0) - (b[k] ?? 0);
    if (Math.abs(d) > 1e-9) out[k] = d;
  }
  return out;
}
export const sumStats = (...xs: Stats[]) => { const s: Stats = {}; for (const x of xs) add(s, x); return s; };

/** Score keys that absorb a stat change (Garmoth score → which stat moves it). */
const SCORE_FROM: Record<string, string[]> = {
  ap: ["ap"], aap: ["aap"], dp: ["dp"], acc: ["acc"],
  meev: ["ev", "hev"], raev: ["ev", "hev"], maev: ["ev", "hev"],
  mldr: ["dr", "hdr"], radr: ["dr", "hdr"], madr: ["dr", "hdr"],
  totalap: ["ap", "hap"], totalaap: ["aap", "hap"],
  monsterap: ["ap", "hap", "eaam"], normalap: ["ap", "hap", "eaam"], humanap: ["ap", "hap", "edth"], adventureap: ["ap", "hap", "edtad"],
};
/** Apply a stat delta (gear edits, buffs) to a Garmoth score. Keys the score doesn't have stay absent. */
export function applyToScore(score: Score, delta: Stats): Score {
  const out: Score = { ...score };
  for (const [k, from] of Object.entries(SCORE_FROM)) {
    if (out[k] === undefined) continue;
    out[k] += from.reduce((a, f) => a + (delta[f] ?? 0), 0);
  }
  if (out.score !== undefined) out.score = Math.round((out.ap + out.aap) / 2 + out.dp);
  return out;
}

export interface EffectiveStats {
  score: Score; // imported score + edit delta + buffs
  editDelta: Stats; // what slot edits changed vs the imported gear
  buffStats: Stats; // stats added by active buffs
  gearTotals: Stats; // all stats from gear + sockets (+ buffs) per Garmoth's item table
}
/** Stats of the build's crystal preset (Garmoth crystal table); already part of Garmoth's score. */
export function crystalStats(crystals: Record<string, number> | null | undefined, db: Db): Stats {
  const s: Stats = {};
  for (const id of Object.values(crystals ?? {})) if (id) add(s, db.sockets.get(id)?.stats);
  return s;
}
/** `crystals` = the crystals in use (activeCrystals); the score moves by their difference from the ones it was taken with. */
export function effectiveStats(preset: Preset, db: Db, buffs: Stats, crystals: Record<string, number> | null = preset.crystals ?? null): EffectiveStats {
  const now = gearStats(preset.gear, db);
  const base = gearStats(preset.baseGear, db);
  // unknown starting crystals (older data, failed download): assume the score already has the ones in use
  const editDelta = sumStats(diffStats(now, base), diffStats(crystalStats(crystals, db), crystalStats(preset.crystals ?? crystals, db)));
  const score = applyToScore(applyToScore(preset.score, editDelta), buffs);
  return { score, editDelta, buffStats: buffs, gearTotals: sumStats(now, crystalStats(crystals, db), buffs) };
}

// ------------------------------------------------------------------ crystal presets (rules from Garmoth's crystal editor)
export const CRYSTAL_RULES = crystalRules as { slots: number[]; slotGroups: Record<string, string>; reservedGroups: string[]; excludedGroups: string[]; limits: Record<string, number> };
/** Crystals that fit a slot: slot 15 Ancient Spirit only, 30..35 Kharazad only; never lightstones, hidden or excluded groups. */
export function crystalOptions(slot: number, sockets: Map<number, SocketDef>): SocketDef[] {
  if (!CRYSTAL_RULES.slots.includes(slot)) return [];
  const only = CRYSTAL_RULES.slotGroups[String(slot)];
  return [...sockets.values()].filter((c) => {
    const g = c.group ?? "";
    if (!c.id || c.lightstone || c.hidden || CRYSTAL_RULES.excludedGroups.includes(g) || CRYSTAL_RULES.limits[g] === 0) return false;
    return only ? g === only : !CRYSTAL_RULES.reservedGroups.includes(g);
  });
}
const groupCounts = (crystals: Record<string, number>, sockets: Map<number, SocketDef>) => {
  const n = new Map<string, number>();
  for (const id of Object.values(crystals)) { const g = sockets.get(id)?.group; if (id && g) n.set(g, (n.get(g) ?? 0) + 1); }
  return n;
};
/** Whether crystal `id` may go into `slot` (replacing what is there) without passing its group's limit. */
export function canPlace(crystals: Record<string, number>, slot: number, id: number, sockets: Map<number, SocketDef>): boolean {
  const g = sockets.get(id)?.group;
  if (!g) return false;
  const rest = { ...crystals };
  delete rest[slot];
  return (groupCounts(rest, sockets).get(g) ?? 0) + 1 <= (CRYSTAL_RULES.limits[g] ?? 999);
}
/** Groups holding more crystals than Garmoth allows (an imported or older preset can). */
export function overLimit(crystals: Record<string, number>, sockets: Map<number, SocketDef>): { group: string; count: number; max: number }[] {
  return [...groupCounts(crystals, sockets)].map(([group, count]) => ({ group, count, max: CRYSTAL_RULES.limits[group] ?? 999 })).filter((x) => x.count > x.max);
}
/** Crystals a build uses: its chosen crystal preset, else Garmoth's linked one (by id), else the crystals it was imported with. */
export function activeCrystals(p: Preset, builds: CrystalBuild[]): Record<string, number> {
  if (p.crystalPreset !== undefined) return p.crystalPreset === null ? {} : builds.find((b) => b.id === p.crystalPreset)?.crystals ?? {};
  const g = p.crystalBuildId ? builds.find((b) => b.garmothId === p.crystalBuildId) : undefined;
  return g?.crystals ?? p.crystals ?? {};
}
type Synced = { id: string; garmothId: number | null; owner: string | null; synced: string | null };
/** Unsaved: never saved to Garmoth, or changed since it was loaded / saved. `body` = the JSON Garmoth stores (name + contents). */
export const isDirty = <T extends Synced>(b: T, body: (b: T) => string) => b.synced !== body(b);
/**
 * Merge a fresh Garmoth list (one owner) into the local list: clean presets take Garmoth's copy, unsaved edits are kept,
 * presets only in the app stay, new Garmoth ones are appended, and clean ones deleted on Garmoth are dropped (only when the
 * list is `complete`, i.e. loaded as the signed-in owner: the public list leaves out private presets).
 */
export function mergeSynced<T extends Synced>(local: T[], fresh: T[], owner: string, body: (b: T) => string, complete: boolean): T[] {
  const byG = new Map(fresh.map((f) => [f.garmothId, f]));
  const out: T[] = [];
  for (const l of local) {
    if (l.owner !== owner || l.garmothId === null) { out.push(l); continue; }
    const f = byG.get(l.garmothId);
    if (isDirty(l, body)) out.push(f ? { ...l, synced: f.synced } : complete ? { ...l, garmothId: null, synced: null } : l);
    else if (f) out.push({ ...f, id: l.id });
    else if (!complete) out.push(l); // a public-only list doesn't show private presets: missing ≠ deleted
  }
  const have = new Set(local.map((l) => l.garmothId));
  for (const f of fresh) if (!have.has(f.garmothId)) out.push(f);
  return out;
}
export const crystalBody = (b: Pick<CrystalBuild, "name" | "crystals">) => JSON.stringify({ name: b.name, crystals: b.crystals });
export const buffBody = (b: Pick<BuffPreset, "name" | "consumables">) => JSON.stringify({ name: b.name, consumables: b.consumables });
export interface GarmothPresets { owner: string; crystals: CrystalBuild[]; consumables: BuffPreset[] }
/** api.garmoth.com/api/{crystals,consumables}/builds/<user> → app presets (own = editable, other = read-only). */
export function presetsFromGarmoth(owner: string, crystalResp: unknown, consumableResp: unknown): GarmothPresets {
  const list = (r: unknown, k: "own" | "other"): any[] => { const v = (r as Record<string, unknown> | null)?.[k]; return Array.isArray(v) ? v : []; };
  const crystals: CrystalBuild[] = [];
  for (const k of ["own", "other"] as const) for (const b of list(crystalResp, k)) {
    const id = Number(b?.id);
    if (!id) continue;
    const c: Record<string, number> = {};
    if (b.crystals && !Array.isArray(b.crystals)) for (const [slot, v] of Object.entries(b.crystals)) if (CRYSTAL_RULES.slots.includes(Number(slot)) && Number(v)) c[slot] = Number(v);
    const name = String(b.name ?? "").trim() || `Crystal preset ${id}`;
    crystals.push({ id: `g:${id}`, garmothId: id, owner: k === "own" ? owner : null, name, crystals: c, synced: crystalBody({ name, crystals: c }), ...(k === "other" ? { readOnly: true } : {}) });
  }
  const consumables: BuffPreset[] = [];
  for (const k of ["own", "other"] as const) for (const b of list(consumableResp, k)) {
    const id = Number(b?.id);
    if (!id) continue;
    const ids = (Array.isArray(b.consumables) ? b.consumables : []).map(Number).filter(Boolean);
    const name = String(b.name ?? "").trim() || `Consumable preset ${id}`;
    consumables.push({ id: `g:${id}`, garmothId: id, owner: k === "own" ? owner : null, name, consumables: ids, synced: buffBody({ name, consumables: ids }), ...(k === "other" ? { readOnly: true } : {}) });
  }
  return { owner, crystals, consumables };
}
export const crystalPresetOf = (p: Preset, builds: CrystalBuild[]): CrystalBuild | null =>
  p.crystalPreset !== undefined ? builds.find((b) => b.id === p.crystalPreset) ?? null : p.crystalBuildId ? builds.find((b) => b.garmothId === p.crystalBuildId) ?? null : null;

/** Garmoth server buffs: Sun = +1 AP/AAP, Moon = +1 DP (Garmoth's stat code). */
export const SERVER_BUFFS = { sun: { ap: 1, aap: 1 }, moon: { dp: 1 } } as const;

/** Crystal mini-map of Garmoth's ring: 5×5 grid (crystal slot per cell, null = hole) + Kharazad row (30..35). */
export const CRYSTAL_GRID: (number | null)[] = [
  1, null, 3, null, 2,
  null, 4, 5, 6, null,
  7, 8, 15, 10, 11,
  null, 12, 13, 14, null,
  16, null, 9, null, 17,
];
export const KHARAZAD_SLOTS = [30, 31, 32, 33, 34, 35];

// ------------------------------------------------------------------ brackets (garmoth.com/brackets)
export interface Bracket { low: number; high: number; bonus: number; diff: number }
export const BRACKETS = bracketData.brackets as { ap: Bracket[]; dp: Bracket[]; dr: Bracket[] };
export interface BracketPos { current: Bracket | null; next: Bracket | null; toNext: number | null; progress: number }
export function bracketOf(table: Bracket[], v: number): BracketPos {
  const i = table.findIndex((b) => v >= b.low && v <= b.high);
  if (i < 0) {
    const first = table[0];
    if (first && v < first.low) return { current: null, next: first, toNext: first.low - v, progress: 0 };
    return { current: table[table.length - 1] ?? null, next: null, toNext: null, progress: 1 };
  }
  const cur = table[i], next = table[i + 1] ?? null;
  return { current: cur, next, toNext: next ? next.low - v : null, progress: next ? (v - cur.low + 1) / (cur.high - cur.low + 1) : 1 };
}

// ------------------------------------------------------------------ buffs
export interface BuffDef { id: number; name: string; type: string; img: string | null; stats: Record<string, number>; rarity: number }
export const DEFAULT_BUFFS = [9692, 793, 43706, 100001502, 100001505, 3554]; // Simple Cron Meal, Giant's Draught, Villa, Church ×2, furniture
export const VELLS_HEART = 45332; // alchemy-stone-slot item; the pill is off when a Vell's Heart is already equipped
export function buffTotals(ids: number[], defs: Map<number, BuffDef>, vell: ItemDef | undefined, vellOn: boolean): Stats {
  const s: Stats = {};
  for (const id of ids) add(s, defs.get(id)?.stats);
  if (vellOn && vell) add(s, itemStats(vell, 0));
  return s;
}

// ------------------------------------------------------------------ worth
export interface PriceBand { minEnhance: number; maxEnhance: number; basePrice: number }
/** Market price of a piece at its exact enhancement band (no fallback to another level). */
export function piecePrice(bands: PriceBand[] | undefined, enh: number): number | null {
  const b = bands?.find((x) => x.minEnhance <= enh && enh <= x.maxEnhance);
  return b && b.basePrice > 0 ? b.basePrice : null;
}
export function gearWorth(gear: Gear, quotes: Map<number, PriceBand[]> | Record<number, PriceBand[]>): { total: number; priced: number; unpriced: number } {
  let total = 0, priced = 0, unpriced = 0;
  const get = (id: number) => (quotes instanceof Map ? quotes.get(id) : quotes[id]);
  for (const s of SLOTS) {
    const p = gear[s.key];
    if (!p) continue;
    const price = piecePrice(get(p.id), p.enh);
    if (price === null) unpriced++;
    else { total += price; priced++; }
  }
  return { total, priced, unpriced };
}

export const gearIds = (gear: Gear) => [...new Set(SLOTS.map((s) => gear[s.key]?.id).filter((x): x is number => !!x))];