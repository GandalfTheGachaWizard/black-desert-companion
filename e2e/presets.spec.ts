import fs from "node:fs";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

/**
 * Crystal & consumable presets and saving them to a Garmoth account, offline: Garmoth's item tables come from real
 * fixtures, and its preset API (the routes garmoth.com's own editors use) is played by an in-memory fake.
 */
const read = (f: string) => JSON.parse(fs.readFileSync(new URL(`../scripts/fixtures/${f}`, import.meta.url), "utf8"));
const ITEMS = read("garmoth-items-subset.json");
const CRYSTALS = read("garmoth-crystals-subset.json").crystals;
const CONSUMABLES = Object.fromEntries((ITEMS.consumables as any[]).map((c) => [c.main_key, c]));
const TOKEN = "42|e2eTestTokenAbCdEfGhIjKlMnOp";

async function fakeGarmoth(page: Page) {
  const db: Record<string, any[]> = { crystals: [], consumables: [] };
  const sent: { method: string; path: string; body: any; auth: string }[] = [];
  let next = 500;
  await page.route("**/__fetch?*", async (route) => {
    const url = new URL(route.request().url()).searchParams.get("url") ?? "";
    const body = url.includes("/api/equipment/items") ? { items: ITEMS.items, prices: {} }
      : /\/api\/crystals\?/.test(url) ? CRYSTALS
      : /\/api\/consumables\?/.test(url) ? CONSUMABLES
      : null;
    if (!body) return route.fallback();
    await route.fulfill({ json: { body: JSON.stringify(body), fetched_at: Date.now() / 1000, from_cache: false, stale: false, error: null } });
  });
  await page.route("**/__send", async (route) => {
    const req = route.request().postDataJSON();
    const path = String(req.url).replace("https://api.garmoth.com/api", "");
    const body = req.body ? JSON.parse(req.body) : null;
    sent.push({ method: req.method, path, body, auth: req.token });
    if (req.token !== TOKEN) return route.fulfill({ json: { status: 401, body: JSON.stringify({ message: "Unauthenticated." }) } });
    let out: unknown;
    if (path === "/user") out = { user: { url: "tester1", name: "Tester" } };
    else {
      const [, kind, , action] = path.split("/");
      if (action === "create") db[kind].push({ id: next++, name: body.name, [kind]: body[kind], public: 0 });
      if (action === "save") db[kind] = db[kind].map((x) => (x.id === body.edit.id ? body.edit : x));
      out = action === "tester1" ? { own: db[kind], other: [] } : { own: db[kind] };
    }
    await route.fulfill({ json: { status: 200, body: JSON.stringify(out) } });
  });
  return { db, sent };
}

test.describe("Crystal & consumable presets", () => {
  test("connect Garmoth, build a crystal preset within Garmoth's limits and save it there", async ({ seeded: app, page }) => {
    const g = await fakeGarmoth(page);

    // the token is checked, kept on this PC and out of the backup
    await app.open("settings");
    await page.getByLabel("Garmoth login token").fill("wrong");
    await page.getByRole("button", { name: "Connect" }).click();
    await expect(page.getByText(/login has expired or the token is wrong/)).toBeVisible();
    await page.getByLabel("Garmoth login token").fill(TOKEN.replace("|", "%7C")); // as copied from the cookie
    await page.getByRole("button", { name: "Connect" }).click();
    await expect(page.getByText("Signed in as")).toContainText("Tester");
    const stored = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    expect(stored["garmoth-token"]).toBe(TOKEN);
    for (const [k, v] of Object.entries(stored)) if (k.startsWith("bdc:")) expect(v, k).not.toContain("e2eTestToken");

    await app.open("character");
    const main = page.locator("main");
    await main.getByLabel("Crystal slot 1, empty").waitFor();
    await main.getByTitle("New crystal preset from what is shown").click();
    const pick = async (slot: number, name: RegExp) => {
      await main.getByLabel(new RegExp(`^Crystal slot ${slot}\\b`)).click();
      const b = page.getByRole("dialog").getByRole("button", { name });
      return b;
    };
    await (await pick(1, /Black Magic Crystal - Hystria/)).click();
    await (await pick(2, /Black Magic Crystal - Hystria/)).click();
    await expect(await pick(3, /Black Magic Crystal - Hystria/)).toBeDisabled(); // Garmoth allows 2 Hystria crystals
    await page.keyboard.press("Escape");
    await pick(15, /Ancient Spirit/);
    await expect(page.getByRole("dialog").getByRole("button", { name: /Hystria/ })).toHaveCount(0); // slot 15: Ancient Spirit only
    await page.getByRole("dialog").getByRole("button", { name: /Ancient Spirit's Crystal - Valor/ }).click();

    await expect(main.getByText("app only")).toBeVisible();
    await main.getByRole("button", { name: "Save to Garmoth" }).first().click();
    await expect(main.getByText("Saved to Garmoth")).toBeVisible();
    expect(g.db.crystals).toEqual([{ id: 500, name: expect.stringMatching(/^Crystals \d+$/), crystals: { 1: 15631, 2: 15631, 15: 15652 }, public: 0 }]);
    expect(g.sent.every((s) => s.path.startsWith("/user") || s.path.startsWith("/crystals/builds"))).toBe(true);

    // a change is saved over the same Garmoth preset
    await (await pick(2, /WON Crystal of Dusky Ruin/)).click();
    await expect(main.getByText("unsaved").first()).toBeVisible();
    await main.getByRole("button", { name: "Save to Garmoth" }).first().click();
    await expect.poll(() => g.db.crystals[0]?.crystals).toEqual({ 1: 15631, 2: 15286, 15: 15652 });
    expect(g.db.crystals).toHaveLength(1);
  });

  test("consumable presets switch the active buffs and save to Garmoth", async ({ seeded: app, page }) => {
    const g = await fakeGarmoth(page);
    await page.addInitScript((t) => localStorage.setItem("garmoth-token", t), TOKEN);
    await app.open("character");
    const main = page.locator("main");
    const pill = (name: RegExp) => main.getByRole("button", { name });
    await pill(/Simple Cron Meal/).click();
    await pill(/Giant's Draught/).click();
    await main.getByTitle("New consumable preset from what is shown").click();
    await expect(main.getByLabel("Consumable preset")).toHaveValue(/^l:/);

    // switching to "no preset" keeps the buffs; picking the preset again restores them after a change
    await main.getByLabel("Consumable preset").selectOption({ label: "No preset (free choice)" });
    await pill(/Giant's Draught/).click();
    await expect(pill(/Giant's Draught/)).not.toHaveClass(/pill-on/);
    await main.getByLabel("Consumable preset").selectOption({ index: 1 });
    await expect(pill(/Giant's Draught/)).toHaveClass(/pill-on/);
    await expect(pill(/Simple Cron Meal/)).toHaveClass(/pill-on/);

    await main.getByRole("button", { name: "Save to Garmoth" }).click();
    await expect(main.getByText("Saved to Garmoth")).toBeVisible();
    expect(g.db.consumables).toEqual([{ id: 500, name: expect.stringMatching(/^Consumables \d+$/), consumables: [9692, 793], public: 0 }]);
  });
});
