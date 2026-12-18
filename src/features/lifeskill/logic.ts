/**
 * Life skills: crafting profit (cooking / alchemy / processing), recipe planning, gathering and the Royal Workshop.
 * Data: BDO Workshop snapshot (src/data/lifeskill.json, scripts/extract-lifeskill.mjs). Prices: the app's own
 * Marketplace Tracker quotes (arsha.io). The yield / time / gathering math is a port of BDO Workshop's
 * (craft-yields, mastery, craft-plan, gathering-yield and royal-workshop modules) so numbers line up with the site.
 * Pure: no React, no network.
 */

// ------------------------------------------------------------------ snapshot types
export type Skill = "cooking" | "alchemy" | "processing";
export const SKILLS: Skill[] = ["cooking", "alchemy", "processing"];
export type YieldLine = [role: "product" | "rare" | "side", id: number, chance: number, qtyMin: number, qtyMax: number];
export interface YieldTier { sk?: string; min: number | null; max: number | null; l: YieldLine[] }
export interface Ingredient { id: number; q: number; g?: string; alt?: [number, number][] }
export interface Recipe { s: Skill; d: string; sec: number | null; q: number; y: number; ing: Ingredient[]; yl: YieldTier[] }
export interface MasteryData {
  yieldChance: Partial<Record<Skill, Record<string, number>>>; rareChance: Partial<Record<Skill, Record<string, number>>>; rareMax: Partial<Record<Skill, Record<string, number>>>;
}
export interface Treasure { skill: Skill; id: number; npc: number; rate: number; recipes: number[] }
export interface GatherCategory { id: number; name: string; kind: string; sort: number }
export interface GatherType {
  id: number; name: string; category: number; hasAfuaru: boolean; agrisPerGather: number; afuaruRate: number; afuaruAvg: number; afuaruItems: Record<string, number> | null;
  chestRate: number; chestItems: Record<string, number> | null; feverRate: number; feverItems: Record<string, number> | null;
}
export interface GatherItemType { id: number; item: number | null; type: number; minigame: boolean; hedgehog: boolean; multi: number; agris: boolean; primary: boolean; vendorOnly: number | null }
export interface GatherDrop { id: number; itemType: number; type: number; rate: number; amount: number; min: number | null; max: number | null }
export interface Rotation { id: number; name: string; video: string | null; type: number; gph: number; sessions: number; hours: number; ratios: { gathering_type_id: number; ratio: number }[] | null; primary: Record<string, number> | null }
export interface RoyalRecipe { id: number; workshop: number; room: number; product: number; hours: number; sale: { kind: "trade" | "delivery"; base: number }; materials: { id: number; qty: number }[] }
export interface LifeData {
  source: string; takenAt: string;
  recipes: Record<string, Recipe>; items: Record<string, [name: string, grade: number, icon: string]>;
  vendor: Record<string, number>; fallback: Record<string, number>; weights: Record<string, number>; salesPerDay: Record<string, number>;
  blueProcs: Record<string, number>; sideExchanges: Record<string, { key: string; per: number; items: { bdo_id: number; qty: number }[]; label: string }[]>;
  utensils: Record<string, { bdo_id: number; durability: number; time_mod: number }[]>; mastery: MasteryData; massProcess: { mastery: number; batches: number }[]; massTimeFactor: number;
  treasures: Treasure[];
  gathering: { categories: GatherCategory[]; types: GatherType[]; itemTypes: GatherItemType[]; droprates: GatherDrop[]; rotations: Rotation[] };
  royal: { workshops: { key: number; name: string; rooms: { key: number; name: string }[] }[]; recipes: RoyalRecipe[]; trade: { distance_bonus_per_100: number; max_distance_bonus: number; bargain_base_pct: number; bargain_per_level_pct: number; bargain_max_pct: number } | null; nonMarket: number[] };
}

