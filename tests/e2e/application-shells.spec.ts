import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import axe from "axe-core";

const development = "http://127.0.0.1:4174";

test("shows guest navigation, publication links, and a working skip link", async ({
  page,
}) => {
  await page.goto("/");
  const header = page.getByRole("banner");
  const footer = page.getByRole("navigation", { name: "Footer" });
  await expect(header.getByRole("link", { name: "Blogsy" })).toBeVisible();
  for (const item of [
    "Articles",
    "Topics",
    "Series",
    "About",
    "Search",
    "Sign in",
  ]) {
    await expect(
      header.getByRole("link", { name: item, exact: true }),
    ).toBeVisible();
  }
  await expect(
    header.getByRole("button", { name: "Reader account" }),
  ).toHaveCount(0);
  for (const item of [
    "Articles",
    "Topics",
    "Series",
    "About",
    "Newsletter",
    "Contact",
    "Support",
    "Help",
    "Privacy policy",
    "Terms of use",
    "Community guidelines",
  ]) {
    await expect(
      footer.getByRole("link", { name: item, exact: true }),
    ).toHaveAttribute("href", /^\//);
  }
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await footer.getByRole("link", { name: "Privacy policy" }).click();
  await expect(
    page.getByRole("heading", { name: "Privacy policy" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "The publication’s privacy policy has not been published yet.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("link", { name: "Browse articles" }),
  ).toHaveAttribute("href", "/articles");
});

test("supports keyboard focus, Escape, and destination selection in the public drawer", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Open publication menu" });
  const dialog = page.getByRole("dialog", { name: "Publication menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
  await expect(dialog).toHaveCSS("width", "320px");
  await page.screenshot({
    path: testInfo.outputPath("publication-drawer-390.png"),
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
  await expect(dialog).toHaveCSS("animation-name", "none");
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("link", { name: "Articles" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();

  await menu.click();
  await dialog.getByRole("link", { name: "Topics" }).click();
  await expect(page).toHaveURL(/\/topics$/);
  await expect(dialog).toBeHidden();
  await menu.click();
  await expect(dialog.getByRole("link", { name: "Topics" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(dialog).toBeHidden();
  await expect(
    page
      .getByRole("navigation", { name: "Publication" })
      .getByRole("link", { name: "Topics" }),
  ).toHaveAttribute("aria-current", "page");
});

test("keeps the theme through reader and administrator authentication layouts", async ({
  page,
}) => {
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /hydrat/i.test(message.text()))
      hydrationErrors.push(message.text());
  });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await page.getByRole("combobox", { name: "Theme" }).selectOption("dark");
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "About Blogsy" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/sign-up$/);
  await expect(page.getByRole("combobox", { name: "Theme" })).toHaveValue(
    "dark",
  );
  await page.goto("/studio/sign-in");
  await expect(
    page.getByRole("heading", { name: "Sign in to Studio" }),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "About Blogsy" }),
  ).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Studio" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Theme" })).toHaveValue(
    "dark",
  );
  await page.getByRole("combobox", { name: "Theme" }).selectOption("system");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await page.goto(`${development}/studio/mfa`);
  await expect(
    page.getByRole("heading", { name: "Two-factor authentication" }),
  ).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Studio" })).toHaveCount(0);
  expect(hydrationErrors).toEqual([]);
});

test("uses the reader shell with active Library destinations and account navigation", async ({
  page,
}) => {
  await page.goto(`${development}/my-library`);
  const navigation = page.getByRole("navigation", {
    name: "My Library",
    exact: true,
  });
  await expect(
    navigation.getByRole("link", { name: "Overview" }),
  ).toHaveAttribute("aria-current", "page");
  await navigation.getByRole("link", { name: "Saved articles" }).click();
  await expect(
    navigation.getByRole("link", { name: "Saved articles" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "Saved articles" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Notifications" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reader account" }).click();
  await page
    .getByRole("banner")
    .getByRole("link", { name: "Account settings" })
    .click();
  await expect(page).toHaveURL(/\/my-library\/settings$/);
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Account settings" }),
  ).toBeHidden();
});

test("collapses the Studio sidebar and supports the tablet navigation drawer", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${development}/studio`);
  const sidebar = page.locator("#studio-sidebar");
  await expect(sidebar).toHaveCSS("width", "248px");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(sidebar).toHaveCSS("width", "72px");
  const expand = page.getByRole("button", { name: "Expand sidebar" });
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await expect(expand).toBeFocused();
  await expand.press("Enter");
  await expect(sidebar).toHaveCSS("width", "248px");

  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(sidebar).toHaveCSS("width", "72px");
  const trigger = page.getByRole("button", { name: "Open Studio menu" });
  const drawer = page.getByRole("dialog", { name: "Studio menu" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(drawer.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(drawer).toHaveCSS("width", "320px");
  await page.screenshot({
    path: testInfo.outputPath("studio-drawer-768.png"),
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await drawer.getByRole("link", { name: "Publishing" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("heading", { name: "Publishing" })).toBeVisible();
  await trigger.click();
  await expect(
    drawer.getByRole("link", { name: "Publishing" }),
  ).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 844 });
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .locator('[aria-current="page"]')
    .evaluate((element) => {
      element.textContent =
        "Publishing a multipart article with a substantially longer title";
    });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("separates editor, settings, and private preview layouts", async ({
  page,
}, testInfo) => {
  // The development server compiles each editor route on its first request.
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${development}/studio/articles/new`);
  await expect(
    page.getByRole("heading", { name: "New article" }),
  ).toBeVisible();
  const trigger = page.getByRole("button", { name: "Article settings" });
  await trigger.click();
  await expect(
    page.getByRole("complementary", { name: "Article settings" }),
  ).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
  await expect(page.getByRole("navigation", { name: "Studio" })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Article settings" });
  await expect(dialog.getByRole("textbox", { name: "Excerpt" })).toBeDisabled();
  await page.screenshot({
    path: testInfo.outputPath("editor-settings-390.png"),
    animations: "disabled",
    style: "nextjs-portal { display: none; }",
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.goto(`${development}/studio/articles/layout-example/edit`);
  const previewResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname ===
        "/studio/articles/layout-example/preview" &&
      Boolean(response.headers()["content-type"]?.includes("text/x-component")),
  );
  await page.getByRole("link", { name: "Preview", exact: true }).click();
  expect((await previewResponse).ok()).toBe(true);
  await expect(
    page.getByRole("heading", { name: "Article preview" }),
  ).toBeVisible();
  await expect(
    page.getByText("Private preview", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Return to editor" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit article" }),
  ).toBeVisible();
});

test("keeps workspace, editor, and challenge specimens out of production", async ({
  request,
}) => {
  const protectedRoutes = [
    "/studio",
    "/studio/articles",
    "/studio/articles/new",
    "/studio/articles/layout-example/edit",
    "/studio/articles/layout-example/preview",
    "/studio/mfa",
  ];
  const library = await request.get("/my-library", { maxRedirects: 0 });
  expect(library.status()).toBe(307);
  expect(library.headers()["location"]).toBe("/sign-in?returnTo=%2Fmy-library");
  for (const section of [
    "saved",
    "liked",
    "history",
    "discussions",
    "notifications",
  ]) {
    const path = "/my-library/" + section;
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers()["location"], path).toBe(
      "/sign-in?returnTo=" + encodeURIComponent(path),
    );
    expect(response.headers()["cache-control"], path).toContain("no-store");
  }
  for (const path of protectedRoutes) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text(), path).not.toMatch(
      /Layout preview|Private preview|Article settings/,
    );
  }
  for (const path of ["/", "/sign-in", "/sign-up", "/studio/sign-in"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    if (path !== "/")
      expect(response.headers()["cache-control"], path).toContain("no-store");
  }

  const specimen =
    /Reader activity is unavailable|Studio layout preview|Writing and publishing are unavailable in this layout preview|No draft is loaded in this layout preview|Component specimens with illustrative content/;
  for (const directory of ["client/.next/server", "client/.next/static"]) {
    const entries = await readdir(directory, {
      recursive: true,
      withFileTypes: true,
    });
    for (const entry of entries) {
      if (!entry.isFile() || !/\.(?:js|map|html|rsc)$/.test(entry.name))
        continue;
      // Next retains source text in server-only debugging maps.
      if (directory.endsWith("server") && entry.name.endsWith(".map")) continue;
      const path = join(entry.parentPath, entry.name);
      expect(await readFile(path, "utf8"), path).not.toMatch(specimen);
    }
  }
});

