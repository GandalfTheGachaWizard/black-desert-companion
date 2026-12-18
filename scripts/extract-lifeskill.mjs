// Offline snapshot of BDO Workshop's (bdoworkshop.com) life-skill data: every cooking / alchemy / processing recipe
// with its yield tables, mastery tables, mass-processing batches, crafting treasures, side-proc exchanges, vendor
// prices and a sales-per-day snapshot; the gathering calculator (types, drop rates, rotations) and the Royal Workshop.
// Market prices are NOT taken from here: the app prices everything with its own Marketplace Tracker (arsha.io).
// Polite: one request at a time with a pause, raw responses cached in .cache/bdw so re-runs are resumable.
// Usage: node scripts/extract-lifeskill.mjs [--delay=400] [--refresh] [--offline (cached responses only)]   → src/data/lifeskill.json
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const s = a.replace(/^--/, ""); const i = s.indexOf("="); return i < 0 ? [s, "1"] : [s.slice(0, i), s.slice(i + 1)]; }));
const SITE = "https://bdoworkshop.com";
const CACHE = ".cache/bdw";
const DELAY = Number(args.delay ?? 400);
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
fs.mkdirSync(CACHE, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function page(path) {
  const f = `${CACHE}/page-${path.replace(/\W+/g, "_")}.json`;
  if (fs.existsSync(f) && !args.refresh) return JSON.parse(fs.readFileSync(f, "utf8"));
  const html = execFileSync("curl", ["-sfL", "--compressed", "-A", UA, SITE + path], { maxBuffer: 256 << 20 }).toString();
  const m = html.match(/data-page="([^"]*)"/);
  if (!m) throw new Error(`no Inertia page payload on ${path}`);
  const d = JSON.parse(unescape(m[1]));
  fs.writeFileSync(f, JSON.stringify(d));
  return d;
}
let version = null;
async function inertia(path) {
  const f = `${CACHE}/x-${path.replace(/\W+/g, "_")}.json`;
  if (fs.existsSync(f) && !args.refresh) return JSON.parse(fs.readFileSync(f, "utf8"));
  if (args.offline) throw new Error("not cached (--offline)");
  await sleep(DELAY);
  const body = execFileSync("curl", ["-sfL", "--compressed", "-A", UA, "-H", "X-Inertia: true", "-H", `X-Inertia-Version: ${version}`, "-H", "X-Requested-With: XMLHttpRequest", SITE + path], { maxBuffer: 64 << 20 }).toString();
  const d = JSON.parse(body);
  fs.writeFileSync(f, JSON.stringify(d.props ? { props: d.props } : d));
  return d;
}

