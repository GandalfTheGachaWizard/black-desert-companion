import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: the real app UI in Chromium, served by Vite with BDC_OFFLINE=1 so it runs only on the snapshots
 * bundled with the app (no network). That makes every run deterministic and is exactly what a user without
 * internet sees. Run: pnpm e2e   (report: pnpm exec playwright show-report)
 */
const PORT = 1430;
export default defineConfig({
  testDir: "e2e",
  timeout: 45_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }], ["github"]] : [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1480, height: 940 },
    timezoneId: "Europe/Berlin",
    locale: "en-US",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1480, height: 940 } } }],
  webServer: {
    command: `pnpm exec vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    env: { BDC_OFFLINE: "1" },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