// ------------------------------------------------------------------ levels & mastery
/** Life-skill tiers; level index = tier offset + level (Beginner 1 = 1 … Guru 1 = 81). */
export const TIERS: [name: string, offset: number, max: number][] = [["Beginner", 0, 10], ["Apprentice", 10, 10], ["Skilled", 20, 10], ["Professional", 30, 10], ["Artisan", 40, 10], ["Master", 50, 30], ["Guru", 80, 50]];
export function levelLabel(idx: number): string {
  if (idx < 1) return "–";
  for (let i = TIERS.length - 1; i >= 0; i--) if (idx > TIERS[i][1]) return `${TIERS[i][0]} ${idx - TIERS[i][1]}`;
  return "–";
}
/** Mastery from levels alone (BDO Workshop's table). */
const LEVEL_MASTERY: Record<number, number> = { 1: 0, 2: 10, 3: 15, 4: 20, 5: 25, 6: 30, 7: 35, 8: 40, 9: 45, 10: 50, 11: 60, 12: 70, 13: 80, 14: 90, 15: 100, 16: 110, 17: 120, 18: 130, 19: 140, 20: 150, 21: 160, 22: 170, 23: 180, 24: 190, 25: 200, 26: 210, 27: 220, 28: 230, 29: 240, 30: 250, 31: 260, 32: 270, 33: 280, 34: 290, 35: 300, 36: 310, 37: 320, 38: 330, 39: 340, 40: 350, 41: 355, 42: 360, 43: 365, 44: 370, 45: 375, 46: 380, 47: 385, 48: 390, 49: 395, 50: 400, 51: 405, 52: 410, 60: 450, 80: 550, 81: 555, 82: 560, 100: 650, 130: 800 };
export function masteryFromLevel(idx: number): number {
  if (idx < 1) return 0;
  if (idx > 130) return 800;
  if (LEVEL_MASTERY[idx] !== undefined) return LEVEL_MASTERY[idx];
  if (idx >= 51 && idx <= 80) return 405 + (idx - 51) * 5;
  if (idx >= 81 && idx <= 130) return 555 + (idx - 81) * 5;
  return 0;
}
/** Value of a mastery table (keys every 50 mastery, values in %) as a 0..1 share. */
export function masteryShare(table: Record<string, number> | undefined, mastery: number): number {
  if (!table) return 0;
  const k = Math.min(3000, Math.max(0, Math.floor(mastery / 50) * 50));
  return (table[String(k)] ?? 0) / 100;
}
/** Expected amount of a min..max roll where `maxChance` of the time you get the max. */
export const rollAvg = (min: number, max: number, maxChance: number) => maxChance * max + (1 - maxChance) * (min + max) / 2;

// ------------------------------------------------------------------ yields per craft
export function pickTier(tiers: YieldTier[], level: number | null): YieldTier | undefined {
  if (!tiers.length) return undefined;
  if (level === null || level < 1) return tiers.reduce((a, t) => ((t.min ?? 0) > (a.min ?? 0) ? t : a));
  let below: YieldTier | undefined;
  for (const t of tiers) {
    const lo = t.min ?? 1;
    if (level >= lo && (t.max === null || level <= t.max)) return t;
    if (level >= lo && (!below || lo > (below.min ?? 1))) below = t;
  }
  return below ?? tiers.reduce((a, t) => ((t.min ?? 0) < (a.min ?? 0) ? t : a));
}
export interface Yields { productId: number; product: number; rareId: number | null; rareChance: number; rare: number; sides: Record<string, number> }
export function yieldsPerCraft(productId: number, r: Recipe, level: number | null, mastery: number, m: MasteryData): Yields {
  const tier = pickTier(r.yl, level);
  const out: Yields = { productId, product: r.q * r.y, rareId: null, rareChance: 0, rare: 0, sides: {} };
  if (!tier) return out;
  const craft = r.s !== "processing";
  const yc = craft ? masteryShare(m.yieldChance?.[r.s], mastery) : 0;
  const rc = craft ? masteryShare(m.rareChance?.[r.s], mastery) : 0;
  const rm = craft ? masteryShare(m.rareMax?.[r.s], mastery) : 0;
  let gotProduct = false;
  for (const [role, id, chance, lo, hi] of tier.l) {
    if (role === "product" && !gotProduct) { out.product = chance * rollAvg(lo, hi, yc); out.productId = id; gotProduct = true; }
    else if (role === "rare" && out.rareId === null) { out.rareId = id; out.rareChance = Math.min(1, chance + rc); out.rare = out.rareChance * rollAvg(lo, hi, rm); }
    else out.sides[id] = (out.sides[id] ?? 0) + chance * (lo + hi) / 2;
  }
  return out;
}