// ------------------------------------------------------------------ crafting
const cw = page("/crafting-workshop");
version = cw.version;
const SOURCES = ["cooking", "alchemy", "processing"];
const products = cw.props.products.filter((p) => SOURCES.includes(p.source));
const items = {}; // id → [name, grade, icon]
const addItem = (i) => { if (i?.bdo_id && !items[i.bdo_id]) items[i.bdo_id] = [i.name, i.grade ?? 0, (i.icon ?? "").replace(/^\/images\//, "")]; };
for (const i of Object.values(cw.props.pickerItems)) addItem(i);

const recipes = {}, vendor = {}, fallback = {}, weights = {}, sales = {}, blue = {}, side = {};
let statics = null;
const todo = products.flatMap((p) => p.ids.map((id) => ({ id, source: p.source })));
let done = 0, fetched = 0;
for (const { id } of todo) {
  done++;
  if (recipes[id]) continue; // came along as a sub-recipe of an earlier plan
  let d;
  try { d = await inertia(`/crafting-workshop/plan/${id}`); fetched++; } catch (e) { if (!args.offline) console.log(`  ! plan ${id}: ${e.message}`); continue; }
  const p = d.props;
  statics ??= { utensils: p.utensils, masteryData: p.masteryData, massProcess: p.massProcess, massTimeFactor: p.massTimeFactor, craftTreasures: p.craftTreasures };
  for (const [pid, r] of Object.entries(p.recipes ?? {})) {
    if (!SOURCES.includes(r.source) || recipes[pid]) continue;
    recipes[pid] = {
      s: r.source, d: r.detail ?? "", sec: r.craft_seconds ?? null, q: r.product_qty ?? 1, y: r.yield ?? 1,
      ing: r.ingredients.map((g) => ({ id: g.bdo_id, q: g.qty, g: g.group_name ?? undefined, alt: g.alternatives?.length > 1 ? g.alternatives.map((a) => [a.bdo_id, a.qty]) : undefined })),
      yl: (r.yields ?? []).map((y) => ({ sk: y.level_skill ?? undefined, min: y.level_min ?? null, max: y.level_max ?? null, l: y.lines.map((l) => [l.role, l.bdo_id, l.chance, l.qty_min, l.qty_max]) })),
    };
  }
  for (const i of Object.values(p.items ?? {})) addItem(i);
  Object.assign(vendor, p.vendorPrices ?? {}); Object.assign(fallback, p.fallbackPrices ?? {}); Object.assign(weights, p.weights ?? {});
  Object.assign(sales, p.salesPerDay ?? {}); Object.assign(blue, p.blueProcs ?? {}); Object.assign(side, p.sideExchanges ?? {});
  if (fetched % 25 === 0) console.log(`[${done}/${todo.length}] ${Object.keys(recipes).length} recipes (${fetched} requests)`);
}
console.log(`crafting: ${Object.keys(recipes).length} recipes from ${fetched} requests`);

// ------------------------------------------------------------------ gathering
const gc = page("/gathering-calculator").props;
const gathering = {
  categories: gc.gatheringCategories.map((c) => ({ id: c.id, name: c.name, kind: c.kind, sort: c.sort_order })),
  types: gc.gatheringTypes.map((t) => ({
    id: t.id, name: t.name, category: t.gathering_category_id, hasAfuaru: !!t.has_afuaru, agrisPerGather: t.agris_per_gather ?? 0,
    afuaruRate: t.afuaru_spawn_rate ?? 0, afuaruAvg: t.afuaru_avg_items ?? 0, afuaruItems: t.afuaru_item_avgs ?? null,
    chestRate: t.chest_spawn_rate ?? 0, chestItems: t.chest_item_avgs ?? null, feverRate: t.fever_time_spawn_rate ?? 0, feverItems: t.fever_time_item_avgs ?? null,
  })),
  itemTypes: gc.gatheringItemTypes.map((i) => {
    addItem({ bdo_id: i.bdo_item?.bdo_id, name: i.bdo_item?.name, grade: 0, icon: i.bdo_item?.icon });
    return {
      id: i.id, item: i.bdo_item?.bdo_id ?? null, type: i.item_type ?? 0, minigame: !!i.procs_with_minigame, hedgehog: !!i.procs_with_hedgehog,
      multi: Number(i.multi_drop_factor ?? 1), agris: !!i.affected_by_agris, primary: !!i.is_primary, vendorOnly: i.only_vendor_price ?? null,
    };
  }),
  droprates: gc.droprates.map((r) => ({ id: r.id, itemType: r.gathering_item_type_id, type: r.gathering_type_id, rate: Number(r.droprate), amount: Number(r.dropamount), min: r.drop_min == null ? null : Number(r.drop_min), max: r.drop_max == null ? null : Number(r.drop_max) })),
  rotations: gc.rotations.map((r) => ({ id: r.id, name: r.name, video: r.rotation_video ?? null, type: r.gathering_type_id, gph: Number(r.avg_gathers_per_hour ?? 0), sessions: r.session_count ?? 0, hours: Number(r.total_hours ?? 0), ratios: r.type_ratios ?? null, primary: r.primary_item_ratios ?? null })),
};
console.log(`gathering: ${gathering.types.length} types, ${gathering.rotations.length} rotations, ${gathering.droprates.length} drop rates`);

// ------------------------------------------------------------------ royal workshop
const rw = page("/royal-workshop").props;
const royal = {
  workshops: rw.catalogue.workshops, trade: rw.trade?.constants ?? null,
  recipes: rw.catalogue.recipes.map((r) => ({ id: r.id, workshop: r.workshop, room: r.room, product: r.product, hours: r.hours, sale: r.sale, materials: r.materials })),
  nonMarket: Object.entries(rw.catalogue.items ?? {}).filter(([, i]) => i.market === false).map(([id]) => +id), // materials you can only gather/make yourself
};
for (const [id, i] of Object.entries(rw.catalogue.items ?? {})) addItem({ bdo_id: +id, ...i });
console.log(`royal workshop: ${royal.recipes.length} recipes`);

// keep only items something refers to
const used = new Set();
for (const [pid, r] of Object.entries(recipes)) { used.add(+pid); for (const g of r.ing) { used.add(g.id); for (const [a] of g.alt ?? []) used.add(a); } for (const y of r.yl) for (const l of y.l) used.add(l[1]); }
for (const i of gathering.itemTypes) if (i.item) used.add(i.item);
for (const r of royal.recipes) { used.add(r.product); for (const m of r.materials) used.add(m.id); }
for (const t of statics?.craftTreasures ?? []) used.add(t.bdo_id);
for (const ex of Object.values(side)) for (const e of ex) for (const it of e.items) used.add(it.bdo_id);
for (const k of Object.keys(side)) used.add(+k);
const itemsOut = Object.fromEntries(Object.entries(items).filter(([k]) => used.has(+k)));
const pick = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => used.has(+k)));

const out = {
  source: "BDO Workshop (bdoworkshop.com): crafting workshop, gathering calculator, royal workshop", takenAt: new Date().toISOString(),
  recipes, items: itemsOut, vendor: pick(vendor), fallback: pick(fallback), weights: pick(weights), salesPerDay: pick(sales), blueProcs: blue, sideExchanges: side,
  utensils: statics?.utensils ?? {}, mastery: statics?.masteryData ?? {}, massProcess: statics?.massProcess ?? [], massTimeFactor: statics?.massTimeFactor ?? 10,
  treasures: (statics?.craftTreasures ?? []).map((t) => ({ skill: t.skill, id: t.bdo_id, npc: t.npc_sell, rate: t.rate, recipes: t.recipes })),
  gathering, royal,
};
fs.writeFileSync("src/data/lifeskill.json", JSON.stringify(out));
console.log(`lifeskill.json: ${Object.keys(recipes).length} recipes, ${Object.keys(itemsOut).length} items, ${(fs.statSync("src/data/lifeskill.json").size / 1024).toFixed(0)} KB`);