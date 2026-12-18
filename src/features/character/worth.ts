import data from "@/data/enhancing.json";
import { CAPHRAS, chance, GROUPS, STACK_TABLES, type CaphrasFamily } from "@/features/enhancing/math";
import { SLOTS, type CraftRecipe, type Gear, type GearPiece, type ItemDef, type SlotKey } from "./logic";

/**
 * Gear worth, ported from Garmoth's Gear Planner "Silver" valuation (gear-builder store: `bn` → `J` → `vn`/`gn`/`At`).
 * Endgame gear can't be bought, so a piece is worth the cheapest of:
 *   market   its Central Market price at that level (Garmoth's own price table, `/api/equipment/items` → prices)
 *   enhance  the value one level lower + the expected cost of that tap at the cheapest failstack: failstack build cost
 *            (cheapest mix of Black Stones, Despair/Primordial stacks, Origin/Faint/Refined/Resplendent) + materials and crons
 *            per attempt + memory fragments to repair + the lower-level item lost on a failed tap (cron or no-cron, whichever
 *            is cheaper)
 *   craft    the recipe's ingredients (e.g. Sovereign = 2× PEN Blackstar, Kharazad = Deboreka at TET/PEN)
 *   upgrade  the base item + its transform materials (parent_id / transform chains)
 * plus caphras stones (amount × Caphras Stone price), lightstones in artifacts, reforge stones in weapons and the magic
 * crystal preset (Garmoth crystal prices). No tax, no buffs: same totals as Garmoth's planner.
 * Verified against Garmoth's own minified functions in logic tests (worth.test.ts) and by hand on live data.
 */

// ------------------------------------------------------------------ Garmoth inputs
export interface ValuationDb {
  items: Map<number, ItemDef>;
  /** Garmoth price table: `${itemId}_${level}` → silver (0/absent = not on the market) */
  prices: Record<string, number>;
  /** magic crystal / reforge stone prices (Garmoth crystal table) */
  crystalPrice: (id: number) => number;
}

type MaterialKey = keyof typeof DEFAULTS;
const DEFAULTS = data.defaultPrices as Record<string, number> & { cronStone: number; memoryFragment: number; blackstone: number; caphras: number };
const IDS = data.materialIds as Record<string, number | null>;
const BLACKSTONE_STACKS = data.blackstoneStacks as [number, number, number][];
const DESPAIR_STACKS = data.despairStacks as { fs: number; count: number }[];
const PRIMORDIAL_STACKS = data.primordialStacks as { fs: number; count: number }[];
const DUSK_MATERIALS = data.duskMaterials as Record<string, Record<string, number>>;
const DUSK_MATERIAL_ID = 821425; // "dusk" accessory material: priced from its recipe per accessory type
const CAPHRAS_STONE = IDS.caphras ?? 721003;
const MAX_DEPTH = 3; // Garmoth's recursion limit for craft / transform chains
const FS_MIN = 0, FS_MAX = 350;
const BLACKSTONE_FS_LIMIT = 50; // Black Stones only build failstacks below 50
const STACK_MIN_FS: Record<"despair" | "primordial", number> = { despair: 50, primordial: 100 };

export type MaterialPrices = Record<string, number>;
/** Garmoth `ln`: live prices for the enhancing materials, falling back to Garmoth's defaults (crons, Valks, Blackstar fixed). */
export function materialPrices(db: Pick<ValuationDb, "prices">, overrides?: Partial<MaterialPrices>): MaterialPrices {
  const p = (key: string) => (IDS[key] ? db.prices[`${IDS[key]}_0`] ?? 0 : 0);
  const out: MaterialPrices = {
    cronStone: DEFAULTS.cronStone, valksCry: DEFAULTS.valksCry,
    blackstone: p("blackstone") || DEFAULTS.blackstone, despair: p("despair") || DEFAULTS.despair, primordial: p("primordial") || DEFAULTS.primordial,
    origin: p("origin") || DEFAULTS.origin, faint: p("faint") || DEFAULTS.faint, refined: p("refined") || DEFAULTS.refined,
    resplendent: p("resplendent") || DEFAULTS.resplendent, dim: 0,
    memoryFragment: (db.prices[`${IDS.memoryFragment ?? 44195}_0`] ?? 0) || DEFAULTS.memoryFragment, blackstar: DEFAULTS.blackstar,
    duskNecklace: p("duskNecklace") || DEFAULTS.duskNecklace, duskEarring: p("duskEarring") || DEFAULTS.duskEarring,
    duskRing: p("duskRing") || DEFAULTS.duskRing, duskBelt: p("duskBelt") || DEFAULTS.duskBelt,
    caphras: p("caphras") || DEFAULTS.caphras, magicalShard: p("magicalShard") || DEFAULTS.magicalShard, essenceOfDawn: p("essenceOfDawn") || DEFAULTS.essenceOfDawn,
  };
  return overrides ? { ...out, ...(overrides as MaterialPrices) } : out;
}
export type { MaterialKey };