// ------------------------------------------------------------------ time per craft
export const MASS_DETAILS = new Set(["Chopping", "Heating", "Drying", "Filtering", "Shaking", "Grinding"]);
export function massBatches(table: { mastery: number; batches: number }[], mastery: number): number {
  return table.reduce((b, t) => (mastery >= t.mastery ? t.batches : b), table[0]?.batches ?? 1);
}
export interface Timing { cookingSeconds: number; alchemySeconds: number; processingSuccess: number; processingMastery: number; massProcess: boolean }
export function secondsPerCraft(r: Recipe, t: Timing, d: Pick<LifeData, "massProcess" | "massTimeFactor">): number {
  if (r.s === "cooking") return t.cookingSeconds;
  if (r.s === "alchemy") return t.alchemySeconds;
  const base = (r.sec ?? 6) / Math.min(1, Math.max(0.01, t.processingSuccess / 100));
  if (!t.massProcess || !MASS_DETAILS.has(r.d)) return base;
  const per = d.massTimeFactor > 0 ? Math.max(1, massBatches(d.massProcess, t.processingMastery) / d.massTimeFactor) : 1;
  return base / per;
}

// ------------------------------------------------------------------ prices
export interface MarketPrice { price: number; stock: number; trades: number }
export interface PriceBook {
  market: Map<number, MarketPrice>; keep: number; // share of a market sale you keep after tax
  vendor: Record<string, number>; fallback: Record<string, number>;
}
/** Cost to obtain one unit: the cheaper of a vendor and the market; null when neither sells it. */
export function buyPrice(id: number, pb: PriceBook): number | null {
  const v = pb.vendor[id];
  const m = pb.market.get(id);
  const mp = m && m.price > 0 ? m.price : null;
  if (v && v > 0) return mp === null ? v : Math.min(v, mp);
  return mp;
}
/** What one unit is worth to you when sold: market after tax, else its fallback (NPC) value. */
export function sellValue(id: number, pb: PriceBook): number {
  const m = pb.market.get(id);
  if (m && m.price > 0) return m.price * pb.keep;
  return pb.fallback[id] ?? 0;
}

// ------------------------------------------------------------------ craft economics
export interface Settings {
  levels: Record<Skill, number>; mastery: Record<Skill, number>; timing: Timing;
  sellRare: boolean; sellSides: boolean; treasures: boolean; craftSubs: boolean;
}
export interface IngredientPick { id: number; qty: number; unit: number | null; source: "market" | "vendor" | "craft" | "none"; group?: string }
export interface CraftRow {
  id: number; skill: Skill; detail: string; seconds: number; yields: Yields;
  ingredients: IngredientPick[]; cost: number; missing: boolean;
  income: number; productValue: number; rareValue: number; sideValue: number; treasureValue: number;
  profit: number; perHour: number; craftsPerHour: number; salesPerDay: number | null; stock: number | null;
}

/** Cheapest way to get one unit of `id`: buy it, or (with craftSubs) craft it from its own recipe. Cycle-safe, memoised per call. */
export function unitCost(id: number, d: LifeData, s: Settings, pb: PriceBook, memo = new Map<number, { unit: number | null; source: IngredientPick["source"] }>(), depth = 0): { unit: number | null; source: IngredientPick["source"] } {
  const hit = memo.get(id);
  if (hit) return hit;
  memo.set(id, { unit: null, source: "none" }); // cycle guard
  const buy = buyPrice(id, pb);
  let best: { unit: number | null; source: IngredientPick["source"] } = buy === null ? { unit: null, source: "none" } : { unit: buy, source: pb.vendor[id] && buy === pb.vendor[id] ? "vendor" : "market" };
  const r = s.craftSubs && depth < 4 ? d.recipes[id] : undefined;
  if (r) {
    const y = yieldsPerCraft(id, r, s.levels[r.s] ?? null, s.mastery[r.s] ?? 0, d.mastery);
    if (y.product > 0) {
      let cost = 0, ok = true;
      for (const g of r.ing) {
        const opt = cheapestOption(g, d, s, pb, memo, depth + 1);
        if (opt.unit === null) { ok = false; break; }
        cost += opt.unit * opt.qty;
      }
      // the rare proc of a sub-craft is sold, which lowers the effective cost
      if (ok) {
        const unit = Math.max(0, (cost - (y.rareId ? y.rare * sellValue(y.rareId, pb) : 0)) / y.product);
        if (best.unit === null || unit < best.unit) best = { unit, source: "craft" };
      }
    }
  }
  memo.set(id, best);
  return best;
}
function cheapestOption(g: Ingredient, d: LifeData, s: Settings, pb: PriceBook, memo: Map<number, { unit: number | null; source: IngredientPick["source"] }>, depth: number): IngredientPick {
  const opts: [number, number][] = g.alt?.length ? g.alt : [[g.id, g.q]];
  let best: IngredientPick | null = null;
  for (const [id, qty] of opts) {
    const c = unitCost(id, d, s, pb, memo, depth);
    if (c.unit === null) continue;
    if (!best || c.unit * qty < (best.unit ?? Infinity) * best.qty) best = { id, qty, unit: c.unit, source: c.source, group: g.g };
  }
  return best ?? { id: g.id, qty: g.q, unit: null, source: "none", group: g.g };
}

