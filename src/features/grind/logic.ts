/**
 * Grind spots: Garmoth grind-tracker data → ranked rows, gear fit and condensed briefs; personal session math.
 * Pure (no React, no network, no runtime imports) so scripts/extract-grind.mjs can reuse `trimGrind` under Node.
 * Ported from the Python companion (bdocomp/garmoth.py spot_rows, bdocomp/insights.py).
 */

// ------------------------------------------------------------------ raw data (trimmed Garmoth payload)
export interface Spot {
  id: number; name: string; ap: number | null; dp: number | null; cap: number | null; players: string | null;
  totalAp?: number | null; totalDp?: number | null; // Garmoth `initial` / `total_dp`: total AP needed (cap = total AP cap) and total DP
  cc: string[]; specials: string[]; zone: string; mobType: string; mode: number; icon: number | null; trash: number | null;
  drops: string[]; // item keys in Garmoth's display order (the spot's real drop list)
}
export interface CollectiveDrop { key: string; id: number; name: string; trash: boolean; rate: number } // rate = per hour
export interface Collective { spotId: number; name: string; start: string; end: string; weeks: number; sessions: number; minutes: number; drops: CollectiveDrop[] }
/** dropRatios: measured trash multipliers per loot-buff combo (l1, l2, agris, l1_agris, l2_agris, l1_agris_coin, l2_agris_coin…). */
export interface SpotMeta { category: string; color: string; sort: number; marni: string; noteTitle: string; noteBody: string; highTrash: number | null; topTrash: number | null; dropRatios?: Record<string, number> | null }
/** A Garmoth grind buff: `rate` = item drop rate %, `amount` = item drop amount % (loot scrolls / Agris), `uncapped` = drop rate outside the cap. */
export interface GrindBuff { id: number; name: string; rate: number; amount: number; uncapped: number; img: string | null; permanent: boolean; sort: number }
export interface DropInfo { id: number; name: string; price: number; tax: boolean; trash: boolean; img: string | null; grade: number }
export interface GrindData { source: string; takenAt: string; spots: Record<string, Spot>; collectives: Collective[]; meta: Record<string, SpotMeta>; drops: Record<string, DropInfo>; buffs?: GrindBuff[] }
/** Garmoth per-region prices (api.garmoth.com getGrindTracker): key → [price, taxed]. */
export type PriceMap = Record<string, [number, boolean]>;

const num = (v: unknown): number | null => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? null : Math.round(n);
};

