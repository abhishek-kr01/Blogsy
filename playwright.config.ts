import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

const port = 4173;
const baseURL = `http://127.0.0.1:${port}`;
const devURL = "http://127.0.0.1:4174";
const authURL = "http://127.0.0.1:4175";
const testMongo = process.env.BLOGSY_TEST_MONGODB_URI;
if (
  testMongo &&
  !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/blogsy_v2_test\?replicaSet=[\w-]+$/.test(
    testMongo,
  )
) {
  throw new Error(
    "Use the isolated loopback MongoDB replica set for browser tests.",
  );
}

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure" },
  webServer: [
    {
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
    {
      command: "node server/dist/server.js --dev",
      url: `${devURL}/health/live`,
      timeout: 60_000,
      env: {
        APP_ENV: "test",
        APP_ORIGIN: devURL,
        PORT: "4174",
        MONGODB_DB: "blogsy_v2_test",
        MONGODB_URI: "",
        TRUST_PROXY_HOPS: "0",
        LOG_LEVEL: "warn",
      },
      gracefulShutdown: { signal: "SIGTERM", timeout: 12_000 },
    },
    ...(testMongo
      ? [
          {
            command: "node tests/support/auth-mail-inbox.mjs",
            url: "http://127.0.0.1:8025/messages",
            timeout: 15_000,
          },
          {
            command: "node server/dist/server.js",
            url: authURL + "/health/ready",
            timeout: 45_000,
            env: {
              APP_ENV: "test",
              APP_ORIGIN: authURL,
              PORT: "4175",
              MONGODB_DB: "blogsy_v2_test",
              MONGODB_URI: testMongo,
              AUTH_CSRF_KEY: randomBytes(32).toString("hex"),
              AUTH_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
              AUTH_RATE_LIMIT_KEY: randomBytes(32).toString("hex"),
              AUTH_TOTP_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
              BLOGSY_TEST_MEDIA: "1",
              AUTH_MAIL_TRANSPORT: "local",
              LOG_LEVEL: "warn",
            },
            gracefulShutdown: { signal: "SIGTERM" as const, timeout: 12_000 },
          },
        ]
      : []),
  ],
});
