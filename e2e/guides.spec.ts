import { test, expect } from "./fixtures";

test.describe("Guides", () => {
  test("ships pre-made cheat sheets for bosses, zones and other topics", async ({ app, page }) => {
    await app.open("mechanics");
    const main = page.locator("main");
    await expect(main.getByRole("button", { name: /^Bosses\s*\d+/ })).toBeVisible();
    await expect(main.getByRole("button", { name: /^Zones\s*\d+/ })).toBeVisible();
    await expect(main.getByRole("button", { name: /^Other\s*\d+/ })).toBeVisible();
    await expect(main.getByText("Local AI off (pre-made sheets still work)")).toBeVisible();
  });

  test("guides about the same content are merged into one sheet", async ({ app, page }) => {
    await app.open("mechanics");
    await page.getByPlaceholder("Search bosses, zones, gear…").fill("Black Shrine");
    const solo = page.locator("main").getByRole("button", { name: /^Black Shrine \(Solo\)/ });
    await expect(solo).toContainText("3 guides merged");
  });

  test("the party Black Shrine sheet covers every boss", async ({ app, page }) => {
    await app.open("mechanics");
    await page.getByPlaceholder("Search bosses, zones, gear…").fill("Black Shrine");
    await page.locator("main").getByRole("button", { name: /^Black Shrine \(Party/ }).click();
    const main = page.locator("main");
    for (const boss of ["Jigwi", "Bulgasal", "Uturi", "Bihyung"]) await expect(main.getByText(boss).first()).toBeVisible();
  });

  test("each sheet links its sources and can switch to the full guides", async ({ app, page }) => {
    await app.open("mechanics");
    await page.getByPlaceholder("Search bosses, zones, gear…").fill("Edania");
    await page.locator("main").getByRole("button", { name: /^Edania Bosses/ }).click();
    const main = page.locator("main");
    await expect(main.getByRole("button", { name: "Cheat sheet" })).toBeVisible();
    await expect(main.getByRole("button", { name: /^(Garmoth|BD Foundry)/ }).first()).toBeVisible();
    await main.getByRole("button", { name: "Full guides" }).click();
    await expect(main.getByText(/offline|couldn't|could not|Retry/i).first()).toBeVisible(); // full originals are fetched live
  });
});