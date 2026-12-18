// Offline snapshot of Garmoth's grind-spot data: every spot, the community "collective" hourly drop rates,
// spot notes/categories and the drop list with prices. Live data replaces it in the app (ttl 12 h).
// Usage: node scripts/extract-grind.mjs  → src/data/grind-spots.json
// curl is used on purpose: Garmoth's Cloudflare rejects Node's TLS fingerprint.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { trimGrind } from "../src/features/grind/logic.ts";

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const get = (u) => execFileSync("curl", ["-sfL", "--compressed", "-A", UA, u], { maxBuffer: 64 << 20 }).toString();

// Nuxt 3 __NUXT_DATA__ (devalue) reviver — same as src/services/garmoth/core.ts reviveNuxt
const WRAP = new Set(["Reactive", "ShallowReactive", "Ref", "ShallowRef", "EmptyRef", "EmptyShallowRef", "Set", "Map", "Date", "NuxtError", "Island"]);
function revive(payload) {
  const memo = new Map();
  const r = (i) => {
    if (i < 0) return null;
    if (memo.has(i)) return memo.get(i);
    const v = payload[i];
    let out;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const o = {}; memo.set(i, o);
      for (const [k, x] of Object.entries(v)) o[k] = typeof x === "number" ? r(x) : x;
      out = o;
    } else if (Array.isArray(v)) {
      if (v.length && typeof v[0] === "string" && WRAP.has(v[0])) {
        if (v[0] === "EmptyRef" || v[0] === "EmptyShallowRef") { try { out = JSON.parse(v[1]); } catch { out = null; } }
        else if (v[0] === "Date") out = v[1];
        else if (v[0] === "Set") out = v.slice(1).map((x) => r(x));
        else if (v.length > 1 && typeof v[1] === "number") out = r(v[1]);
        else out = null;
      } else { const a = []; memo.set(i, a); for (const x of v) a.push(typeof x === "number" ? r(x) : x); out = a; }
    } else out = v;
    memo.set(i, out);
    return out;
  };
  return r(0);
}

const url = "https://garmoth.com/grind-tracker/best-grind-spots/218";
const html = get(url);
const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
if (!m) throw new Error("no Nuxt payload on the grind page");
const data = trimGrind(revive(JSON.parse(m[1])), url);
fs.writeFileSync("src/data/grind-spots.json", JSON.stringify(data));
console.log(`grind-spots.json: ${Object.keys(data.spots).length} spots, ${data.collectives.length} collectives, ${Object.keys(data.drops).length} drops, ${Object.keys(data.meta).length} notes`);
