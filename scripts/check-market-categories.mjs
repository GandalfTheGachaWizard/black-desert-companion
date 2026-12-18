// Check src/data/market-categories.json against the live Central Market (arsha.io): every listed sub-category must
// return items, and no non-empty sub-category may be missing. Run before a release when Pearl Abyss adds a class or
// reshuffles the market: node scripts/check-market-categories.mjs [--region=eu]
import fs from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const region = args.region ?? "eu";
const { categories } = JSON.parse(fs.readFileSync(new URL("../src/data/market-categories.json", import.meta.url), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function count(main, sub) {
  await sleep(150); // arsha is a free community API: stay polite
  const r = await fetch(`https://api.arsha.io/v2/${region}/GetWorldMarketList?mainCategory=${main}&subCategory=${sub}&lang=en`);
  try { const d = await r.json(); return Array.isArray(d) ? { n: d.length, sample: d.slice(0, 3).map((x) => x.name) } : { n: 0 }; } catch { return { n: 0 }; }
}

let problems = 0;
for (const c of categories) {
  const max = Math.max(...c.sub.map((s) => s.id));
  for (const s of c.sub) {
    const { n } = await count(c.id, s.id);
    if (!n) { problems++; console.log(`EMPTY   ${c.id}/${s.id} ${c.name} › ${s.name}`); }
  }
  for (let id = 1; id <= max + 3; id++) {
    if (c.sub.some((s) => s.id === id)) continue;
    const { n, sample } = await count(c.id, id);
    if (n) { problems++; console.log(`MISSING ${c.id}/${id} ${c.name}: ${n} items, e.g. ${sample.join(" | ")}`); }
  }
  console.log(`ok      ${c.id} ${c.name} (${c.sub.length})`);
}
console.log(problems ? `${problems} problem(s): fix src/data/market-categories.json` : "all categories match the live market");
process.exit(problems ? 1 : 0);
