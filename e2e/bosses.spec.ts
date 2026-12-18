import { test, expect } from "./fixtures";

test.describe("World Boss Timer", () => {
  // Frozen clock: Friday 2026-12-18 14:58 Berlin time (the test browser runs in Europe/Berlin).
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-18T13:58:00Z"));
  });

  test("shows the next bosses in local time with a countdown", async ({ app, page }) => {
    await app.open("bosses");
    const main = page.locator("main");
    await expect(main.getByText(/Local · Europe\/Berlin/i)).toBeVisible();
    await expect(main.getByText("Bulgasal & Kzarka").first()).toBeVisible();
    await expect(main.getByText("Fri 16:00 local").first()).toBeVisible();
    await expect(main.getByText("01:02:00").first()).toBeVisible();
  });

  test("the countdown ticks", async ({ app, page }) => {
    await app.open("bosses");
    await expect(page.locator("main").getByText("01:02:00").first()).toBeVisible();
    await page.clock.setFixedTime(new Date("2026-12-18T13:58:05Z"));
    await expect(page.locator("main").getByText("01:01:55").first()).toBeVisible();
  });

  test("the weekly grid lists bosses for every day", async ({ app, page }) => {
    await app.open("bosses");
    const main = page.locator("main");
    await expect(main.getByText(/Weekly schedule/i)).toBeVisible();
    for (const d of ["Mon", "Tue", "Wed", "Thu", "Sat", "Sun"]) await expect(main.getByText(d, { exact: true }).first()).toBeVisible();
  });

  test("guild war times are edited from the timer", async ({ app, page }) => {
    await app.open("bosses");
    await page.getByRole("button", { name: "Edit war times →" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });
});