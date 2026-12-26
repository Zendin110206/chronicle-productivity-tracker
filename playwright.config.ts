import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3220);
// With E2E_BASE_URL, the tests use a copy that is already running.
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;
const executablePath = process.env.E2E_CHROMIUM || undefined;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/open-signups.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 3 : 2,
  timeout: 40_000,
  expect: { timeout: 8_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    launchOptions: { executablePath },
    trace: "retain-on-failure",
    timezoneId: "Asia/Jakarta",
    locale: "en-GB",
  },
  projects: [
    {
      name: "laptop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } },
    },
    { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: /(phone|accessibility)\.spec\.ts/ },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: process.env.E2E_SUPABASE_URL
          ? `pnpm exec next start -p ${port}`
          : "node scripts/demo/start.ts",
        url: `${baseURL}/sign-in`,
        timeout: 60_000,
        reuseExistingServer: false,
        env: {
          PORT: String(port),
          DEMO_MODE: "start",
          DEMO_OPEN_SIGNUPS: "1",
        },
      },
});
