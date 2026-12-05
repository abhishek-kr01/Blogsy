import type { DraftInput, TaxonomyKind } from "@blogsy/shared";
import type { mongo } from "mongoose";
import type { renderDocument } from "./document.ts";

type Id = mongo.ObjectId;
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
  scheduleGeneration: number;
  nextRevisionNo: number;
  liveRevisionId?: Id;
  liveSummary?: { categoryId?: Id; tagIds?: Id[]; seriesId?: Id };
  schedule?: { revisionId: Id; generation: number };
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
  const { articles, revisions, slugs, taxonomy } = editorialCollections(db);
  await Promise.all([
    articles.createIndexes([
      { key: { authorId: 1, updatedAt: -1, _id: -1 } },
      { key: { authorId: 1, createdAt: -1, _id: -1 } },
      { key: { lifecycle: 1, updatedAt: -1 } },
      { key: { "draft.categoryId": 1 } },
      { key: { "draft.tagIds": 1 } },
      { key: { "draft.seriesId": 1 } },
    ]),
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
