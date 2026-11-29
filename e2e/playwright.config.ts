import { defineConfig, devices } from "@playwright/test";

/**
 * Real-browser E2E against a running stack:
 *   backend  http://localhost:4100  (scripts/backend-env.sh, isolated the_nail_lounge_test DB, PRIVATE_TEST mode)
 *   frontend http://localhost:3100  (next build + next start with NEXT_PUBLIC_API_URL=http://localhost:4100/api/v1)
 * Uses the locally installed Microsoft Edge (channel "msedge"); no browser download needed.
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: "http://localhost:3100",
    channel: "msedge",
    screenshot: "on",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", testMatch: /desktop\..*\.spec\.ts/, use: { ...devices["Desktop Edge"], channel: "msedge" } },
    { name: "mobile", testMatch: /mobile\..*\.spec\.ts/, use: { ...devices["Pixel 7"], channel: "msedge" } },
  ],
});
