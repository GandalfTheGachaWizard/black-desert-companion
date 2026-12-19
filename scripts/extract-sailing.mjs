// Offline snapshot of BDO Workshop's (bdoworkshop.com) Carrack Resource Management data: every ship upgrade route
// (Caravel/Galleass → the four Carracks, Chiro's / Falasi's gear, Panokseon and its gear), the materials each step
// needs, where they come from (bartering, Crow Coins, daily/weekly sailing quests, Khan, fishing…) and their Crow
// Coin price. The data lives in the page's JS bundle as object literals; this evaluates just that slice.
// Usage: node scripts/extract-sailing.mjs   → src/data/sailing.json
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const SITE = "https://bdoworkshop.com";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const get = (url) => execFileSync("curl", ["-sfL", "--compressed", "-A", UA, url], { maxBuffer: 64 << 20 }).toString();

const html = get(`${SITE}/carrack-resource-management`);
const bundle = html.match(/https:\/\/bdoworkshop\.com\/build\/assets\/carrack_resource_management-[\w-]+\.js/)?.[0];
if (!bundle) throw new Error("carrack bundle not found on the page (site layout changed?)");
const js = get(bundle);
const start = js.indexOf('const t=Nr("sailing")');
const end = js.indexOf(",ue={bartering");
if (start < 0 || end < 0) throw new Error("data slice markers not found in the bundle (site code changed?): update the markers");
// Nr = i18n hook (identity here), ft = "is console region" (PC data wanted)
const data = new Function("Nr", "ft", `${js.slice(start, end)};return {Re,Gt,Ye};`)(() => (x) => x, () => false);

const SOURCE_LABEL = {
  bartering: "Bartering", crow_shop: "Crow Coins", daily_sailies: "Daily quest", weekly_sailies: "Weekly quest", khan_loot: "Khan",
  fishing: "Fishing", vendor: "NPC vendor", exploration_quest: "Exploration quest", node: "Node",
};
const resources = data.Re.map((r) => ({
  id: r.id, name: r.name, item: r.bdoId, sources: r.sources, notes: r.notes.filter(Boolean),
  ...(r.exchangeInfo && { exchange: r.exchangeInfo }),
  ...(r.crowCoins && { crow: r.crowCoins }),
  ...(r.dailyQuestAmount && { daily: r.dailyQuestAmount }),
  ...(r.weeklyQuestAmount && { weekly: r.weeklyQuestAmount }),
  ...(r.requiresBarteringItemTier && { barterTier: r.requiresBarteringItemTier, barterYield: r.barteringExchangeYield ?? 1, barterLimit: r.barteringResetLimit ?? null }),
}));
const ids = new Set(resources.map((r) => r.id));
const ships = Object.entries(data.Ye).map(([id, s]) => ({
  id, name: data.Gt[id] ?? id, base: s.baseShip ?? null,
  sections: s.sections.map((x) => ({ label: x.label, ...(x.bdoId && { item: x.bdoId }), needs: x.entries.map((e) => { if (!ids.has(e.resourceId)) throw new Error(`unknown resource ${e.resourceId}`); return [e.resourceId, e.required]; }) })),
}));
const out = { source: "BDO Workshop (bdoworkshop.com): Carrack Resource Management", takenAt: new Date().toISOString(), sourceLabels: SOURCE_LABEL, ships, resources };
fs.writeFileSync(new URL("../src/data/sailing.json", import.meta.url), JSON.stringify(out) + "\n");
console.log(`sailing.json: ${ships.length} upgrade routes, ${resources.length} materials`);
