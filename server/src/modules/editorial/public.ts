import { readSettings, publicationId } from "../administration/settings.ts";
import { mongo } from "mongoose";
import { z } from "zod";
import type { PublicArticle, PublicCard, PublicTopic } from "@blogsy/shared";
import {
  editorialCollections,
  type Article,
  type Revision,
  type Taxonomy,
} from "./store.ts";
import { renderDocument } from "./document.ts";
import { slugInput } from "./schema.ts";
import { authCollections } from "../auth/store.ts";
import { mediaCollections } from "../media/store.ts";
import { providerSignal, type MediaRuntime } from "../media/service.ts";
import { AccountError } from "../auth/account.ts";

export const publicKinds = ["categories", "tags", "series"] as const;
type Kind = (typeof publicKinds)[number];
type Id = mongo.ObjectId;
type Row = Article & { snapshot: Revision["snapshot"]; position?: number };
export const discoveryQuery = z.object({
  q: z.string().trim().max(100).default(""),
  category: slugInput.optional(),
  tag: slugInput.optional(),
  series: slugInput.optional(),
  sort: z.enum(["latest", "oldest", "updated", "relevance"]).optional(),
  featured: z.enum(["true"]).optional(),
  page: z.coerce.number().int().min(1).max(250).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
type Discovery = z.output<typeof discoveryQuery>;
const fieldFor = {
  categories: "categoryId",
  tags: "tagIds",
  series: "seriesId",
} as const;
const publicMatch = {
  lifecycle: "ACTIVE",
  liveRevisionId: { $type: "objectId" },
  "liveSummary.slug": { $type: "string" },
  "liveSummary.categoryId": { $type: "objectId" },
  "liveSummary.publishedAt": { $type: "date" },
  "liveSummary.updatedAt": { $type: "date" },
  "liveSummary.fingerprint": { $type: "string" },
};
const apiImage = (id: Id | string) => "/api/v1/media/" + id + "/default";
const missing = () =>
  new AccountError(404, "NOT_FOUND", "This publication item is unavailable.");
const options = { maxTimeMS: 4000 };
const topic = (kind: Kind, row: Taxonomy, count: number): PublicTopic => ({
  name: row.name,
  slug: row.slug,
  description: row.description,
  count,
  href: "/" + kind + "/" + row.slug,
});

export function publicEditorial(db: mongo.Db) {
  const { articles, taxonomy, slugs, memberships } = editorialCollections(db);
  const { assets, references } = mediaCollections(db);
  const live = (
    criteria: mongo.Document = {},
    withBody = false,
  ): mongo.Document[] => [
    { $match: { ...publicMatch, ...criteria } },
    ...(criteria.$text
      ? [{ $set: { searchScore: { $meta: "textScore" } } }]
      : []),
    { $unset: ["draft", "schedule", "liveSummary.searchText"] },
    {
      $lookup: {
        from: "articleRevisions",
        localField: "liveRevisionId",
        foreignField: "_id",
        let: { articleId: "$_id", summary: "$liveSummary" },
        pipeline: [
          {
            $match: {
              "snapshot.schemaVersion": 1,
              $expr: {
                $and: [
                  { $eq: ["$articleId", "$$articleId"] },
                  { $eq: ["$fingerprint", "$$summary.fingerprint"] },
                  ...[
                    "slug",
                    "title",
                    "excerpt",
                    "categoryId",
                    "tagIds",
                    "seriesId",
                    "coverAssetId",
                    "featured",
                    "commentsEnabled",
                  ].map((key) => ({
                    $eq: ["$snapshot." + key, "$$summary." + key],
                  })),
                ],
              },
            },
          },
          {
            $project: {
              _id: 0,
              snapshot: withBody
                ? 1
                : {
                    readingMinutes: "$snapshot.readingMinutes",
                    coverAlt: "$snapshot.coverAlt",
                    seo: "$snapshot.seo",
                    imageIds: "$snapshot.imageIds",
                  },
            },
          },
        ],
        as: "revision",
      },
    },
    { $unwind: "$revision" },
    { $set: { snapshot: "$revision.snapshot" } },
    { $unset: "revision" },
    {
      $lookup: {
        from: "articleSlugs",
        localField: "liveSummary.slug",
        foreignField: "slug",
        let: { articleId: "$_id" },
        pipeline: [
          {
            $match: {
              kind: "CANONICAL",
              $expr: { $eq: ["$articleId", "$$articleId"] },
            },
          },
          { $project: { _id: 1 } },
        ],
        as: "canonical",
      },
    },
    { $match: { "canonical.0": { $exists: true } } },
    { $unset: "canonical" },
  ];
  const query = (pipeline: mongo.Document[]) =>
    articles.aggregate<Row>(pipeline, options);
  async function cards(rows: Row[]): Promise<PublicCard[]> {
    const categories = await taxonomy("categories")
      .find(
        {
          _id: {
            $in: rows.flatMap((row) =>
              row.liveSummary?.categoryId ? [row.liveSummary.categoryId] : [],
            ),
          },
          active: true,
        },
        options,
      )
      .toArray();
    return rows.map((row) => {
      const live = row.liveSummary!;
      const category = categories.find((item) =>
        item._id.equals(live.categoryId!),
      );
      return {
        id: String(row._id),
        slug: live.slug!,
        title: live.title!,
        excerpt: live.excerpt!,
        publishedAt: live.publishedAt!.toISOString(),
        updatedAt: live.updatedAt!.toISOString(),
        minutes: row.snapshot.readingMinutes,
        featured: !!live.featured,
        category: category
          ? { name: category.name, slug: category.slug }
          : null,
        cover: live.coverAssetId
          ? {
              src: apiImage(live.coverAssetId),
              alt: row.snapshot.coverAlt ?? "",
            }
          : null,
      };
    });
  }
  async function list(
    filters: Discovery,
    extra: mongo.Document = {},
    seriesOrder = false,
  ) {
    const criteria: mongo.Document = { ...extra };
    if (filters.q) criteria.$text = { $search: filters.q };
    if (filters.featured) criteria["liveSummary.featured"] = true;
    for (const [key, kind] of [
      ["category", "categories"],
      ["tag", "tags"],
      ["series", "series"],
    ] as const) {
      if (!filters[key]) continue;
      const found = await taxonomy(kind).findOne(
        { slug: filters[key], active: true },
        options,
      );
      if (!found)
        return {
          items: [],
          total: 0,
          page: filters.page,
          limit: filters.limit,
        };
      criteria["liveSummary." + fieldFor[kind]] = found._id;
    }
    const order = filters.sort ?? (filters.q ? "relevance" : "latest");
    const sort: mongo.Document = seriesOrder
      ? { "membership.position": 1, _id: 1 }
      : order === "oldest"
        ? { "liveSummary.publishedAt": 1, _id: 1 }
        : order === "updated"
          ? { "liveSummary.updatedAt": -1, _id: -1 }
          : {
              ...(order === "relevance" && filters.q
                ? { searchScore: -1 }
                : {}),
              "liveSummary.publishedAt": -1,
              _id: -1,
            };
    const pipeline = live(criteria);
    if (seriesOrder)
      pipeline.push(
        {
          $lookup: {
            from: "seriesMemberships",
            localField: "_id",
            foreignField: "articleId",
            as: "membership",
          },
        },
        { $unwind: "$membership" },
        {
          $match: {
            $expr: { $eq: ["$membership.seriesId", "$liveSummary.seriesId"] },
          },
        },
      );
    const result = await articles
      .aggregate<{ rows: Row[]; total: { count: number }[] }>(
        [
          ...pipeline,
          {
            $facet: {
              rows: [
                { $sort: sort },
                { $skip: (filters.page - 1) * filters.limit },
                { $limit: filters.limit },
              ],
              total: [{ $count: "count" }],
            },
          },
        ],
        options,
      )
      .next();
    return {
      items: await cards(result?.rows ?? []),
      total: result?.total[0]?.count ?? 0,
      page: filters.page,
      limit: filters.limit,
    };
  }
  async function resolve(slug: string, body = false) {
    const normalized = slugInput.safeParse(slug);
    if (!normalized.success || slug !== normalized.data) return null;
    const mapping = await slugs.findOne(
      { slug, kind: { $in: ["CANONICAL", "ALIAS"] } },
      options,
    );
    if (!mapping) return null;
    const row = await query(live({ _id: mapping.articleId }, body)).next();
    if (!row) return null;
    return { row, alias: row.liveSummary!.slug !== slug };
  }
  async function kindEntries(kind: Kind, page: number, limit: number) {
    const field = "$liveSummary." + fieldFor[kind];
    const result = await articles
      .aggregate<{
        items: { entry: Taxonomy; count: number }[];
        totals: { count: number }[];
      }>(
        [
          ...live(),
          ...(kind === "tags" ? [{ $unwind: field }] : []),
          { $group: { _id: field, count: { $sum: 1 } } },
          { $match: { _id: { $type: "objectId" } } },
          {
            $lookup: {
              from: kind,
              localField: "_id",
              foreignField: "_id",
              as: "entry",
            },
          },
          { $unwind: "$entry" },
          { $match: { "entry.active": true } },
          {
            $facet: {
              items: [
                { $sort: { "entry.nameNormalized": 1, _id: 1 } },
                { $skip: (page - 1) * limit },
                { $limit: limit },
              ],
              totals: [{ $count: "count" }],
            },
          },
        ],
        options,
      )
      .next();
    return {
      items: (result?.items ?? []).map(({ entry, count }) =>
        topic(kind, entry, count),
      ),
      page,
      limit,
      total: result?.totals[0]?.count ?? 0,
    };
  }
  async function related(id: Id) {
    const row = await query(live({ _id: id })).next();
    if (!row) throw missing();
    const summary = row.liveSummary!;
    const matches = await query([
      ...live({
        _id: { $ne: id },
        $or: [
          { "liveSummary.categoryId": summary.categoryId },
          { "liveSummary.tagIds": { $in: summary.tagIds ?? [] } },
        ],
      }),
      { $sort: { "liveSummary.publishedAt": -1, _id: -1 } },
      { $limit: 3 },
    ]).toArray();
    let previous: PublicCard | null = null;
    let next: PublicCard | null = null;
    const membership = summary.seriesId
      ? await memberships.findOne(
          { articleId: id, seriesId: summary.seriesId },
          options,
        )
      : null;
    if (membership) {
      const neighbors = async (direction: 1 | -1) => {
        const candidates = await memberships
          .find(
            {
              seriesId: membership.seriesId,
              position:
                direction === 1
                  ? { $gt: membership.position }
                  : { $lt: membership.position },
            },
            options,
          )
          .sort({ position: direction })
          .limit(501)
          .toArray();
        const liveRows = await query(
          live({
            _id: { $in: candidates.map((item) => item.articleId) },
            "liveSummary.seriesId": membership.seriesId,
          }),
        ).toArray();
        for (const entry of candidates) {
          const found = liveRows.find((candidate) =>
            candidate._id.equals(entry.articleId),
          );
          if (found) return (await cards([found]))[0] ?? null;
        }
        return null;
      };
      [previous, next] = await Promise.all([neighbors(-1), neighbors(1)]);
    }
    return { items: await cards(matches), previous, next };
  }

  return {
    livePipeline: live,
    list,
    resolve,
    related,
    kindEntries,
    async homepageCategories() {
      const entries = await taxonomy("categories")
        .find(
          { active: true },
          { ...options, projection: { name: 1, slug: 1, description: 1 } },
        )
        .sort({ nameNormalized: 1, _id: 1 })
        .limit(6)
        .toArray();
      return entries.map(({ name, slug, description }) => ({
        name,
        description,
        href: "/categories/" + slug,
      }));
    },
    async detail(slug: string): Promise<{
      canonicalSlug: string;
      alias: boolean;
      article?: PublicArticle;
    }> {
      const result = await resolve(slug, true);
      if (!result) throw missing();
      const { row, alias } = result;
      const summary = row.liveSummary!;
      if (alias) return { canonicalSlug: summary.slug!, alias };
      const saved = row.snapshot;
      const clean = renderDocument(saved.editorJson, apiImage);
      const [card] = await cards([row]);
      const [owner, tags, series, recommendations] = await Promise.all([
        authCollections(db).users.findOne(
          { _id: row.authorId, role: "ADMIN" },
          { projection: { displayName: 1 }, ...options },
        ),
        taxonomy("tags")
          .find({ _id: { $in: summary.tagIds ?? [] }, active: true }, options)
          .toArray(),
        summary.seriesId
          ? taxonomy("series").findOne(
              { _id: summary.seriesId, active: true },
              options,
            )
          : null,
        related(row._id),
      ]);
      return {
        canonicalSlug: summary.slug!,
        alias,
        article: {
          ...card!,
          subtitle: saved.subtitle,
          html: clean.sanitizedHtml,
          headings: clean.headings,
          author:
            (await readSettings(db)).value.authorName ||
            owner?.displayName ||
            "Blogsy",
          tags: tags.map((item) => ({ name: item.name, slug: item.slug })),
          series: series ? { name: series.name, slug: series.slug } : null,
          seoTitle: saved.seo.title,
          seoDescription: saved.seo.description,
          socialImage: saved.seo.socialAssetId
            ? apiImage(saved.seo.socialAssetId)
            : card?.cover?.src,
          ...recommendations,
        },
      };
    },
    async taxonomy(kind: Kind, slug: string, filters: Discovery) {
      const entry = await taxonomy(kind).findOne(
        { slug, active: true },
        options,
      );
      if (!entry) throw missing();
      const result = await list(
        filters,
        { ["liveSummary." + fieldFor[kind]]: entry._id },
        kind === "series",
      );
      const withCover =
        kind === "series" && result.total
          ? await query([
              ...live({
                "liveSummary.seriesId": entry._id,
                "liveSummary.seriesCoverAssetId": { $type: "objectId" },
              }),
              { $sort: { "liveSummary.updatedAt": -1, _id: -1 } },
              { $limit: 1 },
            ]).next()
          : null;
      return {
        ...result,
        topic: topic(kind, entry, result.total),
        cover: withCover?.liveSummary?.seriesCoverAssetId
          ? apiImage(withCover.liveSummary.seriesCoverAssetId)
          : null,
      };
    },
    async media(id: Id, variant: string, runtime: MediaRuntime) {
      const asset = await assets.findOne(
        { _id: id, status: "READY", purpose: { $in: ["ARTICLE", "BRAND"] } },
        options,
      );
      if (!asset) throw missing();
      const selected =
        variant === "default"
          ? asset.derivatives.at(-1)
          : asset.derivatives.find((entry) => entry.variant === variant);
      if (!selected) throw missing();
      // Join from the live pointer to an exact revision reference. Historical or draft references never qualify.
      if (asset.purpose === "BRAND") {
        const { value } = await readSettings(db);
        if (
          value.brandAssetId !== String(id) ||
          !(await references.findOne(
            {
              assetId: id,
              ownerType: "SETTINGS",
              ownerId: publicationId,
              fieldKey: "brand",
            },
            options,
          ))
        )
          throw missing();
      } else {
        const visible = await references
          .aggregate<{ article: Row }>(
            [
              { $match: { assetId: id, ownerType: "REVISION" } },
              {
                $lookup: {
                  from: "articles",
                  localField: "ownerId",
                  foreignField: "liveRevisionId",
                  pipeline: [
                    ...live(),
                    {
                      $match: {
                        $or: [
                          { "liveSummary.coverAssetId": id },
                          { "liveSummary.seriesCoverAssetId": id },
                          { "snapshot.seo.socialAssetId": id },
                          { "snapshot.imageIds": String(id) },
                        ],
                      },
                    },
                  ],
                  as: "article",
                },
              },
              { $unwind: "$article" },
              { $limit: 8 },
            ],
            options,
          )
          .toArray();
        if (!visible.length) throw missing();
      }
      if (!runtime.storage)
        throw new AccountError(
          503,
          "MEDIA_UNAVAILABLE",
          "Public image storage is temporarily unavailable.",
        );
      try {
        const bytes = await runtime.storage.get(
          selected.key,
          providerSignal(runtime),
          selected.bytes,
        );
        if (!bytes.length) throw Error("Missing derivative");
        return bytes;
      } catch {
        throw new AccountError(
          503,
          "MEDIA_UNAVAILABLE",
          "Public image storage is temporarily unavailable.",
        );
      }
    },
  };
}
