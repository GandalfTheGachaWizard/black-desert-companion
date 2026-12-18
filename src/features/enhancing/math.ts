import data from "@/data/enhancing.json";

/**
 * Enhancing math (tested in math.test.ts). Tables come from Garmoth (src/data/enhancing.json, scripts/extract-enhancing.mjs).
 *
 * Garmoth's success-chance formula (enhancing store, `getSoftcap` / `getSuccessChance`), ported exactly:
 *   base   = data[level].chance / 100           (level = current level; data[level] is the attempt level → level+1)
 *   cap    = softcap (per group, or per level when an array) / 100
 *   softFS = 0                                   if base ≥ 0.9 or base ≥ cap (or the group has no softcap)
 *          = 44                                  special case: chance 7.5 % in groups 9 / 100
 *          = ceil((cap − base) / (0.1 · base))   otherwise
 *   chance(fs) = base                            if softFS = 0
 *              = base + base/10 · fs             while fs ≤ softFS
 *              = base + base/10 · softFS + base/50 · (fs − softFS)   above the softcap
 *   capped at 90 %; 100 % steps stay 100 %.
 */
export interface Step { chance: number; material: { id: number | null; amount: number; durability: number }; pity?: number }
export interface Group { name: string; levelGroup: "weapon" | "accessory" | "sovereign"; softcap?: number | number[] | null; offset?: [number, number]; data: Step[]; material_is_self?: boolean }
export const GROUPS = data.groups as unknown as Record<string, Group>;
export const DEFAULT_PRICES = data.defaultPrices as Record<string, number>;
export const MATERIAL_IDS = data.materialIds as Record<string, number | null>;
export const MATERIAL_ICONS = data.materialIcons as Record<string, { img: string }>;
export const STACK_TABLES = data.stackTables as unknown as Record<string, { stacks: [number, number, number][]; color: string; icon: string }>;
export type CaphrasFamily = { display: string; rarity: number; caphras: number[]; stats: Record<string, number>[] };
export const CAPHRAS = data.caphras as unknown as Record<string, Record<string, CaphrasFamily>>;
export const CAPHRAS_NAMES = data.caphrasNames as Record<string, string>;

export const step = (groupId: number, level: number): Step | null => GROUPS[groupId]?.data[level] ?? null;

export function softcapFs(groupId: number, level: number): number {
  const g = GROUPS[groupId], s = g?.data[level];
  if (!g || !s) return 0;
  const raw = Array.isArray(g.softcap) ? g.softcap[level] : g.softcap;
  if (raw === null || raw === undefined) return 0;
  const base = s.chance / 100, cap = raw / 100;
  if (base >= 0.9 || base >= cap) return 0;
  if (s.chance === 7.5 && (groupId === 9 || groupId === 100)) return 44;
  return Math.ceil((cap - base) / (0.1 * base));
}

/** Success chance (0..1) at `fs` failstacks — Garmoth's formula. */
export function chance(groupId: number, level: number, fs: number): number {
  const s = step(groupId, level);
  if (!s) return 0;
  const a = s.chance / 100;
  if (a === 1) return 1;
  const o = softcapFs(groupId, level);
  if (!o) return a;
  const i = fs > o ? a + (a / 10) * o + (fs - o) * (a / 50) : a + (a / 10) * fs;
  return Math.min(i, 0.9);
}

// ------------------------------------------------------------------ levels & labels
export const levelCount = (groupId: number) => GROUPS[groupId]?.data.length ?? 0;
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const TIER = ["", "PRI", "DUO", "TRI", "TET", "PEN", "HEX", "SEP", "OCT", "NOV", "DEC"];
/** Name of enhancement level `lv` (0 = base) for an item with `n` levels (Garmoth's level lists). */
export function levelName(lv: number, n: number): string {
  if (lv <= 0) return "Base";
  if (n <= 10) return `${TIER[lv]} (${ROMAN[lv]})`;
  if (lv <= 15) return `+${lv}`;
  return `${TIER[lv - 15]} (${ROMAN[lv - 15]})`;
}
export const shortLevel = (lv: number, n: number) => (lv <= 0 ? "+0" : n <= 10 ? TIER[lv] : lv <= 15 ? `+${lv}` : TIER[lv - 15]);

