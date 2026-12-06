import { expect, test } from "@playwright/test";
import axeCore from "axe-core";

const url = "http://127.0.0.1:4174/design-system";

test("keeps the development specimens out of production", async ({
  request,
}) => {
  const response = await request.get("/design-system");
  expect(response.status()).toBe(404);
  expect(await response.text()).not.toContain(
    "Component specimens with illustrative content",
  );
});

test("keeps sample text readable when local font files are blocked", async ({
  page,
}) => {
  const blocked: string[] = [];
  await page.route("**/*.woff2", (route) => {
    blocked.push(route.request().url());
    return route.abort();
  });
  await page.goto(url);
  const heading = page.getByRole("heading", { name: "Blogsy design system" });
  await expect(heading).toBeVisible();
  expect(
    await heading.evaluate((element) => getComputedStyle(element).fontFamily),
  ).toMatch(/Georgia.*serif/i);
  expect(blocked.length).toBeGreaterThan(0);
});

test("follows system changes and restores an explicit theme with no hydration errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydrat|did not match/i.test(message.text())
    )
      errors.push(message.text());
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(url);
  const theme = page.getByRole("combobox", { name: "Theme", exact: true });
  await expect(theme).toHaveValue("system");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await theme.selectOption("dark");
  await page.reload();
  await expect(theme).toHaveValue("dark");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  expect(errors).toEqual([]);
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.reload();
  await expect(theme).toBeDisabled();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("exposes validation, keeps loading dimensions stable, and supports native controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  const invalid = page.getByRole("textbox", {
    name: "Article title",
    exact: true,
  });
  await expect(invalid).toHaveAttribute("aria-invalid", "true");
  await expect(invalid).toHaveAccessibleDescription(
    "Use a clear title. Enter an article title.",
  );
  const busy = page.getByRole("button", { name: "Saving draft" });
  await expect(busy).toBeDisabled();
  await expect(busy).toHaveAttribute("aria-busy", "true");
  expect((await busy.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("illustrative");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("illustrative");
  const toggle = page.getByRole("switch", { name: "Email updates" });
  await toggle.focus();
  await toggle.press("Space");
  await expect(toggle).toBeChecked();
});

test("supports keyboard tabs, focus restoration, and reduced motion in overlays", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  const saved = page.getByRole("tab", { name: "Saved" });
  await saved.focus();
  await saved.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "History" })).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "History" })).toBeVisible();
  const trigger = page.getByRole("button", { name: "Open dialog" });
  await trigger.focus();
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Component settings" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("textbox", { name: "Label" })).toBeFocused();
  await trigger.evaluate((element) => element.focus());
  await expect(dialog.getByRole("textbox", { name: "Label" })).toBeFocused();
  expect(
    await dialog.evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  const account = page.getByRole("button", { name: "Account options" });
  await account.focus();
  await account.press("Enter");
  await expect(
    page.getByRole("navigation", { name: "Account specimen" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await account.press("Enter");
  const accountNav = page.getByRole("navigation", { name: "Account specimen" });
  await accountNav.getByRole("link", { name: "Studio" }).click();
  await expect(accountNav).toBeHidden();
  await expect(page).toHaveURL(/#DS-08$/);

  await page.getByRole("button", { name: "Open navigation" }).click();
  const sheet = page.getByRole("dialog", { name: "Navigation" });
  await sheet.getByRole("link", { name: "Library" }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/#DS-07$/);
});

test("lets pointer and keyboard users dismiss a tooltip", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(url);
  const trigger = page.getByRole("button", { name: "About this specimen" });
  const tooltip = page.getByRole("tooltip");
  await trigger.hover();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();

  await page.getByRole("button", { name: "Filter options" }).hover();
  await trigger.hover();
  const triggerBox = await trigger.boundingBox();
  const tooltipBox = await tooltip.boundingBox();
  if (!triggerBox || !tooltipBox) throw new Error("Tooltip has no layout box");
  expect(tooltipBox.x).toBeGreaterThanOrEqual(0);
  expect(tooltipBox.x + tooltipBox.width).toBeLessThanOrEqual(320);
  const pointerX = triggerBox.x + triggerBox.width / 2;
  await page.mouse.move(pointerX, triggerBox.y + triggerBox.height - 1);
  await page.mouse.move(pointerX, tooltipBox.y + 6, { steps: 8 });
  await expect(tooltip).toBeVisible();

  await page.getByRole("button", { name: "Filter options" }).hover();
  await trigger.focus();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("keeps data and feedback semantics after a user interaction", async ({
  page,
}) => {
  await page.goto(url);
  const table = page.getByRole("table", { name: "Illustrative articles" });
  await expect(table).toBeVisible();
  await table.getByRole("button", { name: "Views" }).click();
  await expect(
    table.getByRole("columnheader", { name: "Views" }),
  ).toHaveAttribute("aria-sort", "ascending");
  await page
    .getByRole("searchbox", { name: "Search articles" })
    .fill("nothing to match");
  await expect(page.getByText("No results", { exact: true })).toBeVisible();
  await expect(page.getByText("Unavailable", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Show notification" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Example notification." }),
  ).toBeVisible();
});

test("loads local fonts, retains reflow at the requested widths, and scans both themes", async ({
  page,
}, testInfo) => {
  test.setTimeout(75000);
  await page.goto(url);
  const theme = page.getByRole("combobox", { name: "Theme", exact: true });
  await expect(theme).toBeEnabled();
  for (const width of [320, 390, 768, 1024, 1280, 1440, 1920, 2560]) {
    const height = width === 768 ? 1024 : width === 390 ? 844 : 900;
    await page.setViewportSize({ width, height });
    const bodySize = await page
      .locator(".ds-prose")
      .first()
      .evaluate((element) => getComputedStyle(element).fontSize);
    expect(bodySize).toBe(width >= 768 ? "19px" : "18px");
    for (const appearance of ["light", "dark"]) {
      await theme.selectOption(appearance);
      await expect(page.locator("html")).toHaveClass(
        new RegExp("\\b" + appearance + "\\b"),
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if ([390, 768, 1440].includes(width) && !process.env.CI) {
        await page.screenshot({
          path: testInfo.outputPath(`showcase-${width}-${appearance}.png`),
          fullPage: true,
          animations: "disabled",
        });
      }
      if (width === 390 || width === 1440) {
        await page.addScriptTag({ content: axeCore.source });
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
            targets: nodes.map((node) => node.target),
          }));
        });
        expect(issues).toEqual([]);
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  const fonts = await page.evaluate(async () => {
    const labels = document.querySelector<HTMLElement>(
      ".design-showcase .ds-ui",
    );
    const roles = [
      document.querySelector(".ds-masthead"),
      labels,
      document.querySelector(".ds-code"),
    ].filter((node) => node !== null);
    return Promise.all(
      roles.map(async (element) => {
        const family = getComputedStyle(element).fontFamily.split(",")[0];
        return {
          family,
          loaded: (await document.fonts.load("16px " + family)).length > 0,
        };
      }),
    );
  });
  expect(fonts).toHaveLength(3);
  expect(fonts.map((font) => font.family).join(" ")).toMatch(
    /Source Serif 4.*Geist.*Geist/i,
  );
  expect(fonts.every((font) => font.loaded)).toBe(true);
});