// ------------------------------------------------------------------ failstack build cost (Garmoth 1-IebIom `k`)
const stackGain = (fs: number, table: [number, number, number][]) => {
  for (const [lo, hi, g] of table) if (fs >= lo && fs <= hi) return g;
  return 0;
};
/** Cheapest silver to reach each failstack 0…350 from zero (monotone: a higher stack never costs less than a lower one). */
export function failstackCosts(m: MaterialPrices, max = FS_MAX): Float64Array {
  const cost = new Float64Array(max + 1).fill(Infinity);
  cost[0] = 0;
  const base = { despair: Infinity, primordial: Infinity };
  const stackItems: { table: [number, number, number][]; price: number }[] = [
    { table: STACK_TABLES.hunger.stacks, price: m.origin },
    { table: STACK_TABLES.faint.stacks, price: m.faint },
    { table: STACK_TABLES.refined.stacks, price: m.refined },
    { table: STACK_TABLES.resplendent.stacks, price: m.resplendent },
  ];
  for (let s = 0; s <= max; s++) {
    for (const [kind, price, list] of [["despair", m.despair, DESPAIR_STACKS], ["primordial", m.primordial, PRIMORDIAL_STACKS]] as const) {
      if (price > 0) for (const e of list) if (e.fs === s && base[kind] + e.count * price < cost[s]) cost[s] = base[kind] + e.count * price;
    }
    for (const kind of ["despair", "primordial"] as const) if (s >= STACK_MIN_FS[kind] && cost[s] < base[kind]) base[kind] = cost[s];
    if (!Number.isFinite(cost[s])) continue;
    if (s < BLACKSTONE_FS_LIMIT && m.blackstone > 0) {
      const n = stackGain(s, BLACKSTONE_STACKS);
      if (n > 0 && cost[s] + n * m.blackstone < cost[s + 1]) cost[s + 1] = cost[s] + n * m.blackstone;
    }
    for (const it of stackItems) {
      const g = stackGain(s, it.table);
      if (g > 0 && it.price > 0) {
        const to = Math.min(s + g, max);
        if (cost[s] + it.price < cost[to]) cost[to] = cost[s] + it.price;
      }
    }
  }
  for (let s = max - 1; s >= 0; s--) if (cost[s + 1] < cost[s]) cost[s] = cost[s + 1];
  return cost;
}

// ------------------------------------------------------------------ attempts (Garmoth 6odNEnOc)
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const pityOf = (group: number, level: number): number | null => GROUPS[group]?.data[level]?.pity ?? null;
/** Expected taps when every failure adds +1 failstack (cron protects the item), with an optional pity cap. */
function expectedTapsRising(group: number, level: number, fs: number, pity: number | null): number {
  let n = 0, survive = 1, last = 0;
  const cap = pity === null ? 1000 : pity;
  for (let a = 0; a < cap; a++) {
    n += survive;
    const p = clamp01(chance(group, level, fs + a));
    last = p;
    survive *= 1 - p;
    if (survive < 1e-9 || p >= 1 - 1e-9) break;
  }
  if (pity === null && survive >= 1e-9 && last > 0) n += survive / last;
  return n;
}
/** Expected taps at a fixed chance (the item is lost on failure, so you restart at the same stack), pity-capped. */
function expectedTapsFixed(p: number, pity: number | null): number {
  const q = clamp01(p);
  if (q >= 1) return 1;
  if (pity === null) return q <= 0 ? Infinity : 1 / q;
  if (pity <= 1) return 1;
  return q <= 0 ? pity : (1 - (1 - q) ** pity) / q;
}

// ------------------------------------------------------------------ one tap (Garmoth `kt` / `At` / `gn`)
interface TapInput {
  group: number; level: number; useCron: boolean; cronAmount: number; previousLevelCost: number; materialCost: number;
  durability: number; requiresRepair: boolean; riskFreeFailure: boolean;
}
function tapCost(t: TapInput, fs: number, m: MaterialPrices, fsCost: Float64Array): number {
  const perAttempt = t.cronAmount * m.cronStone + t.materialCost;
  const build = fsCost[Math.min(Math.max(fs, 0), FS_MAX)];
  const pity = pityOf(t.group, t.level);
  const p = chance(t.group, t.level, fs);
  let attempts: number, cost: number;
  if (t.useCron) {
    attempts = expectedTapsRising(t.group, t.level, fs, pity);
    const repair = t.requiresRepair ? repairCost(Math.max(0, attempts - 1), t.durability, m.memoryFragment) : 0;
    cost = attempts * (t.cronAmount * m.cronStone + t.materialCost) + repair;
  } else {
    attempts = expectedTapsFixed(p, pity);
    const repair = t.requiresRepair ? repairCost(Math.max(0, attempts - 1), t.durability, m.memoryFragment) : 0;
    const lost = t.riskFreeFailure ? 0 : t.previousLevelCost;
    // each failure loses the lower-level item (`lost`) and the attempt's materials
    const q = clamp01(p);
    const spent = q >= 1 ? lost + perAttempt : q <= 0 && pity === null ? Infinity : (lost + perAttempt) * expectedTapsFixed(q, pity);
    cost = spent - lost + repair;
  }
  return build + cost;
}
const repairCost = (fails: number, durability: number, memFrag: number) => (fails <= 0 || durability <= 0 || memFrag <= 0 ? 0 : fails * durability * memFrag);

// Failstacks Garmoth tries first (every 10, the Despair / Primordial stack points), then ±9 around the two best.
const FS_CANDIDATES = (() => {
  const s = new Set<number>([FS_MIN, FS_MAX]);
  for (let f = FS_MIN; f <= FS_MAX; f += 10) s.add(f);
  for (const e of [...DESPAIR_STACKS, ...PRIMORDIAL_STACKS]) if (e.fs >= FS_MIN && e.fs <= FS_MAX) s.add(e.fs);
  return [...s].sort((a, b) => a - b);
})();
function bestTap(t: TapInput, m: MaterialPrices, fsCost: Float64Array): number {
  const tried = new Set(FS_CANDIDATES);
  const ranked = FS_CANDIDATES.map((fs) => ({ fs, cost: tapCost(t, fs, m, fsCost) })).sort((a, b) => a.cost - b.cost);
  let best = ranked[0].cost;
  for (const r of ranked.slice(0, 2)) {
    for (let fs = Math.max(FS_MIN, r.fs - 9); fs <= Math.min(FS_MAX, r.fs + 9); fs++) {
      if (tried.has(fs)) continue;
      tried.add(fs);
      const c = tapCost(t, fs, m, fsCost);
      if (c < best) best = c;
    }
  }
  return best;
}

// ------------------------------------------------------------------ item values
export type ValueSource = "market" | "enhance" | "craft" | "transform" | "none";
export interface ItemValue { value: number; source: ValueSource; marketPrice: number; parentValue: number; materialsPrice: number }
interface LevelValue { value: number; entry: "none" | "market" | "craft" | "climb" }

/** Enhancement levels Garmoth values for an item (its level-label list): sovereign 10, accessory 5, short 10, long 25. */
function valuedLevels(def: ItemDef): number[] {
  const g = def.enhGroup === null || def.enhGroup === undefined ? null : GROUPS[def.enhGroup];
  if (!g) return [];
  const n = g.levelGroup === "sovereign" ? 10 : g.levelGroup === "accessory" ? 5 : g.data.length <= 10 ? 10 : 25;
  return Array.from({ length: n }, (_, i) => i);
}

export function makeValuer(db: ValuationDb, m: MaterialPrices = materialPrices(db)) {
  const fsCost = failstackCosts(m);
  const ladders = new Map<number, Map<number, LevelValue>>();
  const price = (id: number, lvl: number) => db.prices[`${id}_${lvl}`] ?? 0;

  /** Garmoth `_n`: cheapest recipe for `level` (each ingredient: cheapest listed id, else valued recursively). */
  function craftCost(def: ItemDef, level: number, firstLevel: number, depth: number): number {
    if (depth >= MAX_DEPTH || !Array.isArray(def.craft)) return 0;
    let total = 0;
    for (const r of def.craft.filter((c: CraftRecipe) => (c.to_lvl ?? firstLevel) === level)) {
      let cheapest = 0;
      for (const id of r.ids) {
        const p = price(id, r.enhlvl);
        if (p > 0 && (cheapest === 0 || p < cheapest)) cheapest = p;
      }
      if (cheapest === 0 && r.ids.length > 0) cheapest = value(r.ids[0], r.enhlvl, depth + 1).value;
      if (cheapest === 0) {
        if (level !== firstLevel) return 0;
        continue;
      }
      total += r.qty * cheapest;
    }
    return total;
  }

  /** Garmoth `gn`: expected cost of the tap from `level` to `level + 1`. */
  function climb(def: ItemDef, group: number, level: number, basePrice: number, previous: number, firstLevel: number): number {
    const step = GROUPS[group]?.data[level];
    const mat = step?.material;
    const matPrice = mat?.id === DUSK_MATERIAL_ID ? duskPrice(m, def.type) : mat?.id ? price(mat.id, 0) : 0;
    const materialCost = !mat || mat.id === null ? (GROUPS[group]?.material_is_self ? (mat?.amount ?? 0) * basePrice : 0) : mat.amount * matPrice;
    const cronAmount = def.cron?.[String(level)] ?? 0;
    const requiresRepair = (mat?.id ?? null) !== null || GROUPS[group]?.material_is_self === true;
    const riskFree = level === firstLevel && requiresRepair;
    const t: TapInput = { group, level, useCron: true, cronAmount, previousLevelCost: previous, materialCost, durability: mat?.durability ?? 0, requiresRepair, riskFreeFailure: riskFree };
    const withCron = cronAmount > 0 ? bestTap(t, m, fsCost) : null;
    const lost = riskFree ? 0 : previous;
    const breakEven = (lost + materialCost) / 0.9 - lost;
    if (withCron !== null && breakEven > withCron) return withCron;
    const raw = bestTap({ ...t, useCron: false, cronAmount: 0 }, m, fsCost);
    return withCron !== null && withCron <= raw ? withCron : raw;
  }

  /** Garmoth `vn`: value of every level of an item, cheapest of market / craft / climbing from the level below. */
  function ladder(id: number, depth: number): Map<number, LevelValue> {
    const hit = ladders.get(id);
    if (hit) return hit;
    const out = new Map<number, LevelValue>();
    const def = db.items.get(id);
    const levels = def ? valuedLevels(def) : [];
    if (!def || !levels.length || def.enhGroup === null || def.enhGroup === undefined) { ladders.set(id, out); return out; }
    const all = [...levels, levels[levels.length - 1] + 1];
    const first = all[0];
    let base = 0, prev: LevelValue | null = null, prevLevel = 0;
    for (const lvl of all) {
      const market = price(id, lvl);
      const craft = craftCost(def, lvl, first, depth);
      let v: LevelValue = { value: 0, entry: "none" };
      if (market > 0) v = { value: market, entry: "market" };
      if (craft > 0 && (v.value === 0 || craft < v.value)) v = { value: craft, entry: "craft" };
      if (prev && prev.value > 0) {
        const c = prev.value + climb(def, def.enhGroup, prevLevel, base, prev.value, first);
        if (v.value === 0 || c < v.value) v = { value: c, entry: "climb" };
      }
      if (lvl === first) base = v.value;
      out.set(lvl, v);
      prev = v;
      prevLevel = lvl;
    }
    ladders.set(id, out);
    return out;
  }

  /** Garmoth `J`: value of item `id` at `level`. */
  function value(id: number, level: number, depth = 0): ItemValue {
    const r: ItemValue = { value: 0, source: "none", marketPrice: 0, parentValue: 0, materialsPrice: 0 };
    const def = db.items.get(id);
    if (!def) return r;
    r.marketPrice = price(id, level);
    const canTransform = depth < MAX_DEPTH && !!def.parentId && Array.isArray(def.transform) && def.transform.length > 0;
    if (canTransform) r.materialsPrice = def.transform!.reduce((a, t) => a + price(t, 0), 0);
    let enhance = Infinity;
    if (def.enhGroup !== null && def.enhGroup !== undefined) {
      const v = ladder(id, depth).get(level);
      if (v && v.value > 0) enhance = v.value;
    }
    let transform = Infinity;
    if (canTransform) {
      const parent = value(def.parentId!, level, depth + 1);
      r.parentValue = parent.value;
      if (r.parentValue > 0) transform = r.parentValue + r.materialsPrice;
    }
    const options: [number, ValueSource][] = [];
    if (r.marketPrice > 0) options.push([r.marketPrice, "market"]);
    if (Number.isFinite(enhance) && enhance > 0) options.push([enhance, "enhance"]);
    if (Number.isFinite(transform)) options.push([transform, "transform"]);
    options.sort((a, b) => a[0] - b[0]);
    if (options.length) [r.value, r.source] = options[0];
    // "enhance" also covers crafted levels (Garmoth labels the ladder entry; we expose it for the breakdown)
    if (r.source === "enhance" && ladder(id, depth).get(level)?.entry === "craft") r.source = "craft";
    return r;
  }

  return { value, materials: m };
}