/**
 * Failstacks gained by a failed attempt from `level`. Pearl Abyss: +1 for +1…+15 (Adventurer's Guide → Enhancement);
 * PRI…PEN attempts give +2…+6 (widely documented by players). Editable in the planner.
 */
export function defaultFsGain(level: number, n: number): number {
  if (n <= 10) return Math.min(level + 2, 6);
  return level < 15 ? 1 : Math.min(level - 13, 6);
}

// ------------------------------------------------------------------ attempts
export interface CurveOpts { gain: number; raw?: boolean; usePity?: boolean; max?: number }
/** Chance of the n-th tap (1-based) succeeding, with failstacks growing on every fail and Garmoth's pity count. */
export function tapChances(groupId: number, level: number, fs: number, o: CurveOpts): number[] {
  const s = step(groupId, level);
  if (!s) return [];
  const max = o.max ?? 200;
  const out: number[] = [];
  for (let k = 0; k < max; k++) {
    let p = o.raw ? s.chance / 100 : chance(groupId, level, fs + k * o.gain);
    if (o.usePity && s.pity && k >= s.pity) p = 1;
    out.push(p);
  }
  return out;
}
/** P(success within n taps) for n = 1..len. */
export function cumulative(ps: number[]): number[] {
  let survive = 1;
  return ps.map((p) => { survive *= 1 - p; return 1 - survive; });
}
/** Expected taps until success = Σ P(still failing before tap n). */
export function expectedTaps(groupId: number, level: number, fs: number, o: CurveOpts): number {
  const s = step(groupId, level);
  if (!s) return 0;
  let survive = 1, e = 0;
  for (let k = 0; k < 100_000 && survive > 1e-12; k++) {
    e += survive;
    let p = o.raw ? s.chance / 100 : chance(groupId, level, fs + k * o.gain);
    if (o.usePity && s.pity && k >= s.pity) p = 1;
    if (p <= 0) return Infinity;
    survive *= 1 - p;
  }
  return e;
}
/** Smallest n with P(success within n) ≥ q. */
export function tapsForConfidence(ps: number[], q: number): number | null {
  const c = cumulative(ps);
  const i = c.findIndex((x) => x >= q);
  return i < 0 ? null : i + 1;
}

// ------------------------------------------------------------------ simulation
export interface SimState { level: number; fs: number; fails: number; lost: boolean }
export interface TapResult { success: boolean; roll: number; chance: number; from: number; to: number; fsBefore: number; fsAfter: number; cronsUsed: number; durability: number; downgraded: boolean; destroyed: boolean; pity: boolean }
export interface TapOpts {
  gain: number; useCron: boolean; raw: boolean; cron: Record<string, number> | null | undefined; accessory: boolean; rng?: () => number;
}
/**
 * One tap. On success: level+1, failstacks consumed (→ 0). On fail: failstacks +gain, durability loss, and if the item has a cron
 * cost at this level (i.e. failures here downgrade) → crons protect when enabled, otherwise gear drops a level / accessories are lost.
 */
export function tap(groupId: number, st: SimState, o: TapOpts): { st: SimState; r: TapResult } {
  const s = step(groupId, st.level);
  if (!s || st.lost) throw new Error("nothing to enhance at this level");
  const pityHit = !!s.pity && st.fails >= s.pity;
  const p = pityHit ? 1 : o.raw ? s.chance / 100 : chance(groupId, st.level, st.fs);
  const roll = (o.rng ?? Math.random)();
  const base = { roll, chance: p, from: st.level, fsBefore: st.fs, pity: pityHit };
  if (roll < p) {
    return { st: { level: st.level + 1, fs: 0, fails: 0, lost: false }, r: { ...base, success: true, to: st.level + 1, fsAfter: 0, cronsUsed: 0, durability: 0, downgraded: false, destroyed: false } };
  }
  const cronNeed = o.cron?.[String(st.level)] ?? 0;
  const risky = cronNeed > 0;
  const protectedByCron = risky && o.useCron;
  const destroyed = risky && !protectedByCron && o.accessory;
  const downgraded = risky && !protectedByCron && !o.accessory && st.level > 0;
  const to = destroyed ? st.level : downgraded ? st.level - 1 : st.level;
  const fsAfter = st.fs + o.gain;
  return {
    st: { level: to, fs: fsAfter, fails: to === st.level ? st.fails + 1 : 0, lost: destroyed },
    r: { ...base, success: false, to, fsAfter, cronsUsed: protectedByCron ? cronNeed : 0, durability: o.accessory ? 0 : s.material.durability, downgraded, destroyed },
  };
}

