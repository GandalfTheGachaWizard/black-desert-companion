// Snapshot of Garmoth's world-boss schedule (table + region offsets) from the boss-timer entry bundle.
// Usage: node scripts/extract-bosses.mjs  → src/data/bosses-schedule.json
// curl is used on purpose: Garmoth's Cloudflare rejects Node's TLS fingerprint.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import vm from "node:vm";

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const get = (u) => execFileSync("curl", ["-sfL", "--compressed", "-A", UA, u], { maxBuffer: 64 << 20 }).toString();

function balanced(t, i) {
  const open = t[i], close = open === "{" ? "}" : "]";
  let depth = 0, q = null;
  for (let k = i; k < t.length; k++) {
    const c = t[k];
    if (q) { if (c === "\\") k++; else if (c === q) q = null; continue; }
    if (c === "`" || c === "'" || c === '"') q = c;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return t.slice(i, k + 1);
  }
  throw new Error("unbalanced");
}
const lit = (s) => vm.runInNewContext(`(${s})`);

const page = get("https://garmoth.com/boss-timer");
const src = page.match(/<script type="module" src="([^"]+)"/)?.[1];
if (!src) throw new Error("entry script not found");
const js = get(new URL(src, "https://garmoth.com").href);
const i = js.indexOf("{eu:{mon:[");
const mo = js.match(/\{eu:-?\d+,[^{}]*console_eu:-?\d+[^{}]*\}/);
if (i < 0 || !mo) throw new Error("schedule table / offsets not found");
const out = { source: "https://garmoth.com/boss-timer", takenAt: new Date().toISOString(), entry: src, tables: lit(balanced(js, i)), offsets: lit(mo[0]) };
fs.writeFileSync("src/data/bosses-schedule.json", JSON.stringify(out, null, 1));
console.log(`bosses-schedule.json: ${Object.keys(out.tables).length} regions, offsets ${JSON.stringify(out.offsets)}`);
