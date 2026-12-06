import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { mongo } from "mongoose";
import {
  publicationId,
  readSettings,
} from "../../server/dist/modules/administration/settings.js";

const uri = process.env.BLOGSY_TEST_MONGODB_URI;
const base = "http://127.0.0.1:4175";
test.skip(!uri, "Requires isolated MongoDB.");

test("uses configured topics, author and published articles on the homepage", async ({
  page,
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
  const categoryId = new mongo.ObjectId();
  const inactiveId = new mongo.ObjectId();
  const categories = db.collection("categories");
  const settings = db.collection("publicationSettings");
  const original = await settings.findOne({ _id: publicationId });
  const saved = await readSettings(db);
  const authorName = "Homepage fixture author " + stamp.slice(0, 6);
  const authorBio = "This profile was supplied by the test publication owner.";
  const about = "Owner-written About copy for the homepage test.";
  const featuredTitle = "Homepage featured fixture " + stamp.slice(0, 6);
  const recentTitle = "Homepage recent fixture " + stamp.slice(0, 6);
  const ids = [new mongo.ObjectId(), new mongo.ObjectId()];
  try {
    await categories.insertMany([
      {
        _id: categoryId,
        name: "000 Configured homepage topic",
        nameNormalized: "000 configured homepage topic",
        slug: "home-" + stamp,
        description: "A Studio description even before publishing.",
        active: true,
      },
      {
        _id: inactiveId,
        name: "000 Hidden homepage topic",
        nameNormalized: "000 hidden homepage topic",
        slug: "hidden-" + stamp,
        active: false,
      },
    ]);
    await settings.updateOne(
      { _id: publicationId },
      {
        $set: {
          version: saved.version + 1,
          value: {
            ...saved.value,
            authorName,
            authorBio,
            pages: { ...saved.value.pages, about },
          },
        },
      },
      { upsert: true },
    );
    await page.goto(base + "/");
    const topics = page.getByRole("region", { name: "Explore topics" });
    await expect(
      topics.getByRole("link", { name: "000 Configured homepage topic" }),
    ).toHaveAttribute("href", "/categories/home-" + stamp);
    await expect(
      topics.getByText("A Studio description even before publishing."),
    ).toBeVisible();
    await expect(topics.getByText("000 Hidden homepage topic")).toHaveCount(0);
    await expect(topics.getByText(/\b[0-9]+ articles?\b/)).toHaveCount(0);
    await expect(
      page
        .getByRole("region", { name: "Meet the author" })
        .getByText(authorName),
    ).toBeVisible();
    await page.getByRole("link", { name: "About Blogsy", exact: true }).click();
    await expect(page.getByText(about)).toBeVisible();
    await expect(page.getByText(authorBio)).toBeVisible();

    for (const [index, title] of [featuredTitle, recentTitle].entries()) {
      const _id = ids[index]!;
      const revisionId = new mongo.ObjectId();
      const summary = {
        slug: "home-article-" + stamp + "-" + index,
        title,
        excerpt: "An editorial test fixture.",
        categoryId,
        tagIds: [],
        seriesId: null,
        coverAssetId: null,
        featured: index === 0,
        commentsEnabled: true,
      };
      const now = new Date();
      await db.collection("articles").insertOne({
        _id,
        lifecycle: "ACTIVE",
        liveRevisionId: revisionId,
        liveSummary: {
          ...summary,
          publishedAt: now,
          updatedAt: now,
          fingerprint: stamp,
        },
      });
      await db.collection("articleRevisions").insertOne({
        _id: revisionId,
        articleId: _id,
        revisionNo: 1,
        fingerprint: stamp,
        snapshot: { ...summary, schemaVersion: 1, readingMinutes: 2 },
      });
      await db
        .collection("articleSlugs")
        .insertOne({ slug: summary.slug, articleId: _id, kind: "CANONICAL" });
    }
    await page.goto(base + "/");
    await expect(
      page
        .getByRole("region", { name: "Featured article" })
        .getByRole("link", { name: featuredTitle }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Latest articles" })
        .getByRole("link", { name: recentTitle }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: featuredTitle })).toHaveCount(
      1,
    );
  } finally {
    try {
      await Promise.all([
        categories.deleteMany({ _id: { $in: [categoryId, inactiveId] } }),
        db.collection("articles").deleteMany({ _id: { $in: ids } }),
        db
          .collection("articleRevisions")
          .deleteMany({ articleId: { $in: ids } }),
        db.collection("articleSlugs").deleteMany({ articleId: { $in: ids } }),
        original
          ? settings.replaceOne(
              { _id: publicationId, "value.authorName": authorName },
              original,
            )
          : settings.deleteOne({
              _id: publicationId,
              "value.authorName": authorName,
            }),
      ]);
    } finally {
      await client.close();
    }
  }
});