const treasureIndex = new WeakMap<Treasure[], Map<number, Treasure[]>>();
function treasuresFor(d: LifeData, recipeProduct: number, skill: Skill): Treasure[] {
  let idx = treasureIndex.get(d.treasures);
  if (!idx) {
    idx = new Map();
    for (const t of d.treasures) for (const r of t.recipes) idx.set(r, [...(idx.get(r) ?? []), t]);
    treasureIndex.set(d.treasures, idx);
  }
  return (idx.get(recipeProduct) ?? []).filter((t) => t.skill === skill);
}

/** Economics of one craft of the recipe that makes `id`. */
export function craftRow(id: number, d: LifeData, s: Settings, pb: PriceBook, memo = new Map()): CraftRow | null {
  const r = d.recipes[id];
  if (!r) return null;
  const y = yieldsPerCraft(id, r, s.levels[r.s] ?? null, s.mastery[r.s] ?? 0, d.mastery);
  const ingredients = r.ing.map((g) => {
    const sub = s.craftSubs ? cheapestOption(g, d, s, pb, memo, 1) : cheapestOption(g, d, { ...s, craftSubs: false }, pb, new Map(), 1);
    return sub;
  });
  const missing = ingredients.some((i) => i.unit === null);
  const cost = ingredients.reduce((a, i) => a + (i.unit ?? 0) * i.qty, 0);
  const productValue = y.product * sellValue(y.productId, pb);
  const rareValue = s.sellRare && y.rareId ? y.rare * sellValue(y.rareId, pb) : 0;
  const sideValue = s.sellSides ? Object.entries(y.sides).reduce((a, [sid, n]) => a + n * sellValue(Number(sid), pb), 0) : 0;
  const treasureValue = s.treasures ? treasuresFor(d, id, r.s).reduce((a, t) => a + t.rate * t.npc, 0) : 0;
  const income = productValue + rareValue + sideValue + treasureValue;
  const seconds = secondsPerCraft(r, s.timing, d);
  const profit = income - cost;
  const m = pb.market.get(y.productId);
  return {
    id, skill: r.s, detail: r.d, seconds, yields: y, ingredients, cost, missing, income, productValue, rareValue, sideValue, treasureValue, profit,
    perHour: seconds > 0 ? (profit / seconds) * 3600 : 0, craftsPerHour: seconds > 0 ? 3600 / seconds : 0,
    salesPerDay: d.salesPerDay[y.productId] ?? null, stock: m ? m.stock : null,
  };
}

/** Every craft of the given skills, best silver/hour first. Rows whose product isn't sellable or whose inputs can't be priced are dropped. */
export function rankCrafts(d: LifeData, s: Settings, pb: PriceBook, skills: Skill[] = SKILLS): CraftRow[] {
  const memo = new Map();
  const rows: CraftRow[] = [];
  for (const [pid, r] of Object.entries(d.recipes)) {
    if (!skills.includes(r.s)) continue;
    const row = craftRow(Number(pid), d, s, pb, memo);
    if (!row || row.missing || row.income <= 0) continue;
    rows.push(row);
  }
  return rows.sort((a, b) => b.perHour - a.perHour);
}

/** Every item id a ranking can need a price for (products, ingredients and alternatives, procs). */
export function priceIds(d: LifeData, skills: Skill[] = SKILLS): number[] {
  const ids = new Set<number>();
  for (const [pid, r] of Object.entries(d.recipes)) {
    if (!skills.includes(r.s)) continue;
    ids.add(Number(pid));
    for (const g of r.ing) { ids.add(g.id); for (const [a] of g.alt ?? []) ids.add(a); }
    for (const t of r.yl) for (const l of t.l) ids.add(l[1]);
  }
  return [...ids];
}

