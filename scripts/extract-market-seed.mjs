// Builds src/data/market-seed.json: a real snapshot (EU) of the default watchlist from arsha.io,
// used as the offline fallback so every market table/chart works on first launch without network.
// Run: node scripts/extract-market-seed.mjs
import fs from "node:fs";

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
const ARSHA = "https://api.arsha.io";
const { DEFAULT_WATCH } = await import("../src/data/watchlist-defaults.mjs");
const ids = [...new Set(Object.values(DEFAULT_WATCH).flat().map((w) => w.id))];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(ARSHA + path, { headers: { "User-Agent": UA } });
    if (r.ok) return r.json();
    await sleep(1500);
  }
  throw new Error("failed " + path);
}
const asList = (x) => (Array.isArray(x) ? x : [x]);

const quotes = {};
for (let k = 0; k < ids.length; k += 30) {
  const chunk = ids.slice(k, k + 30);
  const d = await get(`/v2/eu/GetWorldMarketSubList?id=${chunk.join(",")}&lang=en`);
  if (chunk.length === 1) quotes[chunk[0]] = asList(d);
  else for (const e of asList(d)) for (const b of asList(e)) (quotes[b.id] ??= []).push(b);
  await sleep(300);
}
const history = {};
for (const id of ids) {
  const d = await get(`/v2/eu/GetMarketPriceInfo?id=${id}&sid=0&lang=en`);
  const h = (Array.isArray(d) ? d[0] : d)?.history ?? {};
  history[`${id}:0`] = Object.entries(h).map(([t, p]) => ({ t: Number(t), price: Number(p) })).sort((a, b) => a.t - b.t);
  await sleep(250);
}
const db = await get(`/util/db?name=all&lang=en`);
const items = {};
for (const it of db) if (ids.includes(it.id)) items[it.id] = { id: it.id, name: it.name, grade: it.grade ?? 0 };
const missing = ids.filter((i) => !quotes[i]);
fs.writeFileSync("src/data/market-seed.json", JSON.stringify({ source: "arsha.io (EU)", takenAt: new Date().toISOString(), items, quotes, history }));
console.log(`seed: ${Object.keys(quotes).length} quotes, ${Object.keys(history).length} histories, ${Object.keys(items).length} names; missing quotes: ${missing.join(",") || "none"}`);
