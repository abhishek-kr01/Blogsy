import { expect, test } from "@playwright/test";
import { mongo } from "mongoose";
import { renderDocument } from "../../server/dist/modules/editorial/document.js";
import { fingerprint } from "../../server/dist/modules/editorial/service.js";
import { editorialCollections } from "../../server/dist/modules/editorial/store.js";

test("publishes canonical metadata and a consistent sitemap on the configured origin", async ({
  baseURL,
  page,
  request,
}) => {
  const origin = new URL(baseURL!).origin;
  const paths = ["/", "/articles", "/topics", "/series", "/about"];
  for (const path of paths) {
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      origin + path,
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /\S/,
    );
    const crawler = await request.get(path, {
      headers: { "user-agent": "Twitterbot/1.0" },
    });
    const head = (await crawler.text()).split("</head>")[0];
    expect(head).toContain('<meta name="robots" content="index, follow"');
    expect(head).toContain('rel="canonical" href="' + origin + path + '"');
  }
  await page.goto("/articles?utm_source=test");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    origin + "/articles",
  );
  const robots = await request.get("/robots.txt");
  const sitemap = await request.get("/sitemap.xml");
  const rss = await request.get("/rss.xml");
  expect(robots.ok() && sitemap.ok() && rss.ok()).toBe(true);
  const rules = await robots.text();
  expect(rules).toContain("Sitemap: " + origin + "/sitemap.xml");
  expect(rules).toContain("Disallow: /studio");
  expect(rules).toContain("Disallow: /my-library");
  const xml = await sitemap.text();
  for (const path of paths)
    expect(xml).toContain("<loc>" + origin + path + "</loc>");
  expect(xml).not.toMatch(/\/(?:studio|my-library|sign-in|search)(?:\/|<)/);
  expect(await rss.text()).toContain("<link>" + origin + "/</link>");
});