// ------------------------------------------------------------------ recipe planner (craft tree)
export interface PlanNode { id: number; need: number; mode: "buy" | "craft"; unit: number | null; crafts: number; children: PlanNode[]; recipe: Recipe | null; source: IngredientPick["source"] }
/** Expand `crafts` crafts of `id` into a tree; `modes[itemId] = "craft"` crafts that ingredient instead of buying it. */
export function planTree(id: number, crafts: number, d: LifeData, s: Settings, pb: PriceBook, modes: Record<string, "buy" | "craft">, depth = 0, seen = new Set<number>()): PlanNode {
  const r = d.recipes[id] ?? null;
  const node: PlanNode = { id, need: 0, mode: "craft", unit: null, crafts, children: [], recipe: r, source: "craft" };
  if (!r || seen.has(id) || depth > 5) return { ...node, mode: "buy", unit: buyPrice(id, pb), source: buyPrice(id, pb) === null ? "none" : "market" };
  const nextSeen = new Set(seen).add(id);
  for (const g of r.ing) {
    const pick = cheapestOption(g, d, { ...s, craftSubs: false }, pb, new Map(), 1);
    const need = pick.qty * crafts;
    const sub = d.recipes[pick.id];
    if (sub && modes[pick.id] === "craft") {
      const y = yieldsPerCraft(pick.id, sub, s.levels[sub.s] ?? null, s.mastery[sub.s] ?? 0, d.mastery);
      const subCrafts = y.product > 0 ? Math.ceil(need / y.product) : 0;
      const child = planTree(pick.id, subCrafts, d, s, pb, modes, depth + 1, nextSeen);
      node.children.push({ ...child, need, mode: "craft" });
    } else {
      node.children.push({ id: pick.id, need, mode: "buy", unit: pick.unit, crafts: 0, children: [], recipe: sub ?? null, source: pick.source });
    }
  }
  return node;
}
export interface Shopping { id: number; qty: number; unit: number | null; source: IngredientPick["source"] }
/** Everything to buy for a plan, summed by item. */
export function shoppingList(n: PlanNode): Shopping[] {
  const by = new Map<number, Shopping>();
  const walk = (x: PlanNode) => {
    for (const c of x.children) {
      if (c.mode === "craft" && c.children.length) walk(c);
      else { const s = by.get(c.id) ?? { id: c.id, qty: 0, unit: c.unit, source: c.source }; s.qty += c.need; by.set(c.id, s); }
    }
  };
  walk(n);
  return [...by.values()].sort((a, b) => (b.unit ?? 0) * b.qty - (a.unit ?? 0) * a.qty);
}
/** Total crafting time of a plan in seconds (the root and every crafted sub-ingredient). */
export function planSeconds(n: PlanNode, s: Settings, d: LifeData): number {
  const own = n.recipe && n.mode === "craft" ? n.crafts * secondsPerCraft(n.recipe, s.timing, d) : 0;
  return own + n.children.reduce((a, c) => a + (c.mode === "craft" ? planSeconds(c, s, d) : 0), 0);
}

// ------------------------------------------------------------------ gathering (port of BDO Workshop's gathering-yield)
/** [itemChance%, itemAmount%(normal), (rare), (special), chestChance%, chestAmount%] by gathering mastery. */
const GATHER_MASTERY: Record<number, number[]> = {
  3000: [80, 500, 250, 125, 312.31, 105.8], 2950: [80, 494.44, 247.22, 123.61, 309.02, 104.71], 2900: [80, 489.2, 244.6, 122.3, 305.75, 103.62], 2850: [80, 484, 242, 121, 302.5, 102.53],
  2800: [80, 478.82, 239.41, 119.7, 299.26, 101.45], 2750: [80, 473.67, 236.83, 118.42, 296.04, 100.38], 2700: [80, 468.54, 234.27, 117.14, 292.84, 99.31], 2650: [80, 463.45, 231.73, 115.86, 289.66, 98.25],
  2600: [80, 458.38, 229.19, 114.6, 286.49, 97.2], 2550: [80, 453.35, 226.67, 113.34, 283.34, 96.15], 2500: [80, 448.33, 224.17, 112.08, 280.21, 95.1], 2450: [80, 443.35, 221.68, 110.84, 277.09, 94.06],
  2400: [80, 438.4, 219.2, 109.6, 274, 93.03], 2350: [80, 433.47, 216.73, 108.37, 270.92, 92.01], 2300: [80, 428.57, 214.28, 107.14, 267.86, 90.99], 2250: [80, 423.7, 211.85, 105.92, 264.81, 89.97],
  2200: [80, 418.85, 209.43, 104.71, 261.78, 88.96], 2150: [80, 414.04, 207.02, 103.51, 258.77, 87.96], 2100: [80, 409.25, 204.62, 102.31, 255.78, 86.96], 2050: [80, 404.49, 202.24, 101.12, 252.81, 85.97],
  2000: [80, 400, 200, 100, 249.85, 85], 1950: [80, 385.09, 192.54, 96.27, 240.68, 80.23], 1900: [80, 370.62, 185.31, 92.65, 231.64, 77.21], 1850: [80, 356.34, 178.17, 89.09, 222.71, 74.24],
  1800: [80, 342.27, 171.13, 85.57, 213.92, 71.31], 1750: [80, 328.4, 164.2, 82.1, 205.25, 68.42], 1700: [80, 314.75, 157.38, 78.69, 196.72, 65.57], 1650: [80, 301.31, 150.66, 75.33, 188.32, 62.77],
  1600: [80, 288.1, 144.05, 72.02, 180.06, 60.02], 1550: [80, 275.11, 137.56, 68.78, 171.94, 57.31], 1500: [80, 262.36, 131.18, 65.59, 163.97, 54.66], 1450: [80, 249.84, 124.92, 62.46, 156.15, 52.05],
  1400: [80, 237.56, 118.78, 59.39, 148.47, 49.49], 1350: [80, 225.53, 112.76, 56.38, 140.95, 46.98], 1300: [80, 213.74, 106.87, 53.44, 133.59, 44.53], 1250: [80, 202.22, 101.11, 50.55, 126.39, 42.13],
  1200: [80, 190.96, 95.48, 47.74, 119.35, 39.78], 1150: [80, 179.96, 89.98, 44.99, 112.47, 37.49], 1100: [80, 169.23, 84.62, 42.31, 105.77, 35.26], 1050: [80, 158.79, 79.39, 39.7, 99.24, 33.08],
  1000: [80, 148.62, 74.31, 37.15, 92.89, 30.96], 950: [80, 138.74, 69.37, 34.68, 86.71, 28.9], 900: [80, 129.15, 64.57, 32.29, 80.72, 26.91], 850: [80, 119.86, 59.93, 29.96, 74.91, 24.97],
  800: [80, 110.87, 55.44, 27.72, 69.29, 23.1], 750: [80, 102.19, 51.09, 25.55, 63.87, 21.29], 700: [80, 93.82, 46.91, 23.46, 58.64, 19.55], 650: [80, 85.77, 42.89, 21.44, 53.61, 17.87],
  600: [80, 78.05, 39.02, 19.51, 48.78, 16.26], 550: [80, 70.65, 35.33, 17.66, 44.16, 14.72], 500: [80, 63.59, 31.8, 15.9, 39.74, 13.25], 450: [80, 56.87, 28.43, 14.22, 35.54, 11.85],
  400: [80, 50.49, 25.25, 12.62, 31.56, 10.52], 350: [80, 44.47, 22.23, 11.12, 27.79, 9.26], 300: [80, 38.8, 19.4, 9.7, 24.25, 8.08], 250: [80, 33.49, 16.75, 8.37, 20.93, 6.98],
  200: [80, 28.56, 14.28, 7.14, 17.85, 5.95], 150: [80, 23.99, 11.99, 6, 14.99, 5], 100: [80, 19.8, 9.9, 4.95, 12.38, 4.13], 50: [0, 16, 8, 4, 10, 3.33], 0: [0, 0, 0, 0, 0, 0],
};
const gm = (mastery: number) => GATHER_MASTERY[Math.min(3000, Math.max(0, Math.floor(mastery / 50) * 50))] ?? GATHER_MASTERY[0];
export const HEDGEHOG = [{ label: "None", rate: 0 }, { label: "T1", rate: 0.3 }, { label: "T2", rate: 0.3 }, { label: "T3", rate: 0.4 }, { label: "T4", rate: 0.5 }];
export type Minigame = "none" | "normal" | "event";
export interface GatherSettings {
  mastery: number; dropBonus: number; minigame: Minigame; hedgehog: number; agris: boolean;
  afuaru: boolean; chest: boolean; chestX10: boolean; fever: boolean; customGph: Record<string, number>;
}
export const DEFAULT_GATHER: GatherSettings = { mastery: 2000, dropBonus: 60, minigame: "normal", hedgehog: 0, agris: false, afuaru: true, chest: true, chestX10: false, fever: true, customGph: {} };
const minigameOf = (m: Minigame) => ({ multiplier: m === "event" ? 1.9 : m === "normal" ? 1.45 : 1, procRate: m === "event" ? 0.1 : m === "normal" ? 0.05 : 0 });
/** Average of floor(n × 1.5) over min..max (Agris bonus on gathered amounts). */
export function agrisAvg(min: number, max: number): number {
  const a = Math.round(min), b = Math.round(max);
  if (a === b) return Math.floor(a * 1.5);
  let sum = 0;
  for (let n = a; n <= b; n++) sum += Math.floor(n * 1.5);
  return sum / (b - a + 1);
}
export interface GatherLine { item: number; perHour: number; kind: "drop" | "afuaru" | "chest" | "fever" }
export interface GatherResult { rotation: Rotation; gph: number; lines: GatherLine[]; perItem: Map<number, number> }
export function gatherRotation(rot: Rotation, g: LifeData["gathering"], s: GatherSettings): GatherResult {
  const types = new Map(g.types.map((t) => [t.id, t]));
  const itemTypes = new Map(g.itemTypes.map((i) => [i.id, i]));
  const { multiplier, procRate } = minigameOf(s.minigame);
  const hedge = HEDGEHOG[s.hedgehog]?.rate ?? 0;
  const ratios = rot.ratios?.length ? rot.ratios : [{ gathering_type_id: rot.type, ratio: 1 }];
  const drops = g.droprates.filter((d) => ratios.some((r) => r.gathering_type_id === d.type));
  const gph = s.customGph[rot.id] > 0 ? s.customGph[rot.id] : rot.gph;
  const primaryShare = (itemTypeId: number) => (rot.primary ? rot.primary[String(itemTypeId)] ?? 0 : 1);
  const lines: GatherLine[] = [];
  const perItem = new Map<number, number>();
  const add = (itemTypeId: number, amount: number, kind: GatherLine["kind"]) => {
    const it = itemTypes.get(itemTypeId);
    if (!it?.item || !(amount > 0)) return;
    lines.push({ item: it.item, perHour: amount, kind });
    perItem.set(it.item, (perItem.get(it.item) ?? 0) + amount);
  };
  for (const d of drops) {
    const it = itemTypes.get(d.itemType);
    const share = it?.primary ? primaryShare(d.itemType) : 1;
    const row = gm(s.mastery);
    const [chance, amount] = (it?.type ?? 0) === 0 ? [row[0], row[1]] : it?.type === 1 ? [row[2], row[3]] : it?.type === 2 ? [row[4], row[5]] : [0, 0];
    const rate = Math.min(1, d.rate * (it?.multi ?? 1) * (1 + chance / 100 + s.dropBonus / 100));
    let agrisExtra = 0;
    if (s.agris && it?.agris && d.min !== null && d.max !== null) {
      const avg = (d.min + d.max) / 2;
      if (avg > 0) agrisExtra = d.amount * (agrisAvg(d.min, d.max) / avg);
    }
    const qty = (d.amount * (1 + amount / 100) + agrisExtra) * (it?.minigame ? multiplier : 1 - procRate);
    const ratio = ratios.find((r) => r.gathering_type_id === d.type)?.ratio ?? 0;
    const base = gph * ratio * share * rate * qty;
    const hog = it?.hedgehog && hedge > 0 ? gph * ratio * share * hedge * d.rate * (it?.multi ?? 1) * d.amount : 0;
    add(d.itemType, base + hog, "drop");
  }
  const plain = gph * (1 - procRate); // gathers that don't trigger the minigame
  if (s.afuaru) for (const { gathering_type_id: tid, ratio } of ratios) {
    const t = types.get(tid);
    if (!t?.hasAfuaru || !t.afuaruRate) continue;
    if (/sap/i.test(t.name)) {
      if (!t.afuaruAvg) continue;
      const total = plain * ratio * t.afuaruRate * t.afuaruAvg;
      const prim = drops.filter((d) => d.type === tid && itemTypes.get(d.itemType)?.primary);
      const sum = prim.reduce((a, d) => a + primaryShare(d.itemType), 0);
      if (sum > 0) for (const d of prim) add(d.itemType, total * (primaryShare(d.itemType) / sum), "afuaru");
    } else if (t.afuaruItems) for (const [itemTypeId, avg] of Object.entries(t.afuaruItems)) add(Number(itemTypeId), plain * ratio * t.afuaruRate * avg, "afuaru");
  }
  if (s.chest || s.chestX10) {
    const row = gm(s.mastery);
    const spawn = 1 + row[4] / 100 + s.dropBonus / 100;
    const amt = 1 + row[5] / 100, lo = Math.floor(amt), frac = amt - lo, avgAmt = lo * (1 - frac) + (lo + 1) * frac;
    for (const { gathering_type_id: tid, ratio } of ratios) {
      const t = types.get(tid);
      if (!t?.chestRate || !t.chestItems) continue;
      const base = gph * ratio * t.chestRate * spawn;
      for (const [enabled, factor] of [[s.chest, 1 - procRate], [s.chestX10, 10 * procRate]] as const) {
        if (!enabled || factor <= 0) continue;
        for (const [itemTypeId, avg] of Object.entries(t.chestItems)) add(Number(itemTypeId), base * avg * avgAmt * factor, "chest");
      }
    }
  }
  if (s.fever) for (const { gathering_type_id: tid, ratio } of ratios) {
    const t = types.get(tid);
    if (!t?.feverRate || !t.feverItems) continue;
    for (const [itemTypeId, avg] of Object.entries(t.feverItems)) add(Number(itemTypeId), gph * ratio * t.feverRate * avg, "fever");
  }
  return { rotation: rot, gph, lines, perItem };
}
/** Silver/hour of a gathering rotation: each item at its market value after tax (vendor-only items at their vendor price). */
export function gatherValue(res: GatherResult, g: LifeData["gathering"], pb: PriceBook): { total: number; items: { item: number; perHour: number; value: number }[] } {
  const vendorOnly = new Map(g.itemTypes.filter((i) => i.item && i.vendorOnly).map((i) => [i.item!, i.vendorOnly!]));
  const items = [...res.perItem.entries()].map(([item, perHour]) => ({ item, perHour, value: perHour * (vendorOnly.get(item) ?? sellValue(item, pb)) }));
  items.sort((a, b) => b.value - a.value);
  return { total: items.reduce((a, i) => a + i.value, 0), items };
}

