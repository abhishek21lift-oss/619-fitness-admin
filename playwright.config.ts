import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3001";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure"
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: process.env.CI
            ? "npm --prefix api run start"
            : "npm --prefix api run start:dev",
          url: "http://localhost:3002/api/v1/health/live",
          reuseExistingServer: !process.env.CI,
          timeout: 120_000
        },
        {
          command: "npm --prefix frontend run dev",
          url: "http://localhost:3001/login",
          reuseExistingServer: !process.env.CI,
          timeout: 120_000
        }
      ]
});