test("keeps authentication, private routes and non-indexable public variants excluded", async ({
  page,
  request,
}) => {
  for (const path of [
    "/sign-in",
    "/forgot-password",
    "/studio/sign-in",
    "/newsletter/confirm",
    "/search?q=private-test",
    "/articles?tag=engineering",
    "/topics?tagPage=2",
    "/series?page=2",
    "/articles/unknown-seo-test-draft",
    "/categories/unknown-seo-test-topic",
  ]) {
    await page.goto(path);
    const robots = page.locator('meta[name="robots"]');
    await expect(robots.first()).toHaveAttribute("content", /\bnoindex\b/);
    await expect(
      page.locator('meta[name="robots"]:not([content*="noindex"])'),
    ).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  }
  for (const path of ["/my-library", "/studio/articles/abc/preview"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  }
});

test("indexes live article and populated taxonomy detail while excluding a draft", async ({
  page,
  request,
}) => {
  const uri = process.env.BLOGSY_TEST_MONGODB_URI;
  test.skip(!uri, "Requires isolated MongoDB.");
  const origin = "http://127.0.0.1:4175";
  const client = new mongo.MongoClient(uri!);
  const { articles, revisions, slugs, taxonomy, memberships } =
    editorialCollections(client.db("blogsy_v2_test"));
  const articleId = new mongo.ObjectId();
  const draftId = new mongo.ObjectId();
  const revisionId = new mongo.ObjectId();
  const authorId = new mongo.ObjectId();
  const slug = "seo-article-" + articleId;
  const draftSlug = "seo-draft-" + draftId;
  const kinds = ["categories", "tags", "series"] as const;
  const terms = kinds.map((kind) => ({
    kind,
    id: new mongo.ObjectId(),
    slug: kind + "-seo-" + articleId,
  }));
  const [categoryId, tagId, seriesId] = terms.map(({ id }) => id);
  const date = new Date();
  const summary = {
    slug,
    title: "A published SEO fixture",
    excerpt: "An article excerpt for the feed.",
    categoryId: categoryId!,
    tagIds: [tagId!],
    seriesId: seriesId!,
    coverAssetId: null,
    featured: false,
    commentsEnabled: false,
  };
  const snapshot = {
    ...summary,
    ...renderDocument({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Published article body." }],
        },
      ],
    }),
    schemaVersion: 1 as const,
    subtitle: "",
    seo: {
      title: "Article SEO title",
      description: "Article SEO description.",
    },
  };
  const hash = fingerprint(snapshot);
  const baseArticle = {
    authorId,
    lifecycle: "ACTIVE" as const,
    draftVersion: 1,
    scheduleGeneration: 0,
    nextRevisionNo: 2,
    createdAt: date,
    updatedAt: date,
  };
  try {
    for (const term of terms) {
      await taxonomy(term.kind).insertOne({
        _id: term.id,
        name: term.kind + " SEO fixture " + articleId,
        nameNormalized: term.kind + " seo fixture " + articleId,
        slug: term.slug,
        description: "Published collection description.",
        active: true,
        referenceVersion: 0,
        createdAt: date,
        updatedAt: date,
      });
    }
    const termPaths = terms.map((term) => "/" + term.kind + "/" + term.slug);
    await page.goto(origin + termPaths[0]);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex, follow",
    );
    await articles.insertMany([
      { ...baseArticle, _id: draftId, draft: { ...snapshot, slug: draftSlug } },
      {
        ...baseArticle,
        _id: articleId,
        draft: snapshot,
        liveRevisionId: revisionId,
        liveSummary: {
          ...summary,
          publishedAt: date,
          updatedAt: date,
          fingerprint: hash,
        },
      },
    ]);
    await revisions.insertOne({
      _id: revisionId,
      articleId,
      revisionNo: 1,
      snapshot,
      fingerprint: hash,
      source: "PUBLISH",
      createdBy: authorId,
      createdAt: date,
    });
    await slugs.insertMany([
      { slug, articleId, kind: "CANONICAL", createdAt: date },
      {
        slug: draftSlug,
        articleId: draftId,
        kind: "RESERVED",
        createdAt: date,
      },
    ]);
    await memberships.insertOne({
      articleId,
      seriesId: seriesId!,
      position: 1,
    });
    const articlePath = "/articles/" + slug;
    const paths = [articlePath, ...termPaths];
    for (const path of paths) {
      expect((await page.goto(origin + path))?.status()).toBe(200);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        "index, follow",
      );
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        origin + path,
      );
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        "content",
        path === articlePath
          ? snapshot.seo.description
          : "Published collection description.",
      );
    }
    await page.goto(origin + articlePath + "?discussion=open");
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      origin + articlePath,
    );
    await expect(page).toHaveTitle("Article SEO title | Blogsy");
    const draftResponse = await request.get(origin + "/articles/" + draftSlug);
    expect(draftResponse.status()).toBe(404);
    expect(await draftResponse.text()).not.toContain('rel="canonical"');
    const sitemap = await (await request.get(origin + "/sitemap.xml")).text();
    for (const path of paths)
      expect(sitemap).toContain("<loc>" + origin + path + "</loc>");
    expect(sitemap).not.toContain(draftSlug);
    const rss = await (await request.get(origin + "/rss.xml")).text();
    expect(rss).toContain("<guid>" + origin + articlePath + "</guid>");
    expect(rss).not.toContain(draftSlug);
  } finally {
    await Promise.all([
      articles.deleteMany({ _id: { $in: [articleId, draftId] } }),
      revisions.deleteOne({ _id: revisionId }),
      slugs.deleteMany({ slug: { $in: [slug, draftSlug] } }),
      memberships.deleteOne({ articleId }),
      ...terms.map((term) => taxonomy(term.kind).deleteOne({ _id: term.id })),
    ]);
    await client.close();
  }
});

test("excludes the Render hostname while retaining the configured canonical", async ({
  baseURL,
  request,
}) => {
  const canonical = new URL("/", baseURL!).href;
  const custom = await request.get("/");
  expect(custom.headers()["x-robots-tag"]).toBeUndefined();
  const render = await request.get("/", {
    headers: { host: "blogsy-dgod.onrender.com" },
  });
  expect(render.ok()).toBe(true);
  expect(render.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect(await render.text()).toContain(
    'rel="canonical" href="' + canonical + '"',
  );
});