/** Garmoth `de`: price of the dusk material for an accessory type (5 dusk + caphras + shards + essence). */
export function duskPrice(m: MaterialPrices, itemType: number): number {
  const recipe = DUSK_MATERIALS[String(itemType)];
  if (!recipe) return 0;
  return Object.entries(recipe).reduce((a, [k, n]) => a + n * (m[k] ?? 0), 0);
}

// ------------------------------------------------------------------ whole build (Garmoth `bn`)
export interface PieceWorth { slot: SlotKey; id: number; level: number; value: number; source: ValueSource; marketPrice: number; caphras: number; caphrasStones: number; sockets: number; total: number }
export interface GearWorth { pieces: PieceWorth[]; gear: number; caphras: number; caphrasStones: number; crystals: number; lightstones: number; reforge: number; total: number; unvalued: number }

/** Caphras stones spent to reach `cap` on a piece (Garmoth caphras schema; only TRI/TET/PEN of 20-level items). */
export function caphrasStones(def: ItemDef | undefined, piece: GearPiece): number {
  if (!def || piece.cap <= 0 || !def.caphrasCategory) return 0;
  const fam: CaphrasFamily | undefined = CAPHRAS[String(piece.enh)]?.[def.caphrasCategory];
  let n = 0;
  for (let i = 0; i < piece.cap; i++) n += fam?.caphras?.[i + 1] ?? 0;
  return n;
}

export function gearWorth(gear: Gear, db: ValuationDb, crystals?: Record<string, number> | null, overrides?: Partial<MaterialPrices>): GearWorth {
  const v = makeValuer(db, materialPrices(db, overrides));
  const out: GearWorth = { pieces: [], gear: 0, caphras: 0, caphrasStones: 0, crystals: 0, lightstones: 0, reforge: 0, total: 0, unvalued: 0 };
  for (const id of Object.values(crystals ?? {})) if (id) out.crystals += db.crystalPrice(id);
  const caphrasPrice = db.prices[`${CAPHRAS_STONE}_0`] ?? 0;
  for (const s of SLOTS) {
    const p = gear[s.key];
    if (!p) continue;
    let sockets = 0;
    if (s.key === "artifact1" || s.key === "artifact2") {
      for (const id of p.sockets) if (id > 0) { const x = db.prices[`${id}_0`] ?? 0; sockets += x; out.lightstones += x; }
    } else if (s.key === "main_weapon" || s.key === "awakening_weapon" || s.key === "sub_weapon") {
      for (const id of p.sockets) if (id > 0) { const x = db.crystalPrice(id); sockets += x; out.reforge += x; }
    }
    const def = db.items.get(p.id);
    if (!p.id || !def) { out.pieces.push({ slot: s.key, id: p.id, level: p.enh, value: 0, source: "none", marketPrice: 0, caphras: 0, caphrasStones: 0, sockets, total: sockets }); continue; }
    const r = v.value(p.id, p.enh);
    const value = r.source === "transform" ? r.parentValue + r.materialsPrice : r.value;
    const stones = caphrasStones(def, p);
    const caphras = stones * caphrasPrice;
    const piece: PieceWorth = { slot: s.key, id: p.id, level: p.enh, value, source: r.source, marketPrice: r.marketPrice, caphras, caphrasStones: stones, sockets, total: value + caphras + sockets };
    out.pieces.push(piece);
    out.gear += value;
    out.caphras += caphras;
    out.caphrasStones += stones;
    if (value <= 0) out.unvalued++;
  }
  out.total = out.gear + out.caphras + out.crystals + out.lightstones + out.reforge;
  return out;
}