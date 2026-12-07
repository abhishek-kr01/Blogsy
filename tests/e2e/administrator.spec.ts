import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import axeCore from "axe-core";
import { mongo } from "mongoose";
import { generate } from "otplib";
import sharp from "sharp";
import { provisionOwner } from "../../server/dist/modules/auth/owner.js";
import { authCollections } from "../../server/dist/modules/auth/store.js";
import { createAuthService } from "../../server/dist/modules/auth/service.js";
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
      // Measure contrast after finite transitions have settled.
      const transitions = document.getAnimations().filter((animation) => {
        const endTime = animation.effect?.getComputedTiming().endTime;
        return endTime !== undefined && Number.isFinite(endTime);
      });
      await Promise.allSettled(transitions.map(({ finished }) => finished));
      const { violations } = await axe.run(document, {
        runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
      });
      return violations.map(({ id, nodes }) => ({
        id,
        nodes: nodes.map(({ target, failureSummary }) => ({
          target,
          failureSummary,
        })),
      }));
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
    expect((await request.get(base + "/studio/articles/new")).status()).toBe(
      404,
    );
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
    await page.goto(base + "/studio/analytics");
    await expect(
      page.getByRole("heading", { name: "Analytics" }),
    ).toBeVisible();
    await expect(
      page.getByRole("table", { name: "Tracked daily counts in UTC" }),
    ).toBeVisible();
    await scan(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.goto(base + "/studio/settings");
    await expect(
      page.getByRole("heading", { name: "Publication settings" }),
    ).toBeVisible();
    await expect(page.getByLabel("Publication name")).toHaveValue("Blogsy");
    await expect(
      page.getByRole("button", { name: "Save publication settings" }),
    ).toBeDisabled();
    await scan(page);
    await page.getByRole("link", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Check provider events" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Check provider events" }).click();
    await expect(
      page.getByRole("alertdialog").or(page.getByRole("dialog")),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Check provider events" }),
    ).toBeFocused();
    await page.goto(base + "/studio/community/readers");
    await page
      .getByLabel("Search readers")
      .fill("never-existing-reader@example.test");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByText("No matching readers.")).toBeVisible();
    await page.goto(base + "/studio/settings/security");
    expect(
      (await page.request.get(base + "/studio/articles/new")).status(),
    ).toBe(200);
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
    await page.route("**/api/v1/auth/mfa/status", (route) => route.abort(), {
      times: 1,
    });
    await signIn(page);
    await page.waitForURL("**/studio/mfa");
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Could not check your verification session.",
    );
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByRole("button", { name: "Use recovery code" }).click();
    await expect(
      page.getByText("Each code works once.", { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByLabel("Recovery code", { exact: true }),
    ).toHaveAttribute("autocomplete", "off");
    await page.getByLabel("Recovery code", { exact: true }).fill(recovery);
    await page
      .getByRole("button", { name: "Verify recovery code", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Studio overview" }),
    ).toBeVisible();
    await page.goto(base + "/studio/newsletter/campaigns");
    await page.getByRole("button", { name: "New campaign draft" }).click();
    await page.getByLabel("Subject").fill("Private preview");
    await page
      .getByLabel("Message", { exact: true })
      .fill("This content is a private draft.");
    await page.getByRole("button", { name: "Save campaign draft" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Campaign draft saved." }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Private preview" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Review dispatch" }).click();
    await expect(
      page.getByRole("dialog", { name: "Dispatch this newsletter?" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Review dispatch" }),
    ).toBeFocused();
  } finally {
    const db = client.db("blogsy_v2_test");
    await Promise.all([
      ...["sessions", "authTokens", "mfaRecoveryCodes"].map((collection) =>
        db.collection(collection).deleteMany({ userId: id }),
      ),
      db.collection("activityLogs").deleteMany({ actorId: id }),
      db.collection("newsletterCampaigns").deleteMany({ createdBy: id }),
      db.collection("users").deleteOne({ _id: id }),
    ]);
    await client.close();
  }
});

test("creates and edits private drafts, manages taxonomy, duplicates content, and preserves a stale tab", async ({
  page,
  context,
  request,
}, testInfo) => {
  test.setTimeout(210_000);
  const client = new mongo.MongoClient(uri!);
  const db = client.db("blogsy_v2_test");
  const settings = loadAuthSettings(
    { AUTH_TOTP_ENCRYPTION_KEY: randomBytes(32).toString("hex") },
    false,
  );
  const owner = await provisionOwner(db, client, settings, { email, password });
  const suffix = randomBytes(4).toString("hex");
  const readerId = new mongo.ObjectId();
  const names = [
    "Engineering " + suffix,
    "Backend " + suffix,
    "Systems " + suffix,
  ];
  const kinds = ["categories", "tags", "series"];
  const singulars = ["category", "tag", "series"];
  try {
    expect((await request.get(base + "/api/v1/admin/articles")).status()).toBe(
      401,
    );
    expect(
      (await request.get(base + "/studio/content/categories")).status(),
    ).toBe(404);
    await signIn(page);
    await page.waitForURL("**/studio/mfa/enroll");
    await page.getByRole("button", { name: "Show setup key" }).click();
    const setup = await page.locator("code").textContent();
    if (!setup) throw new Error("Missing authenticator setup");
    await page
      .getByLabel("Authentication code")
      .fill(await generate({ secret: setup, epoch: timestamp() - 30 }));
    await page.getByRole("button", { name: "Verify", exact: true }).click();
    await page.getByLabel("I saved my recovery codes").check();
    await page.getByRole("button", { name: "Continue to Studio" }).click();
    await expect(
      page.getByRole("heading", { name: "Studio overview" }),
    ).toBeVisible();

    for (const [index, kind] of kinds.entries()) {
      await page.goto(base + "/studio/content/" + kind);
      const singular = singulars[index]!;
      await page.getByRole("button", { name: "New " + singular }).click();
      await page.getByLabel("Name", { exact: true }).fill(names[index]!);
      await page.getByLabel("Description").fill("Local editorial test");
      await page.getByRole("button", { name: "Save " + singular }).click();
      await expect(
        page.getByText(names[index]!, { exact: true }),
      ).toBeVisible();
      if (index === 0) {
        await page.getByRole("button", { name: "Edit", exact: true }).click();
        await page.getByLabel("Description").fill("Updated local category");
        await page.getByRole("button", { name: "Save category" }).click();
        await expect(page.getByText(/Updated local category/)).toBeVisible();
        await scan(page);
      }
    }

    await page.goto(base + "/studio/articles");
    await page.getByRole("link", { name: "New article" }).click();
    await page.getByRole("button", { name: "Create draft" }).click();
    await page.waitForURL("**/studio/articles/*/edit");
    const editorURL = page.url();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    const draftApi = "**/api/v1/admin/articles/" + editorURL.split("/").at(-2);
    const blockAutosave = (route: import("@playwright/test").Route) =>
      route.request().method() === "PATCH" ? route.abort() : route.continue();
    await page.route(draftApi, blockAutosave);
    const content = page.getByRole("textbox", { name: "Article content" });
    await content.fill("Unsaved body before Back");
    await page.getByLabel("Title", { exact: true }).fill("Unsaved before Back");
    await page.goBack();
    await page.waitForURL(base + "/studio/articles");
    await page.goForward();
    await page.waitForURL(editorURL);
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
      "Unsaved before Back",
    );
    await expect(content).toContainText("Unsaved body before Back");
    await page.unroute(draftApi, blockAutosave);
    await content.fill("");
    const titleInput = page.getByLabel("Title", { exact: true });
    const draftEndpoint =
      base + "/api/v1/admin/articles/" + editorURL.split("/").at(-2);
    await titleInput.fill("Recovery baseline " + suffix);
    await expect(
      page.getByRole("status").filter({ hasText: /^Saved$/ }),
    ).toBeVisible();
    for (const undo of [true, false]) {
      const savedTitle = (await (await page.request.get(draftEndpoint)).json())
        .data.draft.title;
      const attemptedTitle = "Autosave in flight " + suffix + String(undo);
      const latestTitle = undo ? savedTitle : "Newer local edit " + suffix;
      let release!: () => void;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      const heldAutosave = async (route: import("@playwright/test").Route) => {
        if (
          route.request().method() === "PATCH" &&
          route.request().postDataJSON()?.draft?.title === attemptedTitle
        ) {
          await held;
        }
        await route.continue();
      };
      await page.route(draftApi, heldAutosave);
      try {
        const started = page.waitForRequest(
          (request) =>
            request.url() === draftEndpoint &&
            request.method() === "PATCH" &&
            request.postDataJSON()?.draft?.title === attemptedTitle,
          { timeout: 15_000 },
        );
        await titleInput.fill(attemptedTitle);
        await started;
        await titleInput.fill(latestTitle);
        await page.goBack();
        await page.waitForURL(base + "/studio/articles");
        await page.goForward();
        await page.waitForURL(editorURL);
        await expect(page.getByText("Loading draft…")).toBeVisible();
        release();
        await expect(titleInput).toHaveValue(latestTitle);
        await expect(
          page.getByText("Version conflict", { exact: true }),
        ).toHaveCount(0);
        await expect
          .poll(
            async () =>
              (await (await page.request.get(draftEndpoint)).json()).data.draft
                .title,
          )
          .toBe(latestTitle);
      } finally {
        release();
        await page.unroute(draftApi, heldAutosave);
      }
    }
    await page
      .getByLabel("Title", { exact: true })
      .fill("Private draft " + suffix);
    await content.click();
    await page.getByRole("button", { name: "Bold", exact: true }).click();
    await content.pressSequentially("A formatted paragraph");
    await expect(content.locator("strong")).toHaveText("A formatted paragraph");
    await content.press("End");
    await content.press("Enter");
    await page.getByRole("button", { name: "More formatting" }).click();
    await page.getByRole("button", { name: "Code block", exact: true }).click();
    await content.pressSequentially("const editorial = true;");
    await expect(content.locator("pre")).toContainText(
      "const editorial = true;",
    );
    await page
      .getByRole("button", { name: "Article settings", exact: true })
      .click();
    const panel = page.getByRole("complementary", { name: "Article settings" });
    await panel.getByLabel("Subtitle").fill("A private subtitle");
    await panel
      .getByLabel("Primary category")
      .selectOption({ label: names[0] });
    await panel
      .getByLabel("Series", { exact: true })
      .selectOption({ label: names[2] });
    await panel.getByLabel(names[1]!).check();
    const checkpointPath = "**/api/v1/admin/articles/*/checkpoint";
    await page.route(checkpointPath, (route) =>
      route.fulfill({
        status: 503,
        json: {
          success: false,
          error: {
            code: "SERVICE_UNAVAILABLE",
            message: "Revision temporarily unavailable.",
          },
        },
      }),
    );
    await panel.getByLabel("SEO description").fill("Private metadata");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Revision temporarily unavailable." }),
    ).toBeVisible();
    await page.unroute(checkpointPath);
    await page
      .getByRole("button", { name: "Retry revision save", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Revision 1 saved." }),
    ).toBeVisible();
    await scan(page);
    if (!process.env.CI)
      await page.screenshot({
        path: testInfo.outputPath("m3a-editor-desktop.png"),
        animations: "disabled",
      });
    await page.reload();
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
      "Private draft " + suffix,
    );
    await expect(content.locator("strong")).toHaveText("A formatted paragraph");

    const stale = await context.newPage();
    try {
      await stale.goto(editorURL);
      await expect(stale.getByLabel("Title", { exact: true })).toHaveValue(
        "Private draft " + suffix,
      );
      await page
        .getByLabel("Title", { exact: true })
        .fill("Current draft " + suffix);
      await expect(
        page.getByRole("status").filter({ hasText: /^Saved$/ }),
      ).toBeVisible();
      await stale.getByLabel("Title", { exact: true }).fill("Stale local edit");
      await expect(
        stale.getByRole("status").filter({ hasText: "Version conflict" }),
      ).toBeVisible();
      await expect(stale.getByLabel("Title", { exact: true })).toHaveValue(
        "Stale local edit",
      );
      await stale
        .getByRole("button", { name: "Reload saved draft", exact: true })
        .click();
      await expect(stale.getByRole("dialog")).toBeVisible();
      await stale
        .getByRole("button", { name: "Discard local edits and reload" })
        .click();
      await expect(stale.getByLabel("Title", { exact: true })).toHaveValue(
        "Current draft " + suffix,
      );
    } finally {
      await stale.close();
    }

    const articleId = new URL(editorURL).pathname.split("/").at(-2);
    let lostResponse = false;
    await page.route("**/api/v1/admin/articles/" + articleId, async (route) => {
      if (lostResponse || route.request().method() !== "PATCH") {
        await route.continue();
        return;
      }
      const accepted = await route.fetch();
      expect(accepted.status()).toBe(200);
      lostResponse = true;
      await route.abort();
    });
    await page
      .getByLabel("Title", { exact: true })
      .fill("Reconciled draft " + suffix);
    await expect(
      page.getByRole("status").filter({ hasText: /^Saved$/ }),
    ).toBeVisible();
    expect(lostResponse).toBe(true);
    await page.unroute("**/api/v1/admin/articles/" + articleId);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page
      .getByRole("button", { name: "Article settings", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog").getByLabel("Subtitle")).toHaveValue(
      "A private subtitle",
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    if (!process.env.CI)
      await page.screenshot({
        path: testInfo.outputPath("m3a-metadata-mobile.png"),
        animations: "disabled",
      });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await content.click();
    await content.press("Control+Home");
    await page.getByRole("button", { name: "More formatting" }).press("Enter");
    await page
      .getByRole("button", { name: "Insert table", exact: true })
      .click();
    await expect(content.locator("table")).toBeVisible();
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    await expect(
      page.getByRole("status").filter({ hasText: /^Saved$/ }),
    ).toBeVisible();

    await page.goto(base + "/studio/articles");
    await expect(
      page.getByRole("link", { name: "Reconciled draft " + suffix }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Duplicate draft" }).click();
    await page.getByRole("button", { name: "Duplicate", exact: true }).click();
    await expect(page).not.toHaveURL(editorURL);
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
      "Reconciled draft " + suffix,
    );
    const copyId = new URL(page.url()).pathname.split("/").at(-2);
    const copy = await page.request.get(
      base + "/api/v1/admin/articles/" + copyId,
    );
    const { slug } = (await copy.json()).data.draft;
    expect((await request.get(base + "/articles/" + slug)).status()).toBe(404);
    expect(
      (
        await page.request.get(base + "/studio/articles/" + copyId + "/preview")
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.get(base + "/studio/articles/" + copyId + "/preview")
      ).status(),
    ).toBe(404);

    const synthetic = await sharp({
      create: { width: 960, height: 510, channels: 3, background: "#536987" },
    })
      .png()
      .toBuffer();
    const uploadImage = (name: string) =>
      page
        .getByLabel("Image file")
        .setInputFiles({ name, mimeType: "image/png", buffer: synthetic });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(base + "/studio/media");
    await uploadImage("preview-" + suffix + ".png");
    await page
      .getByRole("button", { name: "Upload image", exact: true })
      .press("Enter");
    await expect(
      page.getByRole("status").filter({ hasText: "Image is ready." }),
    ).toBeVisible();
    const thumbnail = page
      .getByRole("listitem")
      .filter({ hasText: "preview-" + suffix })
      .locator("img");
    await expect
      .poll(() =>
        thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(1);
    const asset = await thumbnail.getAttribute("src");
    if (!asset) throw Error("Expected a private image URL.");
    const assetURL = new URL(asset, base);
    expect(assetURL.origin).toBe(base);
    expect((await request.get(assetURL.href)).status()).toBe(401);
    expect(
      (
        await page.request.get(
          base +
            "/_next/image?url=" +
            encodeURIComponent(assetURL.pathname + assetURL.search) +
            "&w=640&q=75",
        )
      ).status(),
    ).toBe(400);
    await scan(page);
    if (!process.env.CI)
      await page.screenshot({
        path: testInfo.outputPath("m3b-media-desktop.png"),
        animations: "disabled",
      });
    await page.goto(editorURL);
    await content.click();
    await content.press("Control+End");
    async function chooseImage(label: string, caption?: string) {
      await page.getByRole("button", { name: label, exact: true }).click();
      const picker = page.getByRole("dialog", { name: label, exact: true });
      await picker
        .getByRole("listitem")
        .filter({ hasText: "preview-" + suffix })
        .getByRole("button", { name: "Choose image" })
        .press("Enter");
      if (caption) {
        await picker.getByLabel("Alt text").fill("Synthetic editorial image");
        await picker.getByLabel("Caption").fill(caption);
      }
      await picker
        .getByRole("button", { name: "Use selected image" })
        .press("Enter");
    }
    await chooseImage("Insert image", "Private image caption");
    await expect(content.getByText("Private image caption")).toBeVisible();
    await page
      .getByRole("button", { name: "Article settings", exact: true })
      .click();
    await chooseImage("Choose cover image");
    await page
      .getByLabel("Cover alt text")
      .filter({ visible: true })
      .fill("Synthetic cover image");
    await chooseImage("Choose SEO social image");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(
      page.getByRole("status").filter({ hasText: /Revision 2 saved/ }),
    ).toBeVisible();
    await page.reload();
    await expect(content.getByText("Private image caption")).toBeVisible();
    await page.getByRole("link", { name: "Preview saved draft" }).click();
    await expect(page).toHaveURL(/\/studio\/articles\/[a-f0-9]{24}\/preview$/);
    const inline = page
      .getByRole("article")
      .getByRole("img", { name: "Synthetic editorial image" });
    await inline.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        inline.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(1);
    await expect(
      page.getByRole("img", { name: "Synthetic cover image" }),
    ).toBeVisible();
    await expect(page.getByText("Private image caption")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await scan(page);
    if (!process.env.CI)
      await page.screenshot({
        path: testInfo.outputPath("m3b-preview-mobile.png"),
        animations: "disabled",
        fullPage: true,
      });
    await page.getByRole("link", { name: "Return to editor" }).click();
    await expect(content.getByText("Private image caption")).toBeVisible();
    await page.goto(base + "/studio/media");
    const used = page
      .getByRole("listitem")
      .filter({ hasText: "preview-" + suffix });
    await used.getByRole("button", { name: "Delete image" }).click();
    await page.getByRole("button", { name: "Confirm deletion" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "This image is in use" }),
    ).toBeVisible();
    await uploadImage("unused-" + suffix + ".png");
    await page
      .getByRole("button", { name: "Upload image", exact: true })
      .click();
    const unused = page
      .getByRole("listitem")
      .filter({ hasText: "unused-" + suffix });
    await unused.getByRole("button", { name: "Delete image" }).click();
    await page.getByRole("button", { name: "Confirm deletion" }).click();
    await expect(unused).toHaveCount(0, { timeout: 12_000 });

    await page.goto(base + "/studio/content/categories");
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("button", { name: "Delete category" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /retained revisions/ }),
    ).toBeVisible();

    await page.goto(editorURL);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page
      .getByRole("button", { name: "Publish article", exact: true })
      .click();
    const publishDialog = page.getByRole("dialog", {
      name: "Publish article?",
    });
    await expect(
      publishDialog.getByText("Selected · checked on publication"),
    ).toBeVisible();
    if (!process.env.CI)
      await page.screenshot({
        path: testInfo.outputPath("m3c-publish-desktop.png"),
        animations: "disabled",
      });
    let publicationKey: string | undefined;
    await page.route(
      "**/api/v1/admin/articles/*/publish",
      async (route) => {
        publicationKey = route.request().postDataJSON().requestKey;
        await route.abort();
      },
      { times: 1 },
    );
    await publishDialog
      .getByRole("button", { name: "Confirm publication" })
      .click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Publication could not be confirmed." }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Publish article", exact: true })
      .click();
    const confirmedRequest = page.waitForRequest(
      (request) =>
        request.url().endsWith("/publish") && request.method() === "POST",
    );
    await publishDialog
      .getByRole("button", { name: "Confirm publication" })
      .click();
    expect(publicationKey).toBeTruthy();
    expect((await confirmedRequest).postDataJSON().requestKey).toBe(
      publicationKey,
    );
    await expect(
      page.getByRole("status").filter({ hasText: "Article is published." }),
    ).toBeVisible({ timeout: 20_000 });
    const liveLink = page.getByRole("link", { name: "View published article" });
    const previousPath = await liveLink.getAttribute("href");
    if (!previousPath) throw Error("Missing canonical publication path");
    const users = authCollections(db).users;
    const reader = {
      _id: readerId,
      email: "community-" + suffix + "@example.test",
      emailNormalized: "community-" + suffix + "@example.test",
      displayName: "Community reader",
      role: "READER" as const,
      status: "ACTIVE" as const,
      emailVerifiedAt: new Date(),
      authVersion: 1,
      commentRestricted: false,
      historyEnabled: false,
      historyGeneration: 0,
      notificationPreferences: { replies: false },
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await users.insertOne(reader);
    const raw = await createAuthService(db, client, settings).establish(reader);
    if (!raw) throw Error("Reader session was not established");
    const readerContext = await context.browser()!.newContext({
      viewport: { width: 390, height: 844 },
      colorScheme: "dark",
      bypassCSP: true,
    });
    try {
      await readerContext.addCookies([
        {
          name: "blogsy_session_local",
          value: raw,
          url: base,
          httpOnly: true,
          sameSite: "Lax",
        },
      ]);
      const readerPage = await readerContext.newPage();
      await readerPage.goto(base + previousPath);
      await expect(
        readerPage.getByRole("progressbar", { name: "Reading progress" }),
      ).toHaveCount(0);
      const copyCode = readerPage
        .getByRole("button", { name: "Copy code" })
        .first();
      await copyCode.click();
      await expect(copyCode.locator("..").getByRole("status")).toHaveText(
        /Code copied|Could not copy/,
      );
      await readerPage
        .getByRole("button", { name: "Save article", exact: true })
        .click();
      await expect(
        readerPage.getByRole("button", { name: "Saved", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await readerPage.getByRole("button", { name: /Like article/ }).click();
      await expect(
        readerPage.getByRole("button", { name: /Liked/ }),
      ).toHaveAttribute("aria-pressed", "true");
      const firstComment = "First community comment " + suffix;
      await readerPage.getByLabel("Write a comment").fill(firstComment);
      await readerPage.getByRole("button", { name: "Post comment" }).click();
      await expect(
        readerPage
          .getByRole("status")
          .filter({ hasText: "Comment submitted for moderation." }),
      ).toBeVisible();
      expect(
        await (await request.get(base + previousPath)).text(),
      ).not.toContain(firstComment);
      await readerPage.goto(base + "/my-library/discussions");
      await expect(
        readerPage.getByText(firstComment, { exact: true }),
      ).toBeVisible();
      const moderation = await context.newPage();
      try {
        await moderation.goto(base + "/studio/community/discussions");
        const entry = moderation
          .getByRole("listitem")
          .filter({ hasText: firstComment });
        await entry
          .getByRole("button", { name: "Approve", exact: true })
          .click();
        await moderation
          .getByRole("form", { name: "Approve comment" })
          .getByLabel("Reason")
          .fill("Verified browser discussion");
        await moderation
          .getByRole("button", { name: "Confirm decision" })
          .click();
        await expect(
          moderation
            .getByRole("status")
            .filter({ hasText: "Decision recorded." }),
        ).toBeVisible();
      } finally {
        await moderation.close();
      }
      await readerPage.goto(base + previousPath);
      await expect(
        readerPage.getByText(firstComment, { exact: true }),
      ).toBeVisible();
      const anchor = await readerPage
        .getByText(firstComment, { exact: true })
        .locator("..")
        .getAttribute("id");
      if (!anchor?.startsWith("comment-"))
        throw Error("Missing comment anchor");
      await readerPage.goto(
        base + previousPath + "?comment=" + anchor.slice(8),
      );
      const viewAll = readerPage.getByRole("link", {
        name: "View all comments",
      });
      await expect(viewAll).toBeVisible();
      const thread = readerPage
        .getByRole("listitem")
        .filter({ hasText: firstComment })
        .first();
      const postReply = async (text: string) => {
        await thread
          .getByRole("button", { name: "Reply", exact: true })
          .first()
          .click();
        const reply = thread.getByRole("textbox", { name: /^Reply to/ });
        await reply.fill(text);
        await thread.getByRole("button", { name: "Post reply" }).click();
        await expect(reply).toHaveCount(0);
      };
      await postReply("First visible reply " + suffix);
      await thread.getByRole("button", { name: /^Show replies/ }).click();
      await expect(
        thread.getByText("First visible reply " + suffix),
      ).toBeVisible();
      await postReply("Approved reply while expanded " + suffix);
      await expect(
        thread.getByText("Approved reply while expanded " + suffix),
      ).toBeVisible();
      await expect(viewAll).toBeVisible();
      await users.updateOne(
        { _id: readerId },
        { $set: { commentTrusted: false } },
      );
      await postReply("Private pending reply " + suffix);
      await expect(
        readerPage
          .getByRole("status")
          .filter({ hasText: "Comment submitted for moderation." }),
      ).toBeVisible();
      await expect(
        thread.getByText("Private pending reply " + suffix),
      ).toHaveCount(0);
      expect(
        await (await request.get(base + previousPath)).text(),
      ).not.toContain("Private pending reply " + suffix);
      await scan(readerPage);
      expect(
        await readerPage.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(390);
      await readerPage.goto(base + "/my-library/saved");
      await expect(
        readerPage.getByRole("link", { name: "Reconciled draft " + suffix }),
      ).toBeVisible();
      await readerPage
        .getByRole("button", { name: "Remove", exact: true })
        .click();
      await expect(readerPage.getByText("Nothing here yet")).toBeVisible();
    } finally {
      await readerContext.close();
    }
    const guest = await context.browser()!.newContext({
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
      colorScheme: "dark",
    });
    try {
      const reading = await guest.newPage();
      expect((await reading.goto(base + previousPath))?.status()).toBe(200);
      await expect(
        reading.getByRole("heading", { name: "Reconciled draft " + suffix }),
      ).toBeVisible();
      await expect(reading.getByText("Private image caption")).toBeVisible();
      await expect(reading.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        base + previousPath,
      );
      const structuredData = await reading
        .locator('script[type="application/ld+json"]')
        .textContent();
      expect(JSON.parse(structuredData ?? "{}").headline).toBe(
        "Reconciled draft " + suffix,
      );
      expect(
        await reading.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(390);
      if (!process.env.CI)
        await reading.screenshot({
          path: testInfo.outputPath("m3c-reading-mobile.png"),
          animations: "disabled",
          fullPage: true,
        });
      await reading.goto(base + "/");
      await expect(
        reading.getByRole("link", { name: "Reconciled draft " + suffix }),
      ).toBeVisible();
      await reading.goto(base + "/search?q=" + suffix);
      await expect(
        reading.getByRole("link", { name: "Reconciled draft " + suffix }),
      ).toBeVisible();
      await reading.goto(base + "/topics");
      await reading.getByRole("link", { name: names[0] }).click();
      await expect(
        reading.getByRole("link", { name: "Reconciled draft " + suffix }),
      ).toBeVisible();
      await page
        .getByLabel("Title", { exact: true })
        .fill("Published update " + suffix);
      await page
        .getByRole("button", { name: "Article settings", exact: true })
        .click();
      const nextPath = "/articles/updated-" + suffix;
      await page
        .getByRole("complementary", { name: "Article settings" })
        .getByLabel("URL slug")
        .fill("updated-" + suffix);
      await page
        .getByRole("button", { name: "Save draft", exact: true })
        .click();
      await expect(
        page.getByText("Published with unpublished changes"),
      ).toBeVisible();
      await reading.goto(base + previousPath);
      await expect(
        reading.getByRole("heading", { name: "Reconciled draft " + suffix }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Publish update", exact: true })
        .click();
      await page.getByRole("button", { name: "Confirm publication" }).click();
      await expect(
        page
          .getByRole("status")
          .filter({ hasText: "Article update is published." }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        page.getByRole("button", { name: "Publish update", exact: true }),
      ).toBeFocused();
      await expect(liveLink).toHaveAttribute("href", nextPath, {
        timeout: 20_000,
      });
      const older = await request.get(base + previousPath, { maxRedirects: 0 });
      expect(older.status()).toBe(308);
      expect(older.headers().location).toBe(nextPath);
      const discussionQuery = "?comment=" + articleId + "&view=1&view=2";
      const deepLink = await request.get(
        base + previousPath + discussionQuery,
        {
          maxRedirects: 0,
        },
      );
      expect(deepLink.status()).toBe(308);
      expect(deepLink.headers().location).toBe(nextPath + discussionQuery);
      const onlineReading = await context.newPage();
      try {
        const recorded = onlineReading.waitForResponse(
          (response) =>
            response
              .url()
              .endsWith("/api/v1/articles/" + articleId + "/view") &&
            response.request().method() === "POST",
        );
        await onlineReading.goto(base + nextPath);
        await expect(
          onlineReading.getByRole("heading", {
            name: "Published update " + suffix,
          }),
        ).toBeVisible();
        expect((await recorded).status()).toBe(204);
        await scan(onlineReading);
      } finally {
        await onlineReading.close();
      }
      await page
        .getByRole("button", { name: "Unpublish", exact: true })
        .click();
      await page.getByRole("button", { name: "Confirm unpublish" }).click();
      await expect(
        page.getByRole("status").filter({ hasText: "Article is unpublished." }),
      ).toBeVisible({ timeout: 20_000 });
      for (const path of [previousPath, nextPath])
        expect((await request.get(base + path)).status()).toBe(404);
      for (const path of ["/rss.xml", "/sitemap.xml", "/search?q=" + suffix])
        expect(await (await request.get(base + path)).text()).not.toContain(
          "Published update " + suffix,
        );
    } finally {
      await guest.close();
    }

    const currentApi = base + "/api/v1/admin/articles/" + articleId;
    const beforePublish = (await (await page.request.get(currentApi)).json())
      .data;
    const csrfToken = (
      await (await page.request.get(base + "/api/v1/auth/csrf")).json()
    ).data.token;
    let remoteSave: Promise<number> | undefined;
    await page.route(
      currentApi,
      async (route) => {
        if (route.request().method() === "GET") {
          remoteSave = page.request
            .patch(currentApi, {
              headers: { Origin: base, "X-CSRF-Token": csrfToken },
              data: {
                expectedDraftVersion: beforePublish.draftVersion,
                draft: {
                  ...beforePublish.draft,
                  title: "Saved in another tab " + suffix,
                },
              },
            })
            .then((response) => response.status());
          await remoteSave;
        }
        await route.continue();
      },
      { times: 1 },
    );
    await page
      .getByRole("button", { name: "Publish article", exact: true })
      .click();
    await page.getByRole("button", { name: "Confirm publication" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Article is published." }),
    ).toBeVisible();
    expect(await remoteSave).toBe(200);
    await page
      .getByLabel("Title", { exact: true })
      .fill("Unsaved in this tab " + suffix);
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Version conflict" }),
    ).toBeVisible();
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
      "Unsaved in this tab " + suffix,
    );
    const finalDraft = (await (await page.request.get(currentApi)).json()).data
      .draft;
    expect(finalDraft.title).toBe("Saved in another tab " + suffix);

    await page.reload();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page
      .getByRole("button", { name: "Schedule publication", exact: true })
      .click();
    const scheduling = page.getByRole("dialog", {
      name: "Schedule publication",
    });
    await scheduling
      .getByLabel("Local date and time")
      .fill(new Date(Date.now() + 3_600_000).toISOString().slice(0, 16));
    await scheduling.getByLabel("Timezone", { exact: true }).fill("UTC");
    await scan(page);
    await scheduling.getByRole("button", { name: "Confirm schedule" }).click();
    await expect(
      page.getByText("Schedule saved.", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Cancel schedule", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Cancel schedule?" })
      .getByRole("button", { name: "Cancel schedule" })
      .click();
    await expect(
      page.getByText("Schedule canceled.", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);

    const title = page.getByLabel("Title", { exact: true });
    await page.route("**/api/v1/admin/ai/writing", (route) =>
      route.fulfill({
        json: { success: true, data: { items: ["Reviewed title " + suffix] } },
      }),
    );
    const writing = page.getByRole("button", { name: "Writing assistant" });
    await writing.click();
    const preview = page.getByRole("dialog", { name: "Writing assistant" });
    await preview.getByLabel("Writing task").selectOption("TITLES");
    await preview
      .getByLabel("Instructions or tone")
      .fill("Suggest a title for a software article");
    await preview.getByRole("button", { name: "Generate preview" }).click();
    await expect(
      preview.getByText("Reviewed title " + suffix, { exact: true }),
    ).toBeVisible();
    await expect(title).toHaveValue("Saved in another tab " + suffix);
    await scan(page);
    await preview.getByRole("button", { name: "Use as title" }).click();
    await expect(title).toHaveValue("Reviewed title " + suffix);
    await expect(writing).toBeFocused();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect
      .poll(
        async () =>
          (await (await page.request.get(currentApi)).json()).data.draft.title,
      )
      .toBe("Reviewed title " + suffix);

    await page.goto(base + "/studio/articles/" + articleId + "/revisions");
    await expect(
      page.getByRole("heading", { name: "Revision history" }),
    ).toBeVisible();
    const revision = page
      .getByRole("link", { name: "Preview revision" })
      .first();
    await revision.click();
    await expect(page.getByText(/Retained revision/)).toBeVisible();

    await page.goto(base + "/studio/ideas");
    await page.emulateMedia({ colorScheme: "light" });
    await page.getByRole("button", { name: "New idea" }).click();
    await page.getByLabel("Idea title").fill("Browser idea " + suffix);
    await page.getByLabel("Private notes").fill("A short editorial plan.");
    await page.getByRole("button", { name: "Save idea" }).click();
    await expect(
      page.getByRole("heading", { name: "Browser idea " + suffix }),
    ).toBeVisible();
    await scan(page);
    await page
      .getByRole("button", { name: "Create draft", exact: true })
      .click();
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
      "Browser idea " + suffix,
    );
    await page.goto(base + "/studio/articles");
    const ideaRow = page
      .getByRole("listitem")
      .filter({ hasText: "Browser idea " + suffix });
    await ideaRow.getByRole("button", { name: "Archive", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Archive article?" })
      .getByRole("button", { name: "Archive", exact: true })
      .click();
    await expect(ideaRow.getByText("Archived", { exact: true })).toBeVisible();
    await ideaRow.getByRole("button", { name: "Restore article" }).click();
    await page
      .getByRole("dialog", { name: "Restore as a private draft?" })
      .getByRole("button", { name: "Restore draft" })
      .click();
    await expect(
      ideaRow.getByRole("link", { name: "Browser idea " + suffix }),
    ).toBeVisible();
  } finally {
    const articles = db.collection("articles");
    const articleIds = (
      await articles
        .find({ authorId: owner }, { projection: { _id: 1 } })
        .toArray()
    ).map((row) => row._id);
    await Promise.all([
      articles.deleteMany({ authorId: owner }),
      db
        .collection("articleMetricsDaily")
        .deleteMany({ articleId: { $in: articleIds } }),
      ...[
        "articleRevisions",
        "articleSlugs",
        "publicationOperations",
        "seriesMemberships",
      ].map((collection) =>
        db
          .collection(collection)
          .deleteMany({ articleId: { $in: articleIds } }),
      ),
      ...kinds.map((kind, index) =>
        db.collection(kind).deleteMany({ name: names[index] }),
      ),
      ...["sessions", "authTokens", "mfaRecoveryCodes"].map((collection) =>
        db.collection(collection).deleteMany({ userId: owner }),
      ),
      db.collection("activityLogs").deleteMany({ actorId: owner }),
      db.collection("editorialIdeas").deleteMany({ ownerId: owner }),
      db.collection("jobs").deleteMany({
        type: "ARTICLE_PUBLISH",
        articleId: { $in: articleIds },
      }),
      db.collection("users").deleteOne({ _id: owner }),
      db.collection("users").deleteOne({ _id: readerId }),
      db.collection("sessions").deleteMany({ userId: readerId }),
      db.collection("bookmarks").deleteMany({ userId: readerId }),
      db.collection("reactions").deleteMany({ userId: readerId }),
      db.collection("comments").deleteMany({ authorId: readerId }),
      db.collection("notifications").deleteMany({ recipientId: readerId }),
    ]);
    await client.close();
  }
});
