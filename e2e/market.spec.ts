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
});