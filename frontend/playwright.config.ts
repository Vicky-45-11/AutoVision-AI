import { defineConfig, devices } from "@playwright/test";

const API = process.env.E2E_API_URL ?? "http://127.0.0.1:8000";
const WEB = process.env.E2E_WEB_URL ?? "http://127.0.0.1:3000";
const PY = process.env.E2E_PYTHON ?? "python";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: WEB,
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: process.env.E2E_NO_SERVERS
    ? undefined
    : [
        {
          command: `${PY} -m uvicorn app.main:app --port 8000`,
          cwd: "../backend",
          url: `${API}/health`,
          reuseExistingServer: true,
          timeout: 120_000,
          env: { AUTOVISION_DATABASE_URL: "sqlite:////tmp/autovision-e2e.db", AUTOVISION_STORAGE_DIR: "/tmp/autovision-e2e", AUTOVISION_RATE_LIMIT_PER_MINUTE: "0" },
        },
        { command: "npm run start -- -p 3000", url: WEB, reuseExistingServer: true, timeout: 120_000, env: { NEXT_PUBLIC_API_URL: API } },
      ],
});
