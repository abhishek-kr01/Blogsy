import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import axeCore from "axe-core";

const dev = "http://127.0.0.1:4174";
const longArticle = "/articles/quiet-systems";

test("serves the fresh publication and keeps M1C specimens out of production", async ({
  request,
}) => {
  const home = await request.get("/?specimen=populated");
  expect(home.status()).toBe(200);
  expect(await home.text()).toContain("No articles published yet");
  const search = await request.get("/search?q=quiet");
  expect(await search.text()).toContain("Search is unavailable");
  for (const path of [
    longArticle,
    "/articles/small-notebooks",
    "/articles/small-review-checklists",
    "/design-system/experience",
    "/studio/mfa",
    "/studio/articles/layout-example/preview",
  ]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  const identity = await request.get("/sign-up?specimen=pending");
  expect(await identity.text()).not.toContain(
    "No account or email was created",
  );
  const fixtures =
    /Designing quiet systems that fail gracefully|Mira \(example reader\)|No account or email was created|This illustrative workspace requires additional permissions|Illustrative published version/;
  for (const directory of ["client/.next/server", "client/.next/static"]) {
    for (const entry of await readdir(directory, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (!entry.isFile() || !/\.(?:js|html|rsc|map)$/.test(entry.name))
        continue;
      if (directory.endsWith("server") && entry.name.endsWith(".map")) continue;
      const path = join(entry.parentPath, entry.name);
      expect(fixtures.test(await readFile(path, "utf8")), path).toBe(false);
    }
  }
});

test("keeps the empty homepage useful and accessible in both themes", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(
    "Ideas worth putting into practice.",
  );
  await expect(
    main.getByRole("link", { name: "Explore Articles" }),
  ).toHaveAttribute("href", "/articles");
  await expect(
    main.getByRole("link", { name: "About Blogsy", exact: true }),
  ).toHaveAttribute("href", "/about");
  for (const heading of [
    "Explore topics",
    "Technology & AI",
    "Why Blogsy?",
    "Meet the author",
    "Newsletter",
  ]) {
    await expect(
      main.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
  }
  await expect(main.getByText("No articles published yet")).toBeVisible();
  await expect(
    main.getByText("Subscriptions are temporarily unavailable.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    main.getByRole("heading", { name: /featured article|popular/i }),
  ).toHaveCount(0);
  await expect(main.getByText("Abhishek Kumar")).toHaveCount(0);

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (
        (colorScheme === "light" && width === 1440) ||
        (colorScheme === "dark" && width === 390)
      ) {
        await page.screenshot({
          path: testInfo.outputPath(`home-${colorScheme}.png`),
          fullPage: true,
          animations: "disabled",
        });
        await page.addScriptTag({ content: axeCore.source });
        const violations = await page.evaluate(async () => {
          const { axe } = globalThis as unknown as { axe: typeof axeCore };
          return (
            await axe.run(document, {
              runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
            })
          ).violations.map(({ id }) => id);
        });
        expect(violations).toEqual([]);
      }
    }
  }
});

test("presents collection filters, pagination and feedback on development data", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto(dev + "/articles");
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search articles" })
    .fill("missing phrase");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("No matching articles")).toBeVisible();
  for (const [query, state] of [
    ["specimen=error", "Could not load articles"],
    ["specimen=loading", "Loading articles"],
    ["specimen=empty", "No articles published yet"],
  ] as const) {
    await page.goto(dev + "/articles?" + query);
    await expect(page.getByText(state, { exact: true })).toBeVisible();
  }
});

test("preserves discovery selections on retry in both themes", async ({
  page,
}) => {
  const target =
    "/search?q=quiet&category=engineering&tag=systems&sort=latest&page=2";
  for (const [width, colorScheme] of [
    [390, "dark"],
    [1440, "light"],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme });
    await page.goto(target);
    await expect(
      page.getByRole("searchbox", { name: "Search articles" }),
    ).toHaveValue("quiet");
    await expect(page.getByLabel("Category")).toHaveValue("engineering");
    await expect(page.getByText("More filters (2 active)")).toBeVisible();
    await expect(page.getByLabel("Tag")).toHaveValue("systems");
    await expect(page.getByLabel("Sort by")).toHaveValue("latest");
    const retry = page.getByRole("link", { name: "Try again" });
    await expect(retry).toHaveAttribute("href", target);
    await retry.click();
    await expect(page.getByLabel("Tag")).toHaveValue("systems");
    await expect(
      page.getByText("Search is unavailable", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});

test("reads rich and short specimens and exercises the discussion states", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(dev + longArticle);
  await page.getByRole("link", { name: "Make recovery visible" }).click();
  await expect(page).toHaveURL(/#recovery$/);
  await expect(
    page.getByRole("table", { name: "Recovery signals" }),
  ).toBeVisible();
  await expect(page.getByText("Pinned comment")).toBeVisible();
  await expect(page.getByRole("list", { name: "Replies" })).toBeVisible();
  await page.goto(dev + longArticle + "?discussion=pending");
  await expect(page.getByText("Pending moderation")).toBeVisible();
  await page.goto(dev + longArticle + "?discussion=closed");
  await expect(page.getByText("Discussion closed")).toBeVisible();
  await page.goto(dev + "/articles/small-notebooks?discussion=empty");
  await expect(
    page.getByRole("main").locator("article > header + img"),
  ).toHaveCount(0);
  await expect(page.getByText("No comments yet")).toBeVisible();
  await page.goto(dev + "/articles/small-review-checklists");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "A review checklist for the work you do every week",
  );
  await expect(
    page.getByRole("main").locator("article > header p.ds-prose"),
  ).toHaveCount(0);
});

test("validates reader and Studio identity specimens without authentication", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto(dev + "/sign-up?specimen=normal");
  const displayName = page.getByLabel("Display name");
  await displayName.evaluate((field) => {
    field.addEventListener(
      "focus",
      () => {
        const description = field.getAttribute("aria-describedby");
        const error = description && document.getElementById(description);
        field.setAttribute(
          "data-error-at-focus",
          error ? "present" : "missing",
        );
      },
      { once: true },
    );
  });
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(displayName).toBeFocused();
  await expect(displayName).toHaveAttribute("data-error-at-focus", "present");
  await expect(page.getByLabel("Email address")).toHaveAttribute(
    "aria-describedby",
    "identity-email-error",
  );
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("specimen-only");
  await page.getByRole("button", { name: "Show password" }).first().click();
  await expect(password).toHaveAttribute("type", "text");
  await page.goto(dev + "/sign-up?specimen=pending");
  await expect(
    page.getByText("No account or email was created.", { exact: false }),
  ).toBeVisible();
  await page.goto(dev + "/studio/mfa");
  const code = page.getByRole("textbox", { name: "Authentication code" });
  await code.fill("100");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(code).toHaveAttribute("aria-invalid", "true");
  await code.fill("123456");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "Form fields checked",
  );
  await expect(page).toHaveURL(/\/studio\/mfa$/);
});

test("integrates Library, Studio, editor and version presentations", async ({
  page,
}) => {
  test.setTimeout(60_000);
  for (const [route, text] of [
    ["/my-library/saved?specimen=unavailable", "Article unavailable"],
    ["/my-library/saved?specimen=empty", "Nothing saved yet"],
    ["/studio", "No articles yet"],
    ["/studio?specimen=populated", "Illustrative count"],
    ["/studio/articles/layout-example/edit?specimen=saving", "Saving"],
    [
      "/studio/articles/layout-example/preview?version=live",
      "Illustrative published version",
    ],
  ] as const) {
    await page.goto(dev + route);
    await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
  }
});

test("checks portable native controls, overlays, forms, layout, and themes", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto(dev + "/");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  const open = page.getByRole("button", { name: "Open publication menu" });
  await open.click();
  const drawer = page.getByRole("dialog", { name: "Publication menu" });
  await expect(drawer).toBeVisible();
  await drawer.getByRole("combobox", { name: "Theme" }).selectOption("light");
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await page.goto(dev + "/design-system");
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  const date = page.getByLabel("Date", { exact: true });
  const time = page.getByLabel("Time", { exact: true });
  const list = page.locator("#sample-series");
  await list.fill("Quiet software");
  expect(
    await list.evaluate((element: HTMLInputElement) =>
      Array.from(element.list?.options ?? []).some(
        (option) => option.value === element.value,
      ),
    ),
  ).toBe(true);
  await date.fill("2026-12-04");
  await time.fill("12:10");
  await expect(date).toHaveValue("2026-12-04");
  await expect(time).toHaveValue("12:10");
  await page.goto(dev + "/studio/mfa");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByLabel("Authentication code")).toBeFocused();
  await page.goto(dev + longArticle);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

const experiences = [
  ["/?specimen=populated", "home"],
  ["/articles", "articles"],
  [longArticle + "?discussion=pending", "reading"],
  ["/sign-up", "signup"],
  ["/my-library/saved?specimen=unavailable", "library"],
  ["/studio?specimen=populated", "studio"],
  ["/studio/articles/layout-example/edit?specimen=saving", "editor"],
  ["/studio/articles/layout-example/preview", "preview"],
  ["/studio/mfa", "mfa"],
] as const;

for (const theme of ["light", "dark"] as const) {
  test(`checks M1C reflow, screenshots and accessibility in ${theme}`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(150_000);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    for (const [path, capture] of experiences) {
      await page.goto(dev + path);
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${theme}\\b`),
      );
      await expect(page.getByRole("main")).toHaveCount(1);
      for (const width of [320, 390, 768, 1024, 1280, 1440, 1920, 2560]) {
        await page.setViewportSize({
          width,
          height: width === 390 ? 844 : width === 768 ? 1024 : 900,
        });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
          `${path} at ${width}px`,
        ).toBeLessThanOrEqual(width);
        if (
          (theme === "dark" && width === 390) ||
          (theme === "light" && width === 1440) ||
          (width === 768 && ["reading", "studio"].includes(capture))
        ) {
          await page.screenshot({
            path: testInfo.outputPath(`${capture}-${width}-${theme}.png`),
            fullPage: true,
            animations: "disabled",
            caret: "initial",
            style: "nextjs-portal { display: none; }",
          });
        }
      }
      await page.setViewportSize({ width: 320, height: 844 });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${path} at 200%`,
      ).toBeLessThanOrEqual(320);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "";
      });
      if (["home", "reading", "signup", "studio", "mfa"].includes(capture)) {
        await page.setViewportSize({
          width: theme === "dark" ? 390 : 1440,
          height: 900,
        });
        await page.addScriptTag({ content: axeCore.source });
        const issues = await page.evaluate(async () => {
          const { axe } = window as Window & {
            axe?: Pick<typeof import("axe-core"), "run">;
          };
          if (!axe) throw new Error("Accessibility runner was not loaded");
          const { violations } = await axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
            },
          });
          return violations.map(({ id, nodes }) => [
            id,
            ...nodes.map((node) => node.target),
          ]);
        });
        expect(issues, path).toEqual([]);
      }
    }
  });
}
