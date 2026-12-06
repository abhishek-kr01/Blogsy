import type { DraftInput, TaxonomyKind } from "@blogsy/shared";
import type { mongo } from "mongoose";
import type { renderDocument } from "./document.ts";

type Id = mongo.ObjectId;
export type LiveSummary = {
  slug?: string;
  title?: string;
  excerpt?: string;
  coverAssetId?: Id | null;
  seriesCoverAssetId?: Id | null;
  categoryId?: Id;
  tagIds?: Id[];
  seriesId?: Id | null;
  featured?: boolean;
  commentsEnabled?: boolean;
  publishedAt?: Date;
  updatedAt?: Date;
  searchText?: string;
  fingerprint?: string;
};
export type ArticleContent = Omit<
  DraftInput,
  "categoryId" | "tagIds" | "seriesId" | "coverAssetId" | "seo"
> &
  ReturnType<typeof renderDocument> & {
    categoryId: Id | null;
    tagIds: Id[];
    seriesId: Id | null;
    coverAssetId: Id | null;
    seo: { title: string; description: string; socialAssetId?: Id | null };
  };
export type Article = {
  _id: Id;
  authorId: Id;
  lifecycle: "ACTIVE" | "ARCHIVED" | "TRASHED";
  draft: ArticleContent;
  draftVersion: number;
  draftFingerprint?: string;
  scheduleGeneration: number;
  nextRevisionNo: number;
  liveRevisionId?: Id;
  liveSummary?: LiveSummary;
  firstPublishedAt?: Date;
  schedule?: {
    revisionId: Id;
    generation: number;
    runAt?: Date;
    timezone?: string;
    failure?: string;
    retryAt?: Date;
  };
  purgeAfter?: Date;
  purgeStartedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};
export type Revision = {
  _id: Id;
  articleId: Id;
  revisionNo: number;
  snapshot: ArticleContent;
  fingerprint: string;
  source: "SAVE" | "PUBLISH" | "SCHEDULE" | "RESTORE";
  createdBy: Id;
  createdAt: Date;
  retained?: boolean;
};
export type Taxonomy = {
  _id: Id;
  name: string;
  nameNormalized: string;
  slug: string;
  description: string;
  active: boolean;
  orderVersion?: number;
  coverAssetId?: Id | null;
  referenceVersion: number;
  createdAt: Date;
  updatedAt: Date;
};

export function editorialCollections(db: mongo.Db) {
  return {
    articles: db.collection<Article>("articles"),
    revisions: db.collection<Revision>("articleRevisions"),
    memberships: db.collection<{
      seriesId: Id;
      articleId: Id;
      position: number;
    }>("seriesMemberships"),
    operations: db.collection<{
      articleId: Id;
      requestKey: string;
      payload: string;
      result: {
        slug: string;
        publishedAt: string;
        updatedAt: string;
        generation: number;
        revisionId: string;
      };
    }>("publicationOperations"),
    slugs: db.collection<{
      slug: string;
      articleId: Id;
      kind: "RESERVED" | "CANONICAL" | "ALIAS" | "RETIRED";
      createdAt: Date;
    }>("articleSlugs"),
    taxonomy: (kind: TaxonomyKind) => db.collection<Taxonomy>(kind),
  };
}

export async function migrateEditorial(db: mongo.Db) {
  const { articles, revisions, slugs, taxonomy, memberships, operations } =
    editorialCollections(db);
  await Promise.all([
    db
      .collection("editorialIdeas")
      .createIndex({ ownerId: 1, updatedAt: -1, _id: -1 }),
    db.collection("editorialIdeas").createIndex(
      { suggestionId: 1 },
      {
        unique: true,
        partialFilterExpression: { suggestionId: { $type: "objectId" } },
      },
    ),
    db.collection("editorialIdeas").createIndex(
      { draftId: 1 },
      {
        unique: true,
        partialFilterExpression: { draftId: { $type: "objectId" } },
      },
    ),
    db
      .collection("editorialAiUsage")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    articles.createIndexes([
      { key: { authorId: 1, updatedAt: -1, _id: -1 } },
      { key: { authorId: 1, createdAt: -1, _id: -1 } },
      { key: { lifecycle: 1, updatedAt: -1 } },
      { key: { lifecycle: 1, purgeAfter: 1 } },
      { key: { "draft.categoryId": 1 } },
      { key: { "draft.tagIds": 1 } },
      { key: { "draft.seriesId": 1 } },
      { key: { liveRevisionId: 1 }, sparse: true },
      { key: { lifecycle: 1, "liveSummary.publishedAt": -1, _id: -1 } },
      { key: { lifecycle: 1, "liveSummary.updatedAt": -1, _id: -1 } },
      ...(["categoryId", "tagIds", "seriesId", "featured"] as const).map(
        (field) => ({
          key: {
            lifecycle: 1 as const,
            ["liveSummary." + field]: 1 as const,
            "liveSummary.publishedAt": -1 as const,
            _id: -1 as const,
          },
        }),
      ),
      {
        key: {
          "liveSummary.title": "text",
          "liveSummary.excerpt": "text",
          "liveSummary.searchText": "text",
        },
        weights: { "liveSummary.title": 5, "liveSummary.excerpt": 2 },
        name: "live_articles_text",
      },
    ]),
    memberships.createIndexes([
      { key: { articleId: 1 }, unique: true },
      { key: { seriesId: 1, position: 1 }, unique: true },
    ]),
    operations.createIndex({ articleId: 1, requestKey: 1 }, { unique: true }),
    revisions.createIndexes([
      { key: { articleId: 1, revisionNo: -1 }, unique: true },
      { key: { "snapshot.categoryId": 1 } },
      { key: { "snapshot.tagIds": 1 } },
      { key: { "snapshot.seriesId": 1 } },
    ]),
    slugs.createIndexes([
      { key: { slug: 1 }, unique: true },
      { key: { articleId: 1, kind: 1 } },
      {
        key: { articleId: 1 },
        unique: true,
        partialFilterExpression: { kind: "CANONICAL" },
      },
    ]),
    ...(["categories", "tags", "series"] as const).map((kind) =>
      taxonomy(kind).createIndexes([
        { key: { slug: 1 }, unique: true },
        {
          key: { nameNormalized: 1 },
          ...(kind === "series" ? {} : { unique: true }),
        },
      ]),
    ),
  ]);
}
