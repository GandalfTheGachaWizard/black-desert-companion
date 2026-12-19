import { test, expect } from "./fixtures";

test.describe("Marketplace Tracker", () => {
  test("the default watchlist shows prices from the last snapshot when offline", async ({ app, page }) => {
    await app.open("market");
    const main = page.locator("main");
    for (const h of [/^Item/, "Base price", "24h", "7d", "Stock"]) await expect(main.getByRole("columnheader", { name: h, exact: typeof h === "string" })).toBeVisible();
    await expect(main.getByRole("row").filter({ hasText: "Black Stone" }).first()).toBeVisible();
  });

  test("category chips filter the watchlist", async ({ app, page }) => {
    await app.open("market");
    const main = page.locator("main");
    const rows = main.getByRole("row");
    await expect(rows.filter({ hasText: "Black Stone" }).first()).toBeVisible();
    const all = await rows.count();
    await main.getByRole("button", { name: /^Accessories/ }).click();
    await expect.poll(() => rows.count()).toBeLessThan(all);
    await expect(rows.filter({ hasText: "Deboreka" }).first()).toBeVisible();
  });

  test("the in-game market view lists every Central Market category and your watchlist", async ({ app, page }) => {
    await app.open("market");
    const main = page.locator("main");
    await main.getByRole("button", { name: "In-game market" }).click();
    const nav = main.getByRole("navigation", { name: "Market categories" });
    for (const c of ["Main Weapon", "Awakening Weapon", "Lightstone", "Material", "Enhancement/Upgrade", "Pearl Items", "Dye", "Furniture"]) await expect(nav.getByRole("button", { name: c })).toBeVisible();
    await expect(main.getByRole("row").filter({ hasText: "Black Stone" }).first()).toBeVisible(); // watchlist from the snapshot
    await nav.getByRole("button", { name: "Material" }).click();
    await expect(nav.getByRole("button", { name: "Seafood" })).toBeVisible();
    await main.getByRole("button", { name: "Tracker" }).click();
    await expect(main.getByRole("columnheader", { name: "24h", exact: true })).toBeVisible();
  });

  test("the waiting list shows the registration queue", async ({ app, page }) => {
    await app.open("market");
    const main = page.locator("main");
    await main.getByRole("button", { name: /^Waiting list/ }).click();
    await expect(main.getByText(/waiting for registration/).first()).toBeVisible();
    await expect(main.getByRole("button", { name: /Notify:/ })).toBeVisible();
  });
});