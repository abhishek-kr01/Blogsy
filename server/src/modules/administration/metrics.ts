import { date, growth, type Growth } from "./growth.ts";
import { isIP } from "node:net";
import { SocketAddress } from "node:net";
import { mongo } from "mongoose";
import { z } from "zod";
import { AccountError } from "../auth/account.ts";
import { day, mac } from "../auth/crypto.ts";
import { authCollections } from "../auth/store.ts";
import { communityCollections } from "../community/store.ts";
import { communications } from "../communication/store.ts";
import { library } from "../community/library.ts";

type Id = mongo.ObjectId;
const views = (db: mongo.Db) =>
  db.collection<{ articleId: Id; day: string; views: number }>(
    "articleMetricsDaily",
  );
const dedupe = (db: mongo.Db) =>
  db.collection<{ _id: string; expiresAt: Date }>("viewDedupe");
const coverage = (db: mongo.Db) =>
  db.collection<{ _id: string; startedAt: Date }>("analyticsCoverage");
export async function migrateMetrics(db: mongo.Db) {
  await Promise.all([
    views(db).createIndex({ day: 1, articleId: 1 }, { unique: true }),
    dedupe(db).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    growth(db).createIndex({ day: 1, event: 1 }),
    coverage(db).updateOne(
      { _id: "publication" },
      { $setOnInsert: { startedAt: new Date() } },
      { upsert: true },
    ),
  ]);
}
function coarseNetwork(address: string) {
  const ip = address.replace(/^::ffff:(?=\d+\.)/i, "");
  switch (isIP(ip)) {
    case 4:
      return ip.split(".").slice(0, 3).join(".");
    case 6: {
      const normalized = new SocketAddress({ address: ip, family: "ipv6" })
        .address;
      const [left, right] = normalized.split("::");
      const prefix = left ? left.split(":") : [];
      if (right !== undefined) {
        const suffix = right ? right.split(":") : [];
        prefix.push(
          ...Array<string>(Math.max(0, 8 - prefix.length - suffix.length)).fill(
            "0",
          ),
          ...suffix,
        );
      }
      return prefix.slice(0, 3).join(":");
    }
    default:
      return "unknown";
  }
}

export async function recordView(
  db: mongo.Db,
  client: mongo.MongoClient,
  key: Buffer,
  id: Id,
  ip: string,
  agent: string,
  now = new Date(),
) {
  if (!agent || /bot|crawler|spider|headless|preview|curl|wget/i.test(agent))
    return false;
  const window = 30 * 60_000;
  const bucket = Math.floor(now.getTime() / window);
  const digest = mac(
    key,
    JSON.stringify([
      "view",
      bucket,
      String(id),
      coarseNetwork(ip),
      agent.slice(0, 240),
    ]),
  );
  // Concurrent first views can race to create the article/day row. Retry that
  // transaction, with the same dedupe key, without losing an eligible view.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await client.withSession((session) =>
        session.withTransaction(async () => {
          if (await dedupe(db).findOne({ _id: digest }, { session }))
            return false;
          await library(db).liveArticle(id, session, true);
          await dedupe(db).insertOne(
            { _id: digest, expiresAt: new Date((bucket + 2) * window) },
            { session },
          );
          await views(db).updateOne(
            { day: date(now), articleId: id },
            { $inc: { views: 1 } },
            { session, upsert: true },
          );
          return true;
        }),
      );
    } catch (error) {
      if (error instanceof AccountError && error.status === 404) return false;
      if (
        !(error instanceof mongo.MongoServerError) ||
        error.code !== 11000 ||
        attempt === 2
      )
        throw error;
    }
  }
}

export const rangeInput = z
  .object({ from: z.iso.date().optional(), to: z.iso.date().optional() })
  .strict();
export function reportRange(
  input: z.output<typeof rangeInput>,
  now = new Date(),
) {
  const to = input.to ?? date(now);
  const from = input.from ?? date(new Date(Date.parse(to) - 29 * day));
  const start = new Date(from),
    end = new Date(Date.parse(to) + day);
  if (
    from > to ||
    to > date(now) ||
    end.getTime() - start.getTime() > 366 * day
  )
    throw new AccountError(
      422,
      "INVALID_RANGE",
      "Choose an ordered UTC date range of up to 366 days ending today or earlier.",
    );
  return { from, to, start, end };
}

const live = {
  lifecycle: "ACTIVE",
  liveRevisionId: { $type: "objectId" },
  "liveSummary.publishedAt": { $type: "date" },
};
const liveJoin = (field: string) => [
  {
    $lookup: {
      from: "articles",
      localField: field,
      foreignField: "_id",
      pipeline: [
        { $match: live },
        {
          $project: {
            "liveSummary.title": 1,
            "liveSummary.slug": 1,
            "liveSummary.categoryId": 1,
            "liveSummary.tagIds": 1,
          },
        },
      ],
      as: "article",
    },
  },
  { $unwind: "$article" },
];
export function popularArticles(
  db: mongo.Db,
  days: { $gte: string; $lte: string },
  limit = 10,
) {
  return views(db)
    .aggregate<{ _id: Id; title: string; slug: string; views: number }>(
      [
        { $match: { day: days } },
        { $group: { _id: "$articleId", views: { $sum: "$views" } } },
        ...liveJoin("_id"),
        { $sort: { views: -1, _id: 1 } },
        { $limit: limit },
        {
          $project: {
            title: "$article.liveSummary.title",
            slug: "$article.liveSummary.slug",
            views: 1,
          },
        },
      ],
      { maxTimeMS: 5000 },
    )
    .toArray();
}

export async function analytics(
  db: mongo.Db,
  range: ReturnType<typeof reportRange>,
) {
  const dates = { $gte: range.start, $lt: range.end };
  const days = { $gte: range.from, $lte: range.to };
  const community = communityCollections(db);
  const { subscribers, campaigns } = communications(db);
  const totalsFor = async (
    collection: string,
    match: mongo.Document,
    articleField: string,
  ) =>
    (
      await db
        .collection(collection)
        .aggregate<{ count: number }>(
          [{ $match: match }, ...liveJoin(articleField), { $count: "count" }],
          { maxTimeMS: 5000 },
        )
        .next()
    )?.count ?? 0;
  const [
    perDay,
    growthDays,
    topArticles,
    categoryTopics,
    tagTopics,
    likes,
    bookmarks,
    comments,
    activeReaders,
    activeSubscribers,
    delivered,
    tracking,
  ] = await Promise.all([
    views(db)
      .aggregate<{ _id: string; views: number }>([
        { $match: { day: days } },
        { $group: { _id: "$day", views: { $sum: "$views" } } },
        { $sort: { _id: 1 } },
      ])
      .toArray(),
    growth(db)
      .aggregate<{ _id: string } & Partial<Record<Growth, number>>>([
        { $match: { day: days } },
        {
          $group: { _id: { day: "$day", event: "$event" }, count: { $sum: 1 } },
        },
        {
          $group: {
            _id: "$_id.day",
            counts: { $push: { k: "$_id.event", v: "$count" } },
          },
        },
        {
          $replaceWith: {
            $mergeObjects: [{ _id: "$_id" }, { $arrayToObject: "$counts" }],
          },
        },
      ])
      .toArray(),
    popularArticles(db, days),
    topics("categories", "categoryId"),
    topics("tags", "tagIds"),
    totalsFor(
      community.reactions.collectionName,
      { targetType: "ARTICLE", kind: "LIKE", createdAt: dates },
      "targetId",
    ),
    totalsFor(
      community.bookmarks.collectionName,
      { createdAt: dates },
      "articleId",
    ),
    totalsFor(
      community.comments.collectionName,
      { status: "APPROVED", approvedAt: dates },
      "articleId",
    ),
    authCollections(db).users.countDocuments({
      role: "READER",
      status: "ACTIVE",
      emailVerifiedAt: { $type: "date" },
    }),
    subscribers.countDocuments({ status: "ACTIVE" }),
    campaigns
      .aggregate<{ _id: string; count: number }>(
        [
          { $match: { cutoff: dates } },
          {
            $lookup: {
              from: "newsletterDeliveries",
              localField: "_id",
              foreignField: "campaignId",
              pipeline: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
              as: "delivery",
            },
          },
          { $unwind: "$delivery" },
          {
            $group: {
              _id: "$delivery._id",
              count: { $sum: "$delivery.count" },
            },
          },
        ],
        { maxTimeMS: 5000 },
      )
      .toArray(),
    coverage(db).findOne({ _id: "publication" }),
  ]);
  async function topics(
    kind: "categories" | "tags",
    field: "categoryId" | "tagIds",
  ) {
    return views(db)
      .aggregate<{ _id: Id; name: string; views: number }>([
        { $match: { day: days } },
        { $group: { _id: "$articleId", views: { $sum: "$views" } } },
        ...liveJoin("_id"),
        { $unwind: "$article.liveSummary." + field },
        {
          $group: {
            _id: "$article.liveSummary." + field,
            views: { $sum: "$views" },
          },
        },
        {
          $lookup: {
            from: kind,
            localField: "_id",
            foreignField: "_id",
            pipeline: [{ $match: { active: true } }, { $project: { name: 1 } }],
            as: "topic",
          },
        },
        { $unwind: "$topic" },
        { $sort: { views: -1, _id: 1 } },
        { $limit: 10 },
        { $project: { name: "$topic.name", views: 1 } },
      ])
      .toArray();
  }
  const dayMap = new Map(perDay.map((entry) => [entry._id, entry.views]));
  const growthMap = new Map(growthDays.map((entry) => [entry._id, entry]));
  const timeline = Array.from(
    { length: (range.end.getTime() - range.start.getTime()) / day },
    (_, index) => {
      const key = date(new Date(range.start.getTime() + index * day));
      const values = growthMap.get(key);
      return {
        day: key,
        views: dayMap.get(key) ?? 0,
        readersVerified: values?.readersVerified ?? 0,
        verifiedReadersDeleted: values?.verifiedReadersDeleted ?? 0,
        subscribersConfirmed: values?.subscribersConfirmed ?? 0,
        activeSubscriptionsEnded: values?.activeSubscriptionsEnded ?? 0,
      };
    },
  );
  return {
    from: range.from,
    to: range.to,
    views: perDay.reduce((sum, row) => sum + row.views, 0),
    topArticles,
    categoryTopics,
    tagTopics,
    likes,
    bookmarks,
    comments,
    activeReaders,
    activeSubscribers,
    newsletter: Object.fromEntries(
      delivered.map(({ _id, count }) => [_id, count]),
    ),
    timeline,
    trackedFrom: tracking ? date(tracking.startedAt) : null,
  };
}
