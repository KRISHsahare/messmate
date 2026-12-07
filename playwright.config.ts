import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a real dev server on its own port, with their own
 * seeded SQLite database (`data/test-messmate.db`) so a test run never touches the demo
 * data. One worker keeps the tests deterministic — they share one dataset.
 */
const PORT = 3100;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
  ],
  webServer: {
    command: `node scripts/reset-test-data.mjs && npm run dev -- --hostname 127.0.0.1 --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { MESSMATE_TEST_DATA: "1" },
  },
});
