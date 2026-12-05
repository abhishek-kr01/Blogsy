import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import axeCore from "axe-core";
import { mongo } from "mongoose";
import { generate } from "otplib";
import { provisionOwner } from "../../server/dist/modules/auth/owner.js";
import { loadAuthSettings } from "../../server/dist/modules/auth/settings.js";

const base = "http://127.0.0.1:4175";
const email = "browser-owner@example.test";
const password = randomBytes(18).toString("base64url");
const uri = process.env.BLOGSY_TEST_MONGODB_URI;
const timestamp = () => Math.floor(Date.now() / 30_000) * 30;

test.use({ trace: "off", screenshot: "off", video: "off", bypassCSP: true });
test.skip(!uri, "Requires isolated MongoDB.");

async function signIn(page: Page) {
  await page.goto(base + "/studio/sign-in");
  await expect(page.locator("form")).toHaveAttribute("method", "post");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
async function scan(page: Page) {
  await page.addScriptTag({ content: axeCore.source });
  expect(
    await page.evaluate(async () => {
      const { axe } = globalThis as unknown as { axe: typeof axeCore };
      const { violations } = await axe.run(document, {
        runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
      });
      return violations.map((item) => item.id);
    }),
  ).toEqual([]);
}

test("isolates password-only state, enrolls MFA, verifies both sign-in factors and gates the live Studio", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  const client = new mongo.MongoClient(uri!);
  // Provisioning requires a configured key but does not encrypt data until enrollment in the app.
  const settings = loadAuthSettings(
    { AUTH_TOTP_ENCRYPTION_KEY: randomBytes(32).toString("hex") },
    false,
  );
  const id = await provisionOwner(
    client.db("blogsy_v2_test"),
    client,
    settings,
    { email, password },
  );
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    expect((await request.get(base + "/studio")).status()).toBe(404);
    expect((await request.get(base + "/api/v1/admin/me")).status()).toBe(401);
    await signIn(page);
    await page.waitForURL("**/studio/mfa/enroll");
    expect((await page.request.get(base + "/api/v1/admin/me")).status()).toBe(
      401,
    );
    expect(
      (await page.request.get(base + "/studio/settings/security")).status(),
    ).toBe(404);
    await page.getByRole("button", { name: "Show setup key" }).click();
    const key = await page.locator("code").textContent();
    if (!key) throw new Error("Missing authenticator setup");
    await expect(
      page.getByRole("img", { name: "Authenticator setup QR code" }),
    ).toBeVisible();
    await scan(page);
    const code = page.getByLabel("Authentication code");
    await expect(page.locator("form")).toHaveAttribute("method", "post");
    await code.fill(await generate({ secret: key, epoch: timestamp() - 30 }));
    await code.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Save your recovery codes" }),
    ).toBeFocused();
    const recovery = await page
      .locator("li")
      .filter({ hasText: /^[A-Za-z0-9_-]{22}$/ })
      .first()
      .textContent();
    if (!recovery) throw new Error("Missing recovery code");
    await expect(
      page.getByRole("button", { name: "Continue to Studio" }),
    ).toBeDisabled();
    await page.getByLabel("I saved my recovery codes").check();
    await page.getByRole("button", { name: "Continue to Studio" }).click();
    await expect(
      page.getByRole("heading", { name: "Studio overview" }),
    ).toBeVisible();
    const settingsResponse = await page.goto(
      base + "/studio/settings/security",
    );
    expect(settingsResponse?.headers()["cache-control"]).toContain("no-store");
    expect(settingsResponse?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(
      page.getByRole("heading", { name: "Owner account and security" }),
    ).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByText("Current browser")).toBeVisible();
    await expect(page.locator("form")).toHaveAttribute("method", "post");
    await scan(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    expect(
      (await page.request.get(base + "/studio/articles/new")).status(),
    ).toBe(404);
    expect(
      (
        await page.request.get(base + "/studio/articles/example/preview")
      ).status(),
    ).toBe(404);
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL("**/studio/sign-in");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    await signIn(page);
    await page.waitForURL("**/studio/mfa");
    await expect(page.locator("form")).toHaveAttribute("method", "post");
    await page
      .getByLabel("Authentication code")
      .fill(await generate({ secret: key, epoch: timestamp() }));
    await page.getByRole("button", { name: "Verify", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Studio overview" }),
    ).toBeVisible();
    await page.goto(base + "/studio/settings/security");
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL("**/studio/sign-in");
    await signIn(page);
    await page.waitForURL("**/studio/mfa");
    await page.getByRole("button", { name: "Use recovery code" }).click();
    await page.getByLabel("Recovery code", { exact: true }).fill(recovery);
    await page.getByRole("button", { name: "Verify", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Studio overview" }),
    ).toBeVisible();
  } finally {
    const db = client.db("blogsy_v2_test");
    await Promise.all([
      ...["sessions", "authTokens", "mfaRecoveryCodes"].map((collection) =>
        db.collection(collection).deleteMany({ userId: id }),
      ),
      db.collection("activityLogs").deleteMany({ actorId: id }),
      db.collection("users").deleteOne({ _id: id }),
    ]);
    await client.close();
  }
});
