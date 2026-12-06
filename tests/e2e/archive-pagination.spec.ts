import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { mongo } from "mongoose";

const uri = process.env.BLOGSY_TEST_MONGODB_URI;
const base = "http://127.0.0.1:4175";
test.skip(!uri, "Requires isolated MongoDB.");

test("paginates Categories, Tags and Series without changing the other topic page", async ({
  page,
  request,
}) => {
  if (
    !uri ||
    !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/blogsy_v2_test\?replicaSet=[\w-]+$/.test(
      uri,
    )
  )
    throw Error("Use isolated loopback MongoDB.");
  const client = new mongo.MongoClient(uri);
  const db = client.db();
  const stamp = randomUUID();
  const now = new Date();
  const kinds = ["categories", "tags", "series"] as const;
  const makeTerms = (kind: (typeof kinds)[number]) =>
    Array.from({ length: 25 }, (_, i) => {
      const number = String(i + 1).padStart(2, "0");
      const name = "000 " + kind + " " + number;
      return {
        _id: new mongo.ObjectId(),
        name,
        nameNormalized: name,
        slug: kind + "-" + stamp + "-" + number,
        description: "",
        active: true,
      };
    });
  const terms = {
    categories: makeTerms("categories"),
    tags: makeTerms("tags"),
    series: makeTerms("series"),
  };
  const articles = terms.categories.map((category, i) => {
    const id = new mongo.ObjectId();
    const revisionId = new mongo.ObjectId();
    const summary = {
      slug: "pagination-" + stamp + "-" + i,
      title: "Pagination fixture " + i,
      excerpt: "",
      categoryId: category._id,
      tagIds: [terms.tags[i]!._id],
      seriesId: terms.series[i]!._id,
      coverAssetId: null,
      featured: false,
      commentsEnabled: true,
    };
    return {
      _id: id,
      lifecycle: "ACTIVE",
      liveRevisionId: revisionId,
      liveSummary: {
        ...summary,
        publishedAt: now,
        updatedAt: now,
        fingerprint: stamp,
      },
      snapshot: { ...summary, schemaVersion: 1 },
    };
  });
  try {
    await Promise.all(
      kinds.map((kind) => db.collection(kind).insertMany(terms[kind])),
    );
    await db.collection("articles").insertMany(
      articles.map(({ _id, lifecycle, liveRevisionId, liveSummary }) => ({
        _id,
        lifecycle,
        liveRevisionId,
        liveSummary,
      })),
    );
    await db.collection("articleRevisions").insertMany(
      articles.map((item) => ({
        _id: item.liveRevisionId,
        articleId: item._id,
        revisionNo: 1,
        fingerprint: stamp,
        snapshot: item.snapshot,
      })),
    );
    await db.collection("articleSlugs").insertMany(
      articles.map((item) => ({
        slug: item.liveSummary.slug,
        articleId: item._id,
        kind: "CANONICAL",
      })),
    );

    for (const kind of kinds) {
      const result = await (
        await request.get(base + "/api/v1/" + kind + "?page=2&limit=24")
      ).json();
      expect(result.data).toMatchObject({ page: 2, limit: 24 });
      expect(result.data.total).toBeGreaterThanOrEqual(25);
      expect(result.data.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ slug: terms[kind][24]?.slug }),
        ]),
      );
    }
    await page.goto(base + "/topics");
    await expect(
      page.getByRole("link", { name: /000 categories 01/ }),
    ).toBeVisible();
    await page
      .getByRole("navigation", { name: "Categories pagination" })
      .getByRole("link", { name: "Next page" })
      .click();
    await expect(
      page.getByRole("link", { name: /000 categories 25/ }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /000 tags 01/ })).toBeVisible();
    await page
      .getByRole("navigation", { name: "Tags pagination" })
      .getByRole("link", { name: "Next page" })
      .click();
    await expect(page).toHaveURL(/categoryPage=2&tagPage=2$/);
    await expect(
      page.getByRole("link", { name: /000 categories 25/ }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /000 tags 25/ })).toBeVisible();

    await page.goto(base + "/series?page=3");
    await expect(page.getByText("No series on this page")).toBeVisible();
    await page
      .getByRole("navigation", { name: "Series pagination" })
      .getByRole("link", { name: "Previous page" })
      .click();
    await expect(
      page.getByRole("link", { name: /000 series 25/ }),
    ).toBeVisible();
  } finally {
    const ids = articles.map((item) => item._id);
    await Promise.all([
      ...kinds.map((kind) =>
        db
          .collection(kind)
          .deleteMany({ _id: { $in: terms[kind].map(({ _id }) => _id) } }),
      ),
      db.collection("articles").deleteMany({ _id: { $in: ids } }),
      db.collection("articleRevisions").deleteMany({ articleId: { $in: ids } }),
      db.collection("articleSlugs").deleteMany({ articleId: { $in: ids } }),
    ]);
    await client.close();
  }
});
