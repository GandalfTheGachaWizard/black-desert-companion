// Extract the Character Planner's static Garmoth data into src/data/character.json:
//   - AP / DP / DR brackets (the /brackets page module)
//   - English stat labels for Garmoth's short stat keys (the en i18n chunk)
// Chunk file names change on every Garmoth deploy, so they are discovered from the live entry module; cached copies in
// $TMPDIR/bdoc/js are used when offline. Item, socket (reforge/lightstone) and consumable stats are fetched live by the app
// from api.garmoth.com (src/features/character/garmoth.ts), not snapshotted here.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const NUXT = "https://assets.garmoth.com/_static/_nuxt/";
const CACHE = path.join(process.env.TMPDIR ?? "/tmp", "bdoc/js");
const OUT = new URL("../src/data/character.json", import.meta.url);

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
const depsOf = (src) => {
  const m = src.match(/m\.f=\[([^\]]*)\]/);
  return m ? JSON.parse(`[${m[1]}]`).map((s) => s.replace(/^\.\//, "")) : [];
};

// 1) entry module from the live page
const html = await get("https://garmoth.com/brackets");
const entry = html.match(/_static\/_nuxt\/([A-Za-z0-9_-]+-[a-z0-9]+\.js)/)[1];
const entrySrc = await chunk(entry);
const entryDeps = depsOf(entrySrc);

// 2) brackets route → page chunk → its imports; the bracket table module exports `{ap:[...],dp:[...],dr:[...]}`
const route = entrySrc.match(/name:`brackets`,path:`\/brackets`,component:\(\)=>\w+\(\(\)=>import\(`\.\/([^`]+)`\)/)[1];
const page = await chunk(route);
const candidates = [...new Set([...page.matchAll(/from"\.\/([^"]+\.js)"/g)].map((m) => m[1]))];
let brackets = null, bracketChunk = null;
for (const c of candidates) {
  const s = await chunk(c);
  if (s.includes("__name:`BracketAp`")) {
    const dataMod = s.match(/import\{t as \w+\}from"\.\/([^"]+\.js)";[^]*?__name:`BracketAp`/);
    const name = dataMod?.[1] ?? [...s.matchAll(/from"\.\/([^"]+\.js)"/g)].map((m) => m[1]).find(Boolean);
    for (const d of [...new Set([name, ...[...s.matchAll(/from"\.\/([^"]+\.js)"/g)].map((m) => m[1])])]) {
      const ds = await chunk(d);
      if (/ap:\[\{low:/.test(ds)) {
        const code = ds.replace(/export\{(\w+) as t\};?\s*$/, "result=$1;");
        const ctx = { result: null };
        vm.runInNewContext(code, ctx);
        brackets = ctx.result;
        bracketChunk = d;
        break;
      }
    }
  }
  if (brackets) break;
}
if (!brackets) throw new Error("bracket table not found (Garmoth layout changed?)");

// 3) English stat labels: the i18n chunk that maps eaam → "Extra AP Against Monsters"
// The locale loader's `default:` branch imports the English messages (other languages are `case` branches).
let labels = "", labelChunk = entrySrc.match(/default:return\(await \w+\(async\(\)=>\{let\{default:e\}=await import\(`\.\/([^`]+)`\)/)?.[1] ?? null;
if (labelChunk) labels = await chunk(labelChunk);
if (!labels.includes("eaam:`")) throw new Error("English stat labels not found (Garmoth layout changed?)");
void entryDeps;
const KEYS = ["ap", "aap", "dp", "acc", "ev", "hev", "dr", "hdr", "hp", "hap", "eaam", "edth", "edtad", "edtd", "edtkm", "edtae", "edta", "edtas",
  "chr", "chrp", "as", "cs", "asp", "csp", "ms", "msp", "ar", "mdr", "dfm", "abad", "adad", "aaad", "asaed", "stam", "mpwpsp", "ssfr", "kbr", "kfr", "gr",
  "mlap", "rap", "map", "melacc", "ranacc", "magacc", "mldr", "radr", "madr", "meev", "raev", "maev", "wl", "lk", "dndpba", "dndpc", "hpr", "rch"];
const statLabels = {};
for (const k of KEYS) {
  const m = labels.match(new RegExp(`[,{]${k}:\`([^\`]*)\``));
  if (m) statLabels[k] = m[1];
}

const out = {
  source: "https://garmoth.com/brackets (bracket table) + Garmoth en i18n chunk (stat names)",
  takenAt: new Date().toISOString(),
  chunks: { entry, brackets: bracketChunk, labels: labelChunk },
  brackets,
  statLabels,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
console.log(`character.json: ap ${brackets.ap.length}, dp ${brackets.dp.length}, dr ${brackets.dr.length} brackets; ${Object.keys(statLabels).length} labels (${bracketChunk}, ${labelChunk})`);