// ------------------------------------------------------------------ Royal Workshop
export function bargainShare(level: number, t: NonNullable<LifeData["royal"]["trade"]>): number {
  return Math.min(t.bargain_max_pct, t.bargain_base_pct + t.bargain_per_level_pct * Math.max(1, level)) / 100;
}
export interface RoyalRow { recipe: RoyalRecipe; sale: number; bought: number; profit: number; perHour: number; ownMaterials: number[] }
/** Sale value (trade goods: max distance bonus + bargain) minus market-bought materials; your own (non-market) materials are free. */
export function royalRows(d: LifeData, pb: PriceBook, tradingLevel: number, bargain: boolean): RoyalRow[] {
  const t = d.royal.trade;
  const own = new Set(d.royal.nonMarket);
  return d.royal.recipes.map((r) => {
    const sale = r.sale.kind !== "trade" || !t ? r.sale.base : r.sale.base * (1 + t.max_distance_bonus / 1e6) * (1 + (bargain ? bargainShare(tradingLevel, t) : 0));
    const bought = r.materials.reduce((a, m) => a + (own.has(m.id) ? 0 : m.qty * (buyPrice(m.id, pb) ?? 0)), 0);
    const profit = sale - bought;
    return { recipe: r, sale, bought, profit, perHour: r.hours > 0 ? profit / r.hours : 0, ownMaterials: r.materials.filter((m) => own.has(m.id)).map((m) => m.id) };
  }).sort((a, b) => b.perHour - a.perHour);
}
