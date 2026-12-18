// Headless check of every page: starts Vite, opens each route in Chromium, saves a PNG and fails on console errors.
// Usage: node scripts/shots.mjs [--pages=market,bosses] [--size=1440x900] [--seed=fixtures/profile.json] [--out=shots] [--wait=4000]
//   [--params_<page>=a=1&b=2] [--click_<page>=Button text]  (click shot saved as NN_<page>_click.png)
import { createServer } from "vite";
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const s = a.replace(/^--/, ""); const i = s.indexOf("="); return i < 0 ? [s, "1"] : [s.slice(0, i), s.slice(i + 1)]; }));
const ALL = ["dashboard", "character", "gear", "market", "bosses", "lifeskill", "grind", "classes", "mechanics", "settings"];
const pages = (args.pages ?? ALL.join(",")).split(",").filter(Boolean);
const [W, H] = (args.size ?? "1480x940").split("x").map(Number);
const out = path.resolve(args.out ?? "shots");
const waitMs = Number(args.wait ?? 4000);
fs.mkdirSync(out, { recursive: true });

const server = await createServer({ server: { port: 1421 + (process.pid % 400), strictPort: false }, logLevel: "error", cacheDir: path.resolve(`.cache/vite-shots-${process.pid}`) });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, "");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
if (args.seed) {
  const seed = JSON.parse(fs.readFileSync(args.seed, "utf8"));
  await ctx.addInitScript((data) => {
    if (sessionStorage.getItem("__seeded")) return;
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    sessionStorage.setItem("__seeded", "1");
  }, seed.data ?? seed);
}
const page = await ctx.newPage();
const problems = [];
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") problems.push(`[${m.type()}] ${m.text()}`);
});
page.on("pageerror", (e) => problems.push(`[pageerror] ${e.message}`));
if (args.http) page.on("response", (r) => { if (r.status() >= 400) console.log(`     [http ${r.status()}] ${decodeURIComponent(r.url()).slice(0, 300)}`); });

let failed = false;
for (const p of pages) {
  const before = problems.length;
  const sub = args[`params_${p}`] ? `?${args[`params_${p}`]}` : "";
  await page.goto(`${base}/#/${p}${sub}`);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(waitMs);
  const file = path.join(out, `${String(ALL.indexOf(p) + 1).padStart(2, "0")}_${p}.png`);
  await page.screenshot({ path: file, fullPage: args.full === "1" });
  if (args[`click_${p}`]) {
    await page.getByText(args[`click_${p}`], { exact: false }).first().click().catch((e) => problems.push(`[error] click: ${e.message}`));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: file.replace(/\.png$/, "_click.png") });
  }
  const own = problems.slice(before).filter((t) => !/Download the React DevTools/.test(t));
  console.log(`${own.length ? "WARN" : "ok  "} ${p.padEnd(10)} ${file}`);
  own.forEach((t) => console.log("     " + t.slice(0, 400)));
  if (own.some((t) => t.startsWith("[error]") || t.startsWith("[pageerror]"))) failed = true;
}
await browser.close();
await server.close();
fs.rmSync(path.resolve(`.cache/vite-shots-${process.pid}`), { recursive: true, force: true });
process.exit(failed ? 1 : 0);