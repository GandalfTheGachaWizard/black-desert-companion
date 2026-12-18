import { test, expect, VERSION } from "./fixtures";

const PAGES: [label: string, heading: string][] = [
  ["Dashboard", ""],
  ["Character Planner", "Character"],
  ["Gear & Enhancing", "Gear"],
  ["Grind Spots", "Grind Spots"],
  ["World Boss Timer", "World Boss Timer"],
  ["Marketplace Tracker", "Marketplace Tracker"],
  ["Life Skills", "Life Skills"],
  ["Class Guides", "Class Guides"],
  ["Guides", "Guides"],
  ["Settings", "Settings"],
];

test.describe("App shell", () => {
  test("every sidebar page opens without crashing", async ({ app, page }) => {
    await app.open();
    for (const [label, heading] of PAGES) {
      await app.nav(label).click();
      if (heading) await expect(app.heading(heading).first()).toBeVisible();
      await expect(page.getByText("This page crashed")).toHaveCount(0);
    }
  });

  test("the URL remembers the page, so reload and back/forward work", async ({ app, page }) => {
    await app.open("grind");
    await expect(app.heading("Grind Spots")).toBeVisible();
    await app.nav("Life Skills").click();
    await expect(page).toHaveURL(/#\/lifeskill/);
    await page.goBack();
    await expect(app.heading("Grind Spots")).toBeVisible();
    await page.reload();
    await expect(app.heading("Grind Spots")).toBeVisible();
  });

  test("the top bar shows the release version from package.json", async ({ app, page }) => {
    await app.open();
    await expect(page.locator("header").getByText(`v${VERSION}`)).toBeVisible();
  });
});
