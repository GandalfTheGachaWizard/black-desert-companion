import { test, expect, VERSION } from "./fixtures";

test.describe("Settings", () => {
  test("export → reset → import restores your data", async ({ app, page }) => {
    await app.open("settings");
    await page.getByPlaceholder(/^e\.g\./).first().fill("Testfamily");
    await page.getByPlaceholder(/^e\.g\./).first().press("Enter");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export", exact: true }).first().click()]);
    const file = await download.path();

    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await page.getByRole("dialog", { name: "Reset everything?" }).getByRole("button", { name: "Delete all" }).click();
    await expect(page.getByPlaceholder(/^e\.g\./).first()).toHaveValue("");

    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await (await chooser).setFiles(file!);
    await page.getByRole("dialog", { name: "Import backup?" }).getByRole("button", { name: "Replace" }).click();
    await expect(page.getByPlaceholder(/^e\.g\./).first()).toHaveValue("Testfamily");
  });
});

test.describe("Diagnostics & bug reports", () => {
  test("shows the version and OS that a bug report will include", async ({ app, page }) => {
    await app.open("settings");
    const card = page.locator(".card").filter({ hasText: "Diagnostics" });
    await expect(card.getByText(`v${VERSION}`)).toBeVisible();
    await expect(card.getByText(/Linux|Windows|macOS/).first()).toBeVisible();
  });

  test("failed requests and errors are logged, and the debug hooks expose the log", async ({ app, page }) => {
    await app.open("classes"); // class combos are live-only, so offline this request fails
    await expect(page.locator("main").getByText(/offline/).first()).toBeVisible();
    const logs = await page.evaluate(() => (window as unknown as { bdc: { logs: () => string } }).bdc.logs());
    expect(logs).toContain(`Black Desert Companion ${VERSION}`);
    expect(logs).toMatch(/ERROR \[http\] bdoclasshub\.com/);
  });

  test("Report a bug opens a GitHub issue pre-filled with version, OS and logs", async ({ app, page }) => {
    await app.open("settings");
    await page.evaluate(() => { (window as unknown as { __opened: string[] }).__opened = []; window.open = ((u: string) => { (window as unknown as { __opened: string[] }).__opened.push(u); return null; }) as typeof window.open; });
    await page.getByRole("button", { name: "Report a bug" }).click();
    const url = new URL(await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened[0]));
    expect(url.origin + url.pathname).toBe("https://github.com/GandalfTheGachaWizard/black-desert-companion/issues/new");
    expect(url.searchParams.get("template")).toBe("bug_report.yml");
    expect(url.searchParams.get("version")).toBe(VERSION);
    expect(url.searchParams.get("os")).toMatch(/Linux|Windows|macOS/);
    expect(url.searchParams.get("logs")).toContain("started");
    expect(url.toString().length).toBeLessThan(8000);
  });

  test("a page crash is caught, logged and can be reported, and the rest of the app keeps working", async ({ page }) => {
    await page.goto("/#/mechanics");
    await expect(page.locator("main h1").filter({ hasText: "Guides" })).toBeVisible();
    await page.evaluate(() => (window as unknown as { bdc: { simulateCrash: () => void } }).bdc.simulateCrash());
    await expect(page.getByText("This page crashed")).toBeVisible();
    await expect(page.getByRole("button", { name: "Report this bug" })).toBeVisible();
    const logs = await page.evaluate(() => (window as unknown as { bdc: { logs: () => string } }).bdc.logs());
    expect(logs).toContain("ERROR [crash:mechanics] Error: Simulated crash");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("main h1").filter({ hasText: "Guides" })).toBeVisible();
  });
});