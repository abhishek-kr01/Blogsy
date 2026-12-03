import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("rejects invalid MongoDB settings before startup without logging credentials", () => {
  const child = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("../../src/server.ts", import.meta.url))],
    {
      env: {
        ...process.env,
        APP_ENV: "test",
        APP_ORIGIN: "http://127.0.0.1:4184",
        PORT: "4184",
        MONGODB_DB: "blogsy_v2_test",
        MONGODB_URI:
          "mongodb://review-user:review-password@127.0.0.1:bad/blogsy_v2_test",
      },
      timeout: 4000,
      encoding: "utf8",
    },
  );
  expect(child.error).toBeUndefined();
  expect(child.status).toBe(1);
  expect(child.stdout).not.toContain("Blogsy is listening");
  expect(child.stderr).toContain(
    "MONGODB_URI must be a valid MongoDB connection string.",
  );
  expect(child.stdout + child.stderr).not.toMatch(
    /review-user|review-password|mongodb:\/\//,
  );
});