// ------------------------------------------------------------------ costs
export interface Prices { material: (id: number) => number; cron: number; memoryFragment: number }
/** Expected silver to succeed once at `level` (retrying at the same level, crons protecting when enabled). */
export function expectedCost(groupId: number, level: number, fs: number, o: CurveOpts & { useCron: boolean; cron?: Record<string, number> | null; accessory: boolean }, prices: Prices) {
  const s = step(groupId, level);
  if (!s) return { taps: 0, fails: 0, materials: 0, crons: 0, cronSilver: 0, durability: 0, repair: 0, total: 0 };
  const taps = expectedTaps(groupId, level, fs, o);
  const fails = Math.max(0, taps - 1);
  const matPrice = s.material.id ? prices.material(s.material.id) : 0;
  const materials = taps * s.material.amount * matPrice;
  const cronCount = o.useCron ? (o.cron?.[String(level)] ?? 0) : 0;
  const crons = fails * cronCount;
  const durability = o.accessory ? 0 : fails * s.material.durability;
  const repair = durability * prices.memoryFragment; // 1 Memory Fragment restores 1 max durability
  return { taps, fails, materials, crons, cronSilver: crons * prices.cron, durability, repair, total: materials + crons * prices.cron + repair };
}

/**
 * Failstack value: silver to build `fs` from 100 FS with Garmoth's stacking items (Origin of Dark Hunger family): each use
 * adds the gain of the bracket the stack is in (Garmoth failstack optimizer tables). Cheapest item wins; < 100 FS → null.
 */
export function stackBuild(table: [number, number, number][], from: number, to: number): { uses: number; reached: number } {
  let f = from, uses = 0;
  const top = table[table.length - 1];
  const limit = top[1] + top[2];
  while (f < to && uses < 10_000) {
    const row = table.find((r) => f >= r[0] && f <= r[1]);
    if (!row) break;
    f += row[2];
    uses++;
    if (f >= limit) break;
  }
  return { uses, reached: f };
}
export function failstackValue(fs: number, priceOf: (key: string) => number): { silver: number; item: string; uses: number } | null {
  if (fs <= 100) return null;
  let best: { silver: number; item: string; uses: number } | null = null;
  for (const [k, t] of Object.entries(STACK_TABLES)) {
    const price = priceOf(k);
    if (!price) continue;
    const b = stackBuild(t.stacks, 100, fs);
    if (b.reached < fs) continue;
    const silver = b.uses * price;
    if (!best || silver < best.silver) best = { silver, item: k, uses: b.uses };
  }
  return best;
}

// ------------------------------------------------------------------ caphras
export function caphrasNeeded(fam: CaphrasFamily, from: number, to: number): number {
  let n = 0;
  for (let l = from + 1; l <= to; l++) n += fam.caphras[l] ?? 0;
  return n;
}
export function caphrasGain(fam: CaphrasFamily, from: number, to: number): Record<string, number> {
  const a = fam.stats[from] ?? {}, b = fam.stats[to] ?? {};
  const out: Record<string, number> = {};
  for (const k of Object.keys(b)) if ((b[k] ?? 0) - (a[k] ?? 0)) out[k] = (b[k] ?? 0) - (a[k] ?? 0);
  return out;
}

// ------------------------------------------------------------------ history stats
export interface RealTap { at: number; itemId: number; name: string; level: number; fs: number; success: boolean; expected: number }
export function historyStats(taps: RealTap[]): { n: number; wins: number; rate: number; expected: number; luck: number } {
  const n = taps.length;
  const wins = taps.filter((t) => t.success).length;
  const expected = taps.reduce((a, t) => a + t.expected, 0);
  return { n, wins, rate: n ? wins / n : 0, expected, luck: expected ? wins / expected : 0 };
}
