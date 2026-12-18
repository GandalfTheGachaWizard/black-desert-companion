import { test as base, expect, type Page } from "@playwright/test";
import fs from "node:fs";

/** Anonymised test character (same one the README screenshots use). */
export const CHARACTER = JSON.parse(fs.readFileSync(new URL("../scripts/fixtures/character.json", import.meta.url), "utf8"));
export const VERSION: string = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

type Fixtures = { app: App; seeded: App };

export class App {
  /** Uncaught exceptions and page crashes seen during the test; asserted empty after every test. */
  readonly crashes: string[] = [];
  constructor(readonly page: Page) {
    page.on("pageerror", (e) => this.crashes.push(e.message));
  }
  async open(route = "dashboard") {
    await this.page.goto(`/#/${route}`);
    await expect(this.page.locator("main")).toBeVisible();
  }
  nav(label: string) {
    return this.page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: label, exact: true });
  }
  heading(text: string) {
    return this.page.locator("main h1").filter({ hasText: text });
  }
}

export const test = base.extend<Fixtures>({
  app: async ({ page }, use) => {
    const app = new App(page);
    await use(app);
    expect(app.crashes, "uncaught errors").toEqual([]);
    await expect(page.getByText("This page crashed")).toHaveCount(0);
  },
  /** Same as `app`, with a character already imported (as if synced from Garmoth). */
  seeded: async ({ page }, use) => {
    await page.addInitScript((data) => {
      if (sessionStorage.getItem("__seeded")) return;
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
      sessionStorage.setItem("__seeded", "1");
    }, CHARACTER);
    const app = new App(page);
    await use(app);
    expect(app.crashes, "uncaught errors").toEqual([]);
    await expect(page.getByText("This page crashed")).toHaveCount(0);
  },
});
export { expect };