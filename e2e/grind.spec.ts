import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

/** Read the silver/h shown for a spot in the list, e.g. "3.44B/h" -> 3.44e9. */
function parseSilver(s: string): number {
  const m = s.match(/([\d.]+)([KMBT]?)\/h/);
  if (!m) throw new Error(`no silver/h in "${s}"`);
  return Number(m[1]) * ({ "": 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 } as Record<string, number>)[m[2]];
}

/** Spot rows in the list: "<name> <tier> · 420 AP / 505 DP 3.44B/h [fit]". */
const spots = (page: Page) => page.locator("main").getByRole("button").filter({ hasText: /AP \/ \d+ DP/ });

test.describe("Grind Spots", () => {
  test("lists Garmoth spots ranked by silver per hour, offline from the bundled snapshot", async ({ app, page }) => {
    await app.open("grind");
    const list = spots(page);
    await expect(list.first()).toBeVisible();
    expect(await list.count()).toBeGreaterThan(20);
    const values = (await list.allInnerTexts()).slice(0, 15).map(parseSilver);
    expect(values).toEqual([...values].sort((a, b) => b - a));
  });

  test("each spot shows Garmoth's total AP needed – cap and total DP", async ({ app, page }) => {
    await app.open("grind");
    const first = spots(page).first();
    await expect(first).toContainText(/Total AP [\d,]+–[\d,]+ · DP [\d,]+/);
    await first.click();
    await expect(page.getByText("Total AP needed – cap")).toBeVisible();
  });

  test("search narrows the spot list", async ({ app, page }) => {
    await app.open("grind");
    await page.getByPlaceholder("Search spot or zone…").fill("Gyfin");
    const list = spots(page);
    await expect(list.first()).toContainText("Gyfin");
    for (const t of await list.allInnerTexts()) expect(t).toMatch(/Gyfin/i);
  });

  test("drop buffs change silver per hour (default is Garmoth's Lv.2 loot scroll)", async ({ app, page }) => {
    await app.open("grind");
    await expect(page.getByText("Loot scroll Lv.2")).toBeVisible();
    const top = spots(page).first();
    const before = parseSilver(await top.innerText());

    await page.getByRole("button", { name: "Choose buffs" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "None", exact: true }).click();
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("Loot scroll Lv.2")).toHaveCount(0);
    await expect.poll(async () => parseSilver(await top.innerText())).toBeLessThan(before);

    await page.getByRole("button", { name: "Choose buffs" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Reset to Garmoth default" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
    await expect.poll(async () => parseSilver(await top.innerText())).toBeCloseTo(before, -6);
  });

  test("opening a spot shows its silver/h breakdown and drops", async ({ app, page }) => {
    await app.open("grind");
    await page.getByPlaceholder("Search spot or zone…").fill("Gyfin Rhasia Temple");
    await spots(page).filter({ hasText: "Gyfin Rhasia Temple (Upper)" }).first().click();
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: /Gyfin Rhasia Temple \(Upper\)/, level: 2 })).toBeVisible();
    await expect(main.getByText("with your drop buffs")).toBeVisible();
    await expect(main.getByRole("columnheader", { name: "With buffs /hr" })).toBeVisible();
    await expect(main.getByRole("cell", { name: /Dehkia's Fragment/ }).first()).toBeVisible();
  });

  test("with a character imported, spots can be filtered to the ones your AP can do", async ({ seeded: app, page }) => {
    await app.open("grind");
    await expect(page.getByText("Set up character")).toHaveCount(0);
    await page.getByText("Only spots I can do").click();
    const list = spots(page);
    await expect(list.first()).toBeVisible();
    await expect(list.filter({ hasText: "Event Horizon" })).toHaveCount(0); // 420 AP spot
    for (const t of (await list.allInnerTexts()).slice(0, 10)) {
      const ap = Number(t.match(/(\d+) AP/)?.[1]);
      expect(ap).toBeLessThanOrEqual(330); // fixture character has 324 AP / 326 AAP
    }
  });
});