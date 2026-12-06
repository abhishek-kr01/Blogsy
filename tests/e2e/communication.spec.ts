import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import axeCore from "axe-core";

const base = "http://127.0.0.1:4175";
test.skip(!process.env.BLOGSY_TEST_MONGODB_URI, "Requires isolated MongoDB.");

test("submits private contact and confirms a guest newsletter subscription", async ({
  page,
  request,
}) => {
  test.setTimeout(45_000);
  const email = randomUUID() + "@example.test";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(base + "/contact");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Message type").selectOption("BUG");
  await page.getByLabel("Subject").fill("Browser test report");
  await page
    .getByLabel("Message", { exact: true })
    .fill("A private test report.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByText("Message received", { exact: true }),
  ).toBeVisible();
  expect((await request.get(base + "/api/v1/admin/contact")).status()).toBe(
    401,
  );
  await page.goto(base + "/");
  const newsletter = page.getByRole("region", { name: "Newsletter" });
  await newsletter.getByLabel("Email address").fill(email);
  const consent = newsletter.getByRole("checkbox", {
    name: /agree to receive/,
  });
  await expect(consent).not.toBeChecked();
  await consent.check();
  await newsletter
    .getByRole("button", { name: "Subscribe", exact: true })
    .click();
  await expect(
    page.getByText("Check your inbox", { exact: true }),
  ).toBeVisible();
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const inbox = await request.get(
          "http://127.0.0.1:8025/messages?to=" + encodeURIComponent(email),
        );
        const messages = (await inbox.json()) as {
          subject: string;
          text: string;
        }[];
        link = messages
          .find(
            ({ subject }) =>
              subject === "Confirm your Blogsy newsletter subscription",
          )
          ?.text.match(/http[^\s]+#token=[\w-]{43}/)?.[0];
        return !!link;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  if (!link) throw Error("Missing confirmation link.");
  await page.goto(link);
  await page.getByRole("button", { name: "Confirm subscription" }).click();
  await expect(
    page.getByText("Your newsletter subscription is confirmed.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.addScriptTag({ content: axeCore.source });
  const violations = await page.evaluate(async () => {
    const { axe } = globalThis as unknown as { axe: typeof axeCore };
    const result = await axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
      },
    });
    return result.violations.map(({ id }) => id);
  });
  expect(violations).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
