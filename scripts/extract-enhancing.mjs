// Extract Garmoth's enhancing data into src/data/enhancing.json (run: node scripts/extract-enhancing.mjs).
//   groups        enhancement tables per item group (chance per level, material, durability, pity, softcap)   ← enhancing store chunk
//   defaults      Garmoth's default material prices + material ids + stacking tables (Origin of Dark Hunger…)    ← cost-defaults chunk
//   caphras       caphras needed + stat gain per caphras level for TRI/TET/PEN item families                    ← caphras calculator data chunk
// Chunk names change on every Garmoth deploy: they are discovered from the live route table (entry module), and the
// cached copies in $TMPDIR/bdoc/js are used offline. Each module is evaluated in a sandbox (node:vm), no regex scraping of numbers.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const NUXT = "https://assets.garmoth.com/_static/_nuxt/";
const CACHE = path.join(process.env.TMPDIR ?? "/tmp", "bdoc/js");
const OUT = new URL("../src/data/enhancing.json", import.meta.url);

async function get(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}
async function chunk(name) {
  try {
    const t = await get(NUXT + name);
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(path.join(CACHE, name), t);
    return t;
  } catch (e) {
    const f = path.join(CACHE, name);
    if (fs.existsSync(f)) return fs.readFileSync(f, "utf8");
    throw e;
  }
}
const imports = (src) => [...new Set([...src.matchAll(/from"\.\/([^"]+\.js)"/g)].map((m) => m[1]))];
/** Evaluate an import-free ES module and return its exports by exported name. */
function evalModule(src) {
  const m = src.match(/export\{([^}]*)\};?\s*$/);
  if (!m) throw new Error("no export list");
  const pairs = m[1].split(",").map((p) => p.trim().split(/\s+as\s+/)).map(([a, b]) => [a, b ?? a]);
  const ctx = { __o: null };
  vm.runInNewContext(src.slice(0, m.index) + `;__o={${pairs.map(([a, b]) => `${JSON.stringify(b)}:${a}`).join(",")}};`, ctx);
  return ctx.__o;
}
async function routeChunk(entrySrc, name) {
  const m = entrySrc.match(new RegExp(`name:\`${name}\`,path:\`[^\`]*\`,component:\\(\\)=>\\w+\\(\\(\\)=>import\\(\`\\./([^\`]+)\`\\)`));
  if (!m) throw new Error(`route ${name} not found`);
  return m[1];
}
/** BFS over static imports of `start` until `test(src)` matches an import-free module. */
async function findModule(start, test, depth = 2) {
  let frontier = [start];
  const seen = new Set();
  for (let d = 0; d <= depth; d++) {
    const next = [];
    for (const c of frontier) {
      if (seen.has(c)) continue;
      seen.add(c);
      const s = await chunk(c).catch(() => "");
      if (!s) continue;
      if (test(s) && !/^import|;import\{/.test(s.slice(0, 2000))) return { name: c, src: s };
      next.push(...imports(s).filter((x) => !seen.has(x)));
    }
    frontier = next;
  }
  throw new Error(`module not found from ${start}`);
}

const html = await get("https://garmoth.com/enhancing-simulator");
const entry = html.match(/_static\/_nuxt\/([A-Za-z0-9_-]+-[a-z0-9]+\.js)/)[1];
const entrySrc = await chunk(entry);

// 1) enhancement groups: module with `levelGroup:` tables (exports groups object, level label lists, icon map)
const simPage = await routeChunk(entrySrc, "enhancing-simulator");
const groupsMod = await findModule(simPage, (s) => s.includes("levelGroup:`") && s.includes("softcap:"));
const gExp = evalModule(groupsMod.src);
const groups = Object.values(gExp).find((v) => v && typeof v === "object" && !Array.isArray(v) && Object.values(v).some((g) => g?.levelGroup));
const materialIcons = Object.values(gExp).find((v) => v && typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => x?.img));

// 2) default prices / material ids / stacking tables
const costsMod = await findModule(simPage, (s) => /cronStone:3e6|cronStone:\d/.test(s) && s.includes("memoryFragment"), 3)
  .catch(async () => findModule(await routeChunk(entrySrc, "failstack-optimizer").catch(() => simPage), (s) => s.includes("memoryFragment") && s.includes("stacks:"), 3));
const cExp = evalModule(costsMod.src);
const vals = Object.values(cExp);
const defaultPrices = vals.find((v) => v && typeof v === "object" && "cronStone" in v && typeof v.cronStone === "number");
const materialIds = vals.find((v) => v && typeof v === "object" && "blackstone" in v && typeof v.blackstone === "number" && "caphras" in v);
const stackTables = vals.find((v) => v && typeof v === "object" && Object.values(v).every((x) => Array.isArray(x?.stacks)));
const numbers = Object.entries(cExp).filter(([, v]) => typeof v === "number").map(([, v]) => v);

// 3) caphras tables (caphras calculator route → data module with {18|19|20: {family: {caphras[], stats[]}}})
const caphPage = await routeChunk(entrySrc, "caphras-calculator");
const caphMod = await findModule(caphPage, (s) => s.includes("caphras:[0,") && s.includes("stats:["), 1);
const caphras = Object.values(evalModule(caphMod.src))[0];

// English names for caphras families (i18n default locale chunk)
const enChunk = entrySrc.match(/default:return\(await \w+\(async\(\)=>\{let\{default:e\}=await import\(`\.\/([^`]+)`\)/)?.[1];
const en = enChunk ? await chunk(enChunk) : "";
const label = (k) => en.match(new RegExp(`[,{]${k}:\`([^\`]*)\``))?.[1] ?? k.replace(/_/g, " ");
const caphrasNames = {};
for (const lv of Object.values(caphras)) for (const k of Object.keys(lv)) caphrasNames[k] = label(k);

if (!groups || !defaultPrices || !materialIds || !stackTables || !caphras) throw new Error("extraction incomplete (Garmoth layout changed?)");
const out = {
  source: "https://garmoth.com/enhancing-simulator, /failstack-optimizer, /caphras-calculator (Garmoth JS modules)",
  takenAt: new Date().toISOString(),
  chunks: { entry, groups: groupsMod.name, costs: costsMod.name, caphras: caphMod.name, labels: enChunk ?? null },
  groups,
  materialIcons,
  defaultPrices,
  materialIds: { ...materialIds, cronStone: numbers.includes(16080) ? 16080 : null, memoryFragment: numbers.includes(44195) ? 44195 : null },
  stackTables,
  caphras,
  caphrasNames,
};
fs.writeFileSync(OUT, JSON.stringify(out) + "\n");
console.log(`enhancing.json: ${Object.keys(groups).length} groups, ${Object.keys(stackTables).length} stack tables, caphras levels ${Object.keys(caphras).join("/")} (${groupsMod.name}, ${costsMod.name}, ${caphMod.name})`);