/** Keep only what the app uses from the Nuxt state of /grind-tracker/best-grind-spots/<id>. */
export function trimGrind(state: any, source: string, takenAt = new Date().toISOString()): GrindData {
  const pin = state?.pinia ?? {};
  const gt = pin.GrindTracker ?? {}, gc = pin.GrindCollective ?? {};
  const spots: Record<string, Spot> = {};
  for (const [k, v] of Object.entries<any>(gt.spots ?? {})) {
    if (!v || typeof v !== "object") continue;
    spots[k] = {
      id: Number(v.id ?? k), name: String(v.name ?? k), ap: num(v.ap), dp: num(v.dp), cap: num(v.cap), totalAp: num(v.initial), totalDp: num(v.total_dp), players: v.players ? String(v.players) : null,
      cc: Array.isArray(v.cc_effects) ? v.cc_effects : [], specials: Array.isArray(v.specials) ? v.specials : [], zone: String(v.zone ?? ""),
      mobType: String(v.mob_type ?? ""), mode: Number(v.mode ?? 0), icon: num(v.icon), trash: num(v.trash),
      drops: (Array.isArray(v.drops) ? [...v.drops] : []).sort((a: any, b: any) => (a.sorting ?? 0) - (b.sorting ?? 0)).map((d: any) => String(d.key ?? `${d.main_key}_${d.sub_key ?? 0}`)),
    };
  }
  const collectives: Collective[] = (gc.collectives ?? []).filter((c: any) => c && c.grindspot_id !== undefined).map((c: any) => ({
    spotId: Number(c.grindspot_id), name: String(c.name ?? ""), start: String(c.start_date ?? ""), end: String(c.end_date ?? ""),
    weeks: Number(c.total_weeks ?? 0), sessions: Number(c.total_sessions ?? 0), minutes: Number(c.total_minutes ?? 0),
    drops: (c.drops ?? []).map((d: any) => ({ key: String(d.item_key), id: Number(d.main_key), name: String(d.name ?? ""), trash: !!d.is_trash, rate: Number(d.hourly_rate ?? 0) })),
  }));
  const meta: Record<string, SpotMeta> = {};
  for (const [k, m] of Object.entries<any>(gc.spotMeta ?? {})) {
    if (!m) continue;
    meta[k] = {
      category: m.categoryName ?? "", color: m.categoryColor ?? "", sort: m.categorySort ?? 9, marni: m.marniRealm ?? "",
      noteTitle: m.noteTitle ?? "", noteBody: m.noteBody ?? "", highTrash: num(m.highTierTrash), topTrash: num(m.topTierTrash),
      dropRatios: m.dropRatios && typeof m.dropRatios === "object" && Object.keys(m.dropRatios).length ? m.dropRatios : null,
    };
  }
  const used = new Set<string>([DEHKIA_LIGHT, ...collectives.flatMap((c) => c.drops.map((d) => d.key)), ...Object.values(spots).flatMap((s) => s.drops)]);
  const drops: Record<string, DropInfo> = {};
  for (const [k, d] of Object.entries<any>(gt.drops ?? {})) {
    if (!used.has(k) || !d) continue;
    drops[k] = { id: Number(d.main_key), name: String(d.name ?? d.lang ?? k), price: Number(d.price ?? 0), tax: !!d.tax, trash: !!d.trash, img: d.img ?? null, grade: Number(d.grade ?? 0) };
  }
  if (!Object.keys(spots).length || !collectives.length) throw new Error("Garmoth grind data missing from the page payload");
  const buffs: GrindBuff[] = Object.values<any>(gt.buffs ?? {})
    .filter((b) => b && b.mode === 0 && (Number(b.rate) > 0 || Number(b.amount) > 0 || Number(b.uncapped_rate) > 0))
    .map((b) => ({ id: Number(b.id), name: String(b.name ?? ""), rate: Number(b.rate ?? 0), amount: Number(b.amount ?? 0), uncapped: Number(b.uncapped_rate ?? 0), img: b.img ?? null, permanent: !!b.is_permanent && !!b.enabled, sort: Number(b.sort ?? 99) }))
    .sort((a, b) => a.sort - b.sort);
  return { source, takenAt, spots, collectives, meta, drops, buffs };
}

/** getGrindTracker response → price map. */
export function priceMap(resp: any): PriceMap {
  const out: PriceMap = {};
  for (const [k, v] of Object.entries<any>(resp?.drops ?? {})) out[k] = [Number(v?.price ?? 0), !!v?.tax];
  return out;
}

// ------------------------------------------------------------------ drop buffs (same math as Garmoth's grind collective store)
/**
 * Garmoth's collective `hourly_rate`s are BASE rates (no buffs). Garmoth scales them for display:
 * - trash × the item drop AMOUNT factor (loot scroll Lv1 = +50 %, Lv2 = +100 %, Agris = +150 %, Golden Agris coin = +100 %),
 *   using the spot's measured ratio when Garmoth has one;
 * - every other drop × (100 + item drop RATE %) / 100;
 * - spots tagged "no-scroll" and Dehkia's Light (lantern fuel, a cost) are never scaled.
 */
export interface DropBuffs { rate: number; amount: number }
export const DEHKIA_LIGHT = "820905_0";
/** Garmoth's own default (free users): a loot scroll Lv.2 = +100 % rate, +100 % amount. */
export const DEFAULT_BUFFS: DropBuffs = { rate: 100, amount: 100 };
export const NO_BUFFS: DropBuffs = { rate: 0, amount: 0 };
const RATIO_KEY: Record<number, string> = { 50: "l1", 100: "l2", 150: "agris", 200: "l1_agris", 250: "l2_agris", 300: "l1_agris_coin", 350: "l2_agris_coin" };
/** Trash multiplier for an item drop amount %. */
export function amountFactor(amount: number, ratios?: Record<string, number> | null): number {
  const key = RATIO_KEY[amount];
  const r = key ? ratios?.[key] : undefined;
  if (typeof r === "number" && r >= 1) return r;
  let a = amount;
  if (amount > 150) a -= 3;
  if ([150, 250, 350, 450].includes(amount)) a -= 8;
  return (a + 100) / 100;
}
export const rateFactor = (rate: number) => (100 + Math.max(0, rate)) / 100;
/** Loot-buff toggles → item drop amount % (Agris coin only counts with Agris on). */
export function lootAmount(scroll: 0 | 1 | 2, agris: boolean, coin: boolean): number {
  return (scroll === 2 ? 100 : scroll === 1 ? 50 : 0) + (agris ? 150 + (coin ? 100 : 0) : 0);
}
/** "every 12 min", "3.4 per min"… (Garmoth's drop-time wording). */
export function dropTime(perHour: number): string {
  if (perHour <= 0) return "rare";
  const min = 60 / perHour;
  if (min < 1) return `${(perHour / 60).toFixed(2)} per min`;
  if (min < 60) return `every ${Math.round(min)} min`;
  const h = min / 60;
  return `every ${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`;
}

