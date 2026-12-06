import { randomUUID, createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import axeCore from "axe-core";
import mongoose from "mongoose";
import sharp from "sharp";

const base = "http://127.0.0.1:4175";
const testMongo = process.env.BLOGSY_TEST_MONGODB_URI;
const password = "a long quiet passphrase";
const replacement = "another long quiet passphrase";

test.skip(
  !testMongo,
  "M2A browser journeys require the isolated loopback replica set.",
);

test("completes verification, reader sign-in and sign-out, and password recovery", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  const email = randomUUID() + "@example.test";
  const readMessage = async (
    subject: string,
    previousLink?: string,
    recipient = email,
  ) => {
    let text = "";
    await expect
      .poll(
        async () => {
          const response = await request.get(
            "http://127.0.0.1:8025/messages?to=" +
              encodeURIComponent(recipient),
          );
          const messages = (await response.json()) as {
            subject: string;
            text: string;
          }[];
          text =
            messages
              .filter(
                (message) =>
                  message.subject === subject &&
                  (!previousLink || !message.text.includes(previousLink)),
              )
              .at(-1)?.text ?? "";
          return Boolean(text);
        },
        { timeout: 15_000 },
      )
      .toBe(true);
    const link = text.match(/http[^\s]+#token=[A-Za-z0-9_-]{43}/)?.[0];
    if (!link) throw new Error("Expected a token link in email.");
    return link;
  };

  await page.setViewportSize({ width: 390, height: 840 });
  await page.goto(base + "/my-library");
  await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Fmy-library$/);
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByLabel("Display name")).toBeFocused();
  await expect(page.getByLabel("Display name")).toHaveAttribute(
    "aria-describedby",
    "reader-name-error",
  );
  await page.getByLabel("Display name").fill("Reader under test");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByRole("status")).toContainText("send a link");

  const originalVerification = await readMessage("Verify your Blogsy email");
  await page.getByRole("link", { name: "Resend verification" }).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send verification link" }).click();
  await expect(page.getByRole("status")).toContainText("send a link");
  const verification = await readMessage(
    "Verify your Blogsy email",
    originalVerification,
  );
  const landing = await request.get(base + "/verify-email");
  expect(landing.headers()["referrer-policy"]).toBe("no-referrer");
  expect(landing.headers()["cache-control"]).toContain("no-store");
  await page.goto(verification);
  await expect(
    page.getByRole("button", { name: "Verify email address" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Verify email address" }).click();
  await expect(page.getByLabel("Registration password")).toBeFocused();
  await expect(page.getByLabel("Registration password")).toHaveAttribute(
    "aria-describedby",
    "identity-password-error",
  );
  await page.getByLabel("Registration password").fill(password);
  await page.getByRole("button", { name: "Verify email address" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Your email is verified",
  );
  await expect(page).toHaveURL(/\/verify-email$/);

  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/my-library$/);
  await expect(
    page.getByRole("heading", { name: "Your reading space" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "My suggestions" }).click();
  await page
    .getByLabel("Type", { exact: true })
    .selectOption("ARTICLE_REQUEST");
  await page.getByLabel("Title", { exact: true }).fill("A reading request");
  await page
    .getByLabel("Suggestion", { exact: true })
    .fill("Please write about durable queues.");
  await page.getByRole("button", { name: "Submit suggestion" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Suggestion submitted privately." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "A reading request" }).click();
  await expect(
    page.getByText("Please write about durable queues.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "My Library" })
    .getByRole("link", { name: "Reading history" })
    .click();
  const history = page.getByRole("switch", { name: "Record reading history" });
  await expect(history).not.toBeChecked();
  const clearHistory = page.getByRole("button", { name: "Clear all history" });
  await expect(clearHistory).toBeEnabled();
  page.once("dialog", (dialog) => dialog.accept());
  await clearHistory.click();
  await expect(page.getByText("Reading history cleared.")).toBeVisible();
  await history.focus();
  await history.press("Space");
  await expect(history).toBeChecked();
  await expect(
    page.getByRole("status").filter({ hasText: "Preference saved." }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await history.focus();
  await history.press("Space");
  await expect(history).not.toBeChecked();
  await page
    .getByRole("navigation", { name: "My Library" })
    .getByRole("link", { name: "Account settings" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Account settings" }),
  ).toBeVisible();
  await page.getByLabel("Bio").fill("My locally verified profile");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Profile saved" }),
  ).toBeVisible();
  await expect(
    page.getByText("Current session", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Google sign-in is unavailable in this environment."),
  ).toBeVisible();
  const avatar = await sharp({
    create: { width: 64, height: 64, channels: 3, background: "#537c91" },
  })
    .png()
    .toBuffer();
  await page.getByLabel("Image file").setInputFiles({
    name: "avatar.png",
    mimeType: "image/png",
    buffer: avatar,
  });
  await page.getByRole("button", { name: "Upload avatar" }).click();
  await expect(
    page.getByRole("img", { name: "Your profile avatar" }),
  ).toBeVisible();
  const originalAvatar = await page
    .getByRole("img", { name: "Your profile avatar" })
    .getAttribute("src");
  await page.getByLabel("Image file").setInputFiles({
    name: "replacement.png",
    mimeType: "image/png",
    buffer: avatar,
  });
  let finishReplacement!: () => void;
  const replacementGate = new Promise<void>((resolve) => {
    finishReplacement = resolve;
  });
  await page.route(
    "**/api/v1/me/avatar",
    async (route) => {
      await replacementGate;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    await page.getByRole("button", { name: "Replace avatar" }).click();
    await expect(
      page.getByRole("button", { name: "Remove avatar" }),
    ).toBeDisabled();
  } finally {
    finishReplacement();
  }
  await expect(
    page.getByRole("img", { name: "Your profile avatar" }),
  ).not.toHaveAttribute("src", originalAvatar!);
  let finishRemoval!: () => void;
  const removal = new Promise<void>((resolve) => {
    finishRemoval = resolve;
  });
  await page.route(
    "**/api/v1/me/avatar",
    async (route) => {
      await removal;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    await page.getByRole("button", { name: "Remove avatar" }).click();
    await expect(
      page.getByRole("button", { name: "Replace avatar" }),
    ).toBeDisabled();
    await expect(page.getByLabel("Image file")).toBeDisabled();
  } finally {
    finishRemoval();
  }
  await expect(
    page.getByRole("img", { name: "Profile initials" }),
  ).toBeVisible();
  await page.goto(base);
  await page.getByRole("button", { name: "Reader account" }).click();
  await expect(page.getByText("Reader under test")).toBeVisible();
  const current = await page.request.get(base + "/api/v1/me");
  expect(current.status()).toBe(200);
  expect(current.headers()["cache-control"]).toContain("no-store");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("button", { name: "Reader account" }),
  ).toHaveCount(0);
  await expect
    .poll(async () => (await page.request.get(base + "/api/v1/me")).status())
    .toBe(401);

  await page.goto(base + "/forgot-password");
  await page.addScriptTag({ content: axeCore.source });
  const accessibility = await page.evaluate(async () => {
    const { axe } = globalThis as unknown as { axe: typeof axeCore };
    const result = await axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      },
    });
    return result.violations.map(({ id }) => id);
  });
  expect(accessibility).toEqual([]);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Request reset link" }).click();
  await expect(page.getByRole("status")).toContainText(
    "If an eligible account exists",
  );
  const reset = await readMessage("Reset your Blogsy password");

  await page.goto(base + "/reset-password#token=" + "x".repeat(43));
  const submit = async () => {
    await page.getByLabel("New password", { exact: true }).fill(replacement);
    await page.getByLabel("Confirm new password").fill(replacement);
    await page.getByRole("button", { name: "Set new password" }).click();
  };
  await submit();
  await expect(
    page.getByRole("alert").filter({ hasText: "This link" }),
  ).toContainText("invalid, expired, or already used");

  await page.goto(reset);
  await submit();
  await expect(page.getByRole("status")).toContainText(
    "Your password was reset",
  );
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(replacement);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/my-library$/);
  expect((await page.request.get(base + "/studio")).status()).toBe(404);

  await page.goto(base + "/forgot-password");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Request reset link" }).click();
  await expect(page.getByRole("status")).toContainText(
    "If an eligible account exists",
  );
  const expired = await readMessage("Reset your Blogsy password", reset);
  const raw = new URLSearchParams(new URL(expired).hash.slice(1)).get("token");
  if (!raw) throw new Error("Mail did not contain a recovery token");
  const mongo = new mongoose.mongo.MongoClient(testMongo!);
  try {
    await mongo
      .db()
      .collection("authTokens")
      .updateOne(
        { tokenDigest: createHash("sha256").update(raw).digest("base64url") },
        { $set: { expiresAt: new Date(Date.now() - 1000) } },
      );
    const session = (await page.context().cookies(base)).find(
      ({ name }) => name === "blogsy_session_local",
    );
    if (!session) throw new Error("Expected a reader session");
    await mongo
      .db()
      .collection("sessions")
      .updateOne(
        {
          tokenDigest: createHash("sha256")
            .update(session.value)
            .digest("base64url"),
        },
        { $set: { idleExpiresAt: new Date(0) } },
      );
  } finally {
    await mongo.close();
  }
  await page.goto(expired);
  await submit();
  await expect(
    page.getByRole("alert").filter({ hasText: "This link" }),
  ).toContainText("invalid, expired, or already used");
  await page.goto(base + "/my-library");
  await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Fmy-library$/);

  await page.goto(base + "/my-library/settings");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(replacement);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/my-library\/settings$/);
  const updatedEmail = randomUUID() + "@example.test";
  const emailForm = page.locator("form").filter({
    has: page.getByRole("button", { name: "Request email change" }),
  });
  await emailForm.getByLabel("New email address").fill(updatedEmail);
  await emailForm.getByLabel("Current password").fill(replacement);
  await emailForm.getByRole("button", { name: "Request email change" }).click();
  await expect(emailForm.getByRole("status")).toContainText(
    "confirmation link",
  );
  const change = await readMessage(
    "Confirm your new Blogsy email",
    undefined,
    updatedEmail,
  );
  await page.goto(change);
  await page.getByRole("button", { name: "Confirm new email address" }).click();
  await expect(page.getByRole("status")).toContainText("Email changed");
  expect((await page.request.get(base + "/api/v1/me")).status()).toBe(401);

  await page.goto(base + "/my-library/settings");
  await page.getByLabel("Email address").fill(updatedEmail);
  await page.getByLabel("Password", { exact: true }).fill(replacement);
  await page.getByRole("button", { name: "Sign in" }).click();
  const deletion = page.locator("form").filter({
    has: page.getByRole("button", { name: "Request account deletion" }),
  });
  await deletion.getByLabel("Type DELETE to confirm").fill("DELETE");
  await deletion.getByLabel("Current password").fill(replacement);
  await deletion
    .getByRole("button", { name: "Request account deletion" })
    .click();
  await expect(
    page.getByText("Your deletion request was accepted", { exact: false }),
  ).toBeVisible();
  expect((await page.request.get(base + "/api/v1/me")).status()).toBe(401);
});
