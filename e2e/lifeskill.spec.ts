import { test, expect } from "./fixtures";

test.describe("Life Skills", () => {
  test("has the four calculators", async ({ app, page }) => {
    await app.open("lifeskill");
    for (const tab of ["Best silver / hour", "Crafting planner", "Gathering", "Royal Workshop"]) {
      await page.locator("main").getByRole("button", { name: tab, exact: true }).click();
      await expect(page.getByText("This page crashed")).toHaveCount(0);
    }
  });

  test("best silver / hour ranks cooking, alchemy and processing recipes", async ({ app, page }) => {
    await app.open("lifeskill");
    const main = page.locator("main");
    for (const h of ["PRODUCT", "PROFIT / CRAFT", "CRAFTS / H", "SILVER / H", "SOLD / DAY"]) await expect(main.getByRole("columnheader", { name: h })).toBeVisible();
    // Skill chips toggle; switch off cooking and processing to rank alchemy only.
    await main.getByRole("button", { name: "Cooking", exact: true }).click();
    await main.getByRole("button", { name: "Processing", exact: true }).click();
    const ranking = main.getByRole("table").first().getByRole("row");
    await expect(ranking.nth(1)).toContainText("Alchemy");
    for (const r of (await ranking.allInnerTexts()).slice(1, 10)) expect(r).toContain("Alchemy");
  });

  test("a recipe opens in the crafting planner", async ({ app, page }) => {
    await app.open("lifeskill");
    await page.getByPlaceholder("Search product…").fill("Fruit Juice");
    await page.locator("main").getByRole("row").filter({ hasText: "Fruit Juice" }).first().click();
    await page.getByRole("button", { name: "Plan this craft" }).click();
    await expect(page.locator("main").getByText("Fruit Juice").first()).toBeVisible();
    await expect(page.locator("main").getByRole("button", { name: "Crafting planner", exact: true })).toBeVisible();
  });

  test("gathering shows community rotations", async ({ app, page }) => {
    await app.open("lifeskill");
    await page.locator("main").getByRole("button", { name: "Gathering", exact: true }).click();
    await expect(page.locator("main").getByText(/Butchering|Lumbering|Mining/).first()).toBeVisible();
  });
});