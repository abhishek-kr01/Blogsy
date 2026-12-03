import { defineConfig } from "@playwright/test";

const port = 4173;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure" },
  webServer: {
    command: "node server/dist/server.js",
    url: `${baseURL}/health/live`,
    timeout: 45_000,
    stdout: "pipe",
    env: {
      APP_ENV: "test",
      APP_ORIGIN: baseURL,
      PORT: String(port),
      MONGODB_DB: "blogsy_v2_test",
      MONGODB_URI: "",
      TRUST_PROXY_HOPS: "0",
      LOG_LEVEL: "warn",
    },
    gracefulShutdown: { signal: "SIGTERM", timeout: 12_000 },
  },
});
