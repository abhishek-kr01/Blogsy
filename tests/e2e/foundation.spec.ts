import { expect, test } from "@playwright/test";

test("serves HTML, framework assets, an optimized local image and Express endpoints from one origin", async ({
  page,
  request,
}) => {
  const html = await request.get("/");
  expect(html.status()).toBe(200);
  expect(html.headers()["content-type"]).toContain("text/html");
  expect(html.headers()["transfer-encoding"]).toBe("chunked");
  expect(html.headers()["x-content-type-options"]).toBe("nosniff");
  expect(html.headers()["x-frame-options"]).toBe("DENY");
  expect(html.headers()["x-request-id"]).toMatch(/^[\da-f-]{36}$/);
  expect(html.headers()["x-powered-by"]).toBeUndefined();
  const markup = await html.text();
  expect(markup).toMatch(/<h1[^>]*>Blogsy<\/h1>/);
  const scriptPath = markup.match(
    /<script src="(\/_next\/static\/[^"]+)"/,
  )?.[1];
  expect(scriptPath).toBeDefined();
  expect((await request.get(scriptPath!)).headers()["content-type"]).toMatch(
    /javascript/,
  );

  await page.goto("/");
  const image = page.locator("main img");
  const imageSource = await image.getAttribute("src");
  expect(imageSource).toMatch(/^\/_next\/image\?/);
  const imageResponse = await request.get(imageSource!);
  expect(imageResponse.status()).toBe(200);
  expect(imageResponse.headers()["content-type"]).toMatch(/^image\//);
  expect((await request.get("/favicon.svg")).status()).toBe(200);

  const live = await request.get("/health/live");
  expect(live.status()).toBe(200);
  expect(await live.json()).toEqual({ status: "ok" });
  const ready = await request.get("/health/ready");
  expect(ready.status()).toBe(503);
  expect(await ready.json()).toEqual({ status: "unavailable" });
  const missing = await request.get("/api/v1/missing");
  expect(missing.status()).toBe(404);
  expect(missing.headers()["content-type"]).toContain("application/json");
  expect((await missing.json()).requestId).toBe(
    missing.headers()["x-request-id"],
  );
});

test("navigates between route groups without replacing the document and receives an RSC response", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    document.documentElement.dataset.testDocument = "initial";
  });
  const flight = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/studio" &&
      Boolean(response.headers()["content-type"]?.includes("text/x-component")),
  );
  await page.getByRole("link", { name: "Studio" }).click();
  expect((await flight).ok()).toBe(true);
  await expect(
    page.getByRole("heading", { name: "Blogsy Studio" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "My Library" }).click();
  await expect(page.getByRole("heading", { name: "My Library" })).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute(
    "data-test-document",
    "initial",
  );
});

test("returns a true HTTP 404 and a permanent canonical redirect", async ({
  page,
  request,
}) => {
  const response = await page.goto("/unknown-blogsy-page");
  expect(response?.status()).toBe(404);
  expect(response?.headers()["content-type"]).toContain("text/html");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  const redirect = await request.get("/studio/", { maxRedirects: 0 });
  expect(redirect.status()).toBe(308);
  expect(redirect.headers().location).toBe("/studio");
});

test("honors the system theme and persists an explicit selection", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.getByRole("combobox", { name: "Theme" }).selectOption("light");
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Theme" })).toHaveValue(
    "light",
  );
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
});