// ------------------------------------------------------------------ rows
export interface RowItem { key: string; id: number; name: string; rate: number; baseRate: number; price: number; taxed: boolean; value: number; trash: boolean; img: string | null }
export interface SpotRow {
  id: number; name: string; zone: string; category: string; catColor: string; catSort: number;
  ap: number | null; dp: number | null; cap: number | null; totalAp: number | null; totalDp: number | null; players: string | null; cc: string[]; mobType: string; specials: string[];
  marni: string; noteTitle: string; noteBody: string; highTrash: number | null; topTrash: number | null;
  trashHr: number; baseTrashHr: number; silverHr: number; sessions: number; hours: number; start: string; end: string; items: RowItem[]; icon: number | null; iconImg: string | null; url: string;
}
export const SITE = "https://garmoth.com";
const titleCase = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * One row per combat spot with community stats at the given drop buffs, sorted by silver/hr.
 * `keep` = share of a taxed sale you keep (0.845 with Value Pack). Trash is never taxed.
 */
export function spotRows(g: GrindData, prices: PriceMap | null, keep: number, buffs: DropBuffs = DEFAULT_BUFFS): SpotRow[] {
  const rows: SpotRow[] = [];
  for (const c of g.collectives) {
    const sid = String(c.spotId);
    const sp = g.spots[sid];
    if (sp && sp.mode !== 0) continue; // only combat spots (mode 0); other modes are lifeskill/sea
    const mt = g.meta[sid];
    const noScroll = !!sp?.specials.includes("no-scroll");
    const trashF = noScroll ? 1 : amountFactor(buffs.amount, mt?.dropRatios);
    const rateF = noScroll ? 1 : rateFactor(buffs.rate);
    let silver = 0, trashHr = 0, baseTrashHr = 0;
    const items: RowItem[] = [];
    const drops = /dehkia/i.test(c.name) && !c.drops.some((d) => d.key === DEHKIA_LIGHT)
      ? [...c.drops, { key: DEHKIA_LIGHT, id: 820905, name: "Dehkia's Light", trash: false, rate: 60 }] // lantern fuel Garmoth adds to every Dehkia spot
      : c.drops;
    for (const d of drops) {
      const info = g.drops[d.key];
      const trash = d.trash || !!info?.trash;
      const [p0, tx] = prices?.[d.key] ?? [info?.price ?? (d.key === DEHKIA_LIGHT ? -250000 : 0), !!info?.tax];
      const price = p0 || 0, taxed = tx && !trash;
      const rate = d.key === DEHKIA_LIGHT ? d.rate : d.rate * (trash ? trashF : rateF);
      const value = rate * price * (taxed ? keep : 1);
      silver += value;
      if (trash && !trashHr) { trashHr = rate; baseTrashHr = d.rate; }
      items.push({ key: d.key, id: d.id, name: d.name || info?.name || d.key, rate, baseRate: d.rate, price, taxed, value, trash, img: info?.img ?? null });
    }
    items.sort((a, b) => b.value - a.value);
    rows.push({
      id: c.spotId, name: c.name || sp?.name || sid, zone: titleCase(sp?.zone ?? ""), category: mt?.category ?? "", catColor: mt?.color ?? "", catSort: mt?.sort ?? 9,
      ap: sp?.ap ?? null, dp: sp?.dp ?? null, cap: sp?.cap ?? null, totalAp: sp?.totalAp ?? null, totalDp: sp?.totalDp ?? null, players: sp?.players ?? null, cc: sp?.cc ?? [], mobType: sp?.mobType ?? "", specials: sp?.specials ?? [],
      marni: mt?.marni ?? "", noteTitle: mt?.noteTitle ?? "", noteBody: mt?.noteBody ?? "", highTrash: mt?.highTrash ?? null, topTrash: mt?.topTrash ?? null,
      trashHr, baseTrashHr, silverHr: silver, sessions: c.sessions, hours: c.minutes / 60, start: c.start, end: c.end, items, icon: sp?.icon ?? null,
      iconImg: (sp?.icon ? g.drops[`${sp.icon}_0`]?.img : null) ?? items.find((i) => i.trash)?.img ?? null,
      url: `${SITE}/grind-tracker/best-grind-spots/${sid}`,
    });
  }
  return rows.sort((a, b) => b.silverHr - a.silverHr);
}
export const isDead = (r: Pick<SpotRow, "category" | "name">) => r.category === "Dead" || r.name.startsWith("(OLD)");
/** Garmoth's total AP range (needed – cap) and total DP of a spot, e.g. "Total AP 888–1,130 · DP 440"; null when Garmoth has none. */
export function totalApText(r: Pick<SpotRow, "totalAp" | "cap" | "totalDp">): string | null {
  const int = (n: number) => n.toLocaleString("en-US");
  const ap = r.totalAp && r.cap ? `Total AP ${int(r.totalAp)}–${int(r.cap)}` : r.cap ? `Total AP cap ${int(r.cap)}` : r.totalAp ? `Total AP ${int(r.totalAp)}+` : null;
  return ap ? ap + (r.totalDp ? ` · DP ${int(r.totalDp)}` : "") : r.totalDp ? `Total DP ${int(r.totalDp)}` : null;
}

// ------------------------------------------------------------------ insights
export const CC_NAMES: Record<string, string> = {
  knockdown: "Knockdown", bound: "Bound", stiff: "Stiffness", stun: "Stun", freeze: "Freeze", knockback: "Knockback", float: "Floating", grapple: "Grapple", airborne: "Air",
};
export const SPECIAL_NAMES: Record<string, string> = {
  "marni-realm": "Marni's Realm", "tower-spot": "Tower spot", ring: "Ring drops", exp: "Good EXP", party: "Party spot", night: "Night only", mount: "Mount spot", compass: "Compass",
};
const DANGER = /danger|deadly|one.?shot|hard|punish|die|death|tank/i;

export type FitStatus = "unknown" | "over" | "ready" | "close" | "under";
export type Tone = "good" | "bad" | "warn" | "info" | "gold" | undefined;
export interface Fit { status: FitStatus; label: string; badge: string; tone: Tone; score: number; dap: number; ddp: number }
export const FIT_BADGE: Record<FitStatus, string> = { unknown: "", over: "Overgeared", ready: "Ready", close: "Almost", under: "Too hard" };

/** How the player's AP/DP compare with the spot's recommendation (thresholds from the Python companion). */
export function fit(row: Pick<SpotRow, "ap" | "dp">, ap: number | null, dp: number | null): Fit {
  if (!ap || !row.ap) return { status: "unknown", label: "Add your gear to see fit", badge: "", tone: undefined, score: 0, dap: 0, ddp: 0 };
  const dap = ap - row.ap;
  const ddp = dp && row.dp ? dp - row.dp : 0;
  let status: FitStatus, label: string, tone: Tone;
  const dpTxt = ddp < 0 ? `, ${ddp} DP` : "";
  if (dap >= 25 && ddp >= -10) { status = "over"; label = `Overgeared (+${dap} AP)`; tone = "info"; }
  else if (dap >= 0 && ddp >= -15) { status = "ready"; label = "Ready" + (dap ? ` (+${dap} AP)` : ""); tone = "good"; }
  else if (dap >= -15 && ddp >= -30) { status = "close"; label = `Almost (${dap} AP${dpTxt})`; tone = "warn"; }
  else { status = "under"; label = `Underpowered (${dap} AP${dpTxt})`; tone = "bad"; }
  // 0..1: 1 = just right, lower when far under, slightly lower when far over
  const score = dap >= 0 && dap <= 25 ? 1 : dap < 0 ? Math.max(0, 1 + dap / 60) : Math.max(0.5, 1 - (dap - 25) / 120);
  return { status, label, badge: FIT_BADGE[status], tone, score, dap, ddp };
}

export function lootProfile(row: Pick<SpotRow, "silverHr" | "items">) {
  const total = row.silverHr || 0;
  const trashV = row.items.filter((i) => i.trash).reduce((a, i) => a + i.value, 0);
  const share = total ? trashV / total : 0;
  const label = share >= 0.75 ? "Steady: most silver is guaranteed trash loot" : share >= 0.45 ? "Mixed: trash plus valuable drops" : "Swingy: income depends on rare drops";
  const topRares = row.items.filter((i) => !i.trash).sort((a, b) => b.value - a.value).slice(0, 3);
  return { trashShare: share, label, topRares };
}

export function crowd(row: Pick<SpotRow, "sessions" | "start" | "end">): { label: string; tone: Tone } {
  const a = Date.parse(row.start), b = Date.parse(row.end);
  const weeks = Number.isFinite(a) && Number.isFinite(b) ? Math.max(1, (b - a) / (7 * 86400_000)) : 1;
  const perWeek = (row.sessions || 0) / weeks;
  if (perWeek >= 2500) return { label: "Very popular", tone: "warn" };
  if (perWeek >= 600) return { label: "Popular", tone: undefined };
  if (perWeek >= 80) return { label: "Quiet", tone: "good" };
  return { label: "Rarely grinded", tone: "info" };
}

export function risk(row: Pick<SpotRow, "cc" | "noteTitle" | "noteBody">): { label: string; tone: Tone } {
  const hard = row.cc.filter((c) => ["stun", "freeze", "grapple", "bound", "knockdown"].includes(c)).length;
  if (DANGER.test(`${row.noteTitle} ${row.noteBody}`) || hard >= 3) return { label: "High risk", tone: "bad" };
  if (hard >= 2) return { label: "Moderate risk", tone: "warn" };
  return { label: "Low risk", tone: "good" };
}

/** "What to expect" lines, built only from Garmoth's spot data and notes. */
export function mechanics(row: SpotRow): string[] {
  const out: string[] = [];
  if (row.cc.length) out.push(`Mobs use ${row.cc.map((c) => CC_NAMES[c] ?? titleCase(c)).join(", ")}: bring CC resistance or play around it`);
  if (row.mobType && row.mobType !== "normal") out.push(`${titleCase(row.mobType)} monsters` + (["edania", "kamasylvia", "demihuman", "demi"].includes(row.mobType) ? " (the matching species AP bonus helps)" : ""));
  if (row.marni === "same") out.push("Also available in Marni's Realm with the same mobs");
  else if (row.marni === "viable_worse") out.push("Marni's Realm version works but earns less");
  if (row.players && row.players !== "1") out.push(`Party size: ${row.players}`);
  if (row.noteBody) out.push(row.noteTitle ? `${row.noteTitle}: ${row.noteBody}` : row.noteBody);
  return out;
}
export const tags = (row: Pick<SpotRow, "specials">) => row.specials.filter((s) => s !== "marni-realm").map((s) => SPECIAL_NAMES[s] ?? titleCase(s.replace(/-/g, " ")));

export type SortKey = "fit" | "silver" | "trash" | "ap" | "pop";
export function sortRows(rows: { row: SpotRow; fit: Fit }[], key: SortKey, hasGear: boolean) {
  const r = [...rows];
  if (key === "fit" && hasGear) r.sort((a, b) => Number(!["ready", "over"].includes(a.fit.status)) - Number(!["ready", "over"].includes(b.fit.status)) || b.row.silverHr * (0.3 + b.fit.score) - a.row.silverHr * (0.3 + a.fit.score));
  else if (key === "trash") r.sort((a, b) => b.row.trashHr - a.row.trashHr);
  else if (key === "ap") r.sort((a, b) => (a.row.ap ?? 999) - (b.row.ap ?? 999) || b.row.silverHr - a.row.silverHr);
  else if (key === "pop") r.sort((a, b) => b.row.sessions - a.row.sessions);
  else r.sort((a, b) => b.row.silverHr - a.row.silverHr);
  return r;
}

/** Best spots the player is ready for, by silver/hr (dead spots excluded). */
export function picksFor(rows: SpotRow[], ap: number | null, dp: number | null, n = 4): { row: SpotRow; fit: Fit }[] {
  if (!ap) return [];
  return rows.filter((r) => !isDead(r)).map((row) => ({ row, fit: fit(row, ap, dp) }))
    .filter((x) => x.fit.status === "ready" || x.fit.status === "over").sort((a, b) => b.row.silverHr - a.row.silverHr).slice(0, n);
}

// ------------------------------------------------------------------ personal sessions
export interface Running { spotId: number; startedAt: number; pausedAt: number | null; pausedMs: number }
/** Elapsed active time; derived from timestamps so it survives page switches and app restarts. */
export function elapsed(r: Running | null, now = Date.now()): number {
  if (!r) return 0;
  return Math.max(0, (r.pausedAt ?? now) - r.startedAt - r.pausedMs);
}
export const pause = (r: Running, now = Date.now()): Running => (r.pausedAt ? r : { ...r, pausedAt: now });
export const resume = (r: Running, now = Date.now()): Running => (r.pausedAt ? { ...r, pausedMs: r.pausedMs + (now - r.pausedAt), pausedAt: null } : r);

/** Silver of the entered loot: each count × price, taxed items × kept share. */
export function lootSilver(counts: Record<string, number>, priceOf: (key: string) => { price: number; taxed: boolean }, keep: number): number {
  let s = 0;
  for (const [k, n] of Object.entries(counts)) {
    if (!n) continue;
    const p = priceOf(k);
    s += n * p.price * (p.taxed ? keep : 1);
  }
  return s;
}
export const perHour = (silver: number, ms: number) => (ms > 60_000 ? silver / (ms / 3600_000) : 0);

export interface HistoryEntry { id: string; at: number; spotId: number; spotName: string; ms: number; silver: number; counts: Record<string, number>; agris: boolean; lootScroll: boolean; note: string }
/** Your average silver/hr per spot (time-weighted) next to Garmoth's community figure. */
export function perSpotAverages(h: HistoryEntry[], community: Map<number, number>): { spotId: number; name: string; mine: number; community: number | null; sessions: number; hours: number }[] {
  const by = new Map<number, { name: string; silver: number; ms: number; n: number }>();
  for (const e of h) {
    const x = by.get(e.spotId) ?? { name: e.spotName, silver: 0, ms: 0, n: 0 };
    x.silver += e.silver; x.ms += e.ms; x.n++;
    by.set(e.spotId, x);
  }
  return [...by.entries()].map(([spotId, x]) => ({ spotId, name: x.name, mine: perHour(x.silver, x.ms), community: community.get(spotId) ?? null, sessions: x.n, hours: x.ms / 3600_000 }))
    .sort((a, b) => b.mine - a.mine);
}

// ------------------------------------------------------------------ related Garmoth guides
const STOP = new Set(["ruins", "temple", "castle", "forest", "habitat", "upper", "lower", "zone", "camp", "base", "night", "valley", "the", "cave", "great", "land", "dark", "lands", "area", "settlement", "sanctuary"]);
/**
 * Guides whose title/slug shares distinctive words with the spot name (2 words when the name has several, so
 * "Dark Energy Floodlands" doesn't pull in every "dark" guide). Port of garmoth.py related_guides.
 */
export function relatedGuides<G extends { slug: string; title: string; category: string }>(spotName: string, guides: G[]): G[] {
  let words = new Set((spotName.toLowerCase().replace(/'s/g, "").match(/[a-z]{5,}/g) ?? []).filter((w) => !STOP.has(w)));
  const tag = spotName.match(/\[([^\]]+)\]/);
  if (tag) words = new Set([tag[1].split(" ")[0].toLowerCase()]);
  const need = words.size <= 1 ? 1 : 2;
  const base = spotName.replace(/\s*[[(].*?[\])]\s*/g, " ").trim().toLowerCase().replace(/'/g, "");
  const slug = base.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const out: G[] = [];
  for (const g of guides) {
    if (["Gear Upgrade", "Journals", "Garmoth Related"].includes(g.category)) continue;
    if (/outfit|horse|event|mount|furniture|lantern/i.test(`${g.slug} ${g.title}`)) continue;
    const hay = `${g.slug} ${g.title}`.toLowerCase();
    const hits = [...words].filter((w) => hay.includes(w)).length;
    if ((slug.length >= 6 && g.slug.includes(slug)) || (words.size && hits >= need)) out.push(g);
  }
  return out.slice(0, 8);
}