const shellRoutes = [
  { path: "/", capture: "publication", widths: [390, 768, 1440] },
  { path: "/sign-in", capture: "reader-auth", widths: [390, 1440] },
  { path: "/my-library/saved", capture: "library", widths: [390, 1440] },
  { path: "/studio", capture: "studio", widths: [768, 1440] },
  { path: "/studio/sign-in", capture: "studio-auth", widths: [390, 1440] },
  { path: "/studio/articles/new", capture: "editor", widths: [390, 1440] },
  {
    path: "/studio/articles/layout-example/preview",
    capture: "preview",
    widths: [1440],
  },
];

for (const theme of ["light", "dark"] as const) {
  test(`reflows each shell in ${theme}, captures reference sizes, and checks accessibility`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    for (const { path, capture, widths } of shellRoutes) {
      await page.goto(`${development}${path}`);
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
        if (widths.includes(width)) {
          await page.screenshot({
            path: testInfo.outputPath(`${capture}-${width}-${theme}.png`),
            fullPage: true,
            animations: "disabled",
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
      if (capture === "publication") {
        const newsletterFits = await page
          .getByRole("link", { name: "Newsletter", exact: true })
          .evaluate((link) => {
            const column = link.closest("section");
            return (
              column !== null &&
              link.getBoundingClientRect().right <=
                column.getBoundingClientRect().right
            );
          });
        expect(
          newsletterFits,
          "Newsletter stays inside its footer column",
        ).toBe(true);
      }
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "";
      });

      if (
        ["publication", "reader-auth", "studio", "editor"].includes(capture)
      ) {
        await page.setViewportSize({
          width: theme === "dark" ? 390 : 1440,
          height: 900,
        });
        await page.addScriptTag({ content: axe.source });
        const issues = await page.evaluate(async () => {
          const { axe } = window as Window & {
            axe?: Pick<typeof import("axe-core"), "run">;
          };
          if (!axe) throw new Error("Accessibility runner was not loaded");
          const result = await axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
            },
          });
          return result.violations.map(({ id, nodes }) => ({
            id,
            targets: nodes.map(({ target }) => target),
          }));
        });
        expect(issues, path).toEqual([]);
      }
    }
  });
}
