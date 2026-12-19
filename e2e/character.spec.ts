import { test, expect } from "./fixtures";

test.describe("Character Planner", () => {
  test("with no character it offers Garmoth import or manual entry", async ({ app, page }) => {
    await app.open("character");
    await expect(page.getByRole("button", { name: "Import" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add a character by hand" })).toBeVisible();
  });

  test("an imported character's AP/DP feed the dashboard and grind spots", async ({ seeded: app, page }) => {
    await app.open("dashboard");
    await expect(page.getByText("No character yet")).toHaveCount(0);
    await app.open("grind");
    await expect(page.locator("main").getByText("324").first()).toBeVisible();
  });
});

test.describe("Dashboard", () => {
  test("shows the next world boss and node war, and links to each tool", async ({ app, page }) => {
    await app.open("dashboard");
    const main = page.locator("main");
    await expect(main.getByText("Next World Boss")).toBeVisible();
    await expect(main.getByText(/^(Next (Node War|Conquest War)|(Node War|Conquest War) · live)$/)).toBeVisible(); // Saturday is Conquest War
    await main.getByRole("button", { name: "All spots" }).click();
    await expect(app.heading("Grind Spots")).toBeVisible();
  });
});
