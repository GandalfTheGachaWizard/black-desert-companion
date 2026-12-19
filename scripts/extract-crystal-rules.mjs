// Garmoth's crystal preset rules, as its own crystal editor applies them: which slots exist, which crystal groups
// a slot takes, and how many crystals of one group a preset may hold (e.g. 2 Hystria, 6 Kharazad, unlimited Hoom).
// They live in the JS bundle of garmoth.com (the crystal store, which also defines apiBase `/crystals/builds`).
// Usage: node scripts/extract-crystal-rules.mjs  → src/data/crystal-rules.json
// curl is used on purpose: Garmoth's Cloudflare rejects Node's TLS fingerprint.
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const get = (u) => execFileSync("curl", ["-sfL", "--compressed", "-A", UA, u], { maxBuffer: 64 << 20 }).toString();
// The crystal store is a lazy chunk of Garmoth's site bundle; the grind spot page preloads it. Follow chunk imports
// from there (breadth-first) so a renamed chunk is still found.
const page = "https://garmoth.com/grind-tracker/best-grind-spots/218";
const BASE = "https://assets.garmoth.com/_static/_nuxt/";
const queue = [...new Set((get(page).match(/[A-Za-z0-9_-]+-[a-z0-9]+\.js/g) ?? []))];
const seen = new Set(queue);
let js = null, chunk = null;
for (let i = 0; i < queue.length && i < 400 && !js; i++) {
  const body = get(BASE + queue[i]);
  if (body.includes("apiBase:`/crystals/builds`")) { js = body; chunk = queue[i]; break; }
  for (const c of body.match(/[A-Za-z0-9_-]+-[a-z0-9]+\.js/g) ?? []) if (!seen.has(c)) { seen.add(c); queue.push(c); }
}
if (!js) throw new Error("crystal store not found in the bundle of " + page);

// slot list: the array literal used to filter a preset's slots, e.g. [1,2,…,17,30,…,35]
const slots = JSON.parse(js.match(/\[(1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17(?:,\d+)*)\]/)[0]);
// group limits: an object literal of `group: max` that contains both `kharazad:` and `"ancient-spirit":`
const lit = js.match(/\{unlimited:\d+[^{}]*?kharazad:\d+[^{}]*\}/)?.[0] ?? js.match(/\{[^{}]*"ancient-spirit":\d+[^{}]*kharazad:\d+[^{}]*\}/)?.[0];
if (!lit) throw new Error("group limits not found");
const limits = JSON.parse(lit.replace(/([{,])\s*([A-Za-z_$][\w$-]*)\s*:/g, '$1"$2":'));
// slot-specific groups: `r.value===15` → ancient-spirit, `[30,…,35].includes(r.value)` → kharazad (checked so a change is noticed)
if (!/===15\)\{if\(e\.group!==`ancient-spirit`\)/.test(js)) throw new Error("slot 15 rule changed");
if (!/\[30,31,32,33,34,35\]\.includes\([a-z]\.value\)\)\{if\(e\.group!==`kharazad`\)/.test(js)) throw new Error("Kharazad slot rule changed");

const out = {
  source: `${BASE}${chunk} (Garmoth crystal preset store)`,
  takenAt: new Date().toISOString(),
  slots,
  slotGroups: { 15: "ancient-spirit", 30: "kharazad", 31: "kharazad", 32: "kharazad", 33: "kharazad", 34: "kharazad", 35: "kharazad" },
  // groups that only fit their own slots, and groups never offered in a preset
  reservedGroups: ["ancient-spirit", "kharazad"],
  excludedGroups: ["none", "aos"],
  limits,
};
fs.writeFileSync("src/data/crystal-rules.json", JSON.stringify(out, null, 1) + "\n");
console.log(`crystal-rules.json: ${slots.length} slots, ${Object.keys(limits).length} group limits`);
