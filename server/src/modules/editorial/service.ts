import { createHash } from "node:crypto";
import { slugify } from "@blogsy/shared";
import type {
  ArticleListItem,
  DraftRecord,
  TaxonomyEntry,
  TaxonomyKind,
} from "@blogsy/shared";
import { mongo } from "mongoose";
import type { z } from "zod";
import { AccountError } from "../auth/account.ts";
import { authCollections } from "../auth/store.ts";
import { renderDocument } from "./document.ts";
import type {
  articleQuery,
  draftInput,
  paging,
  taxonomyInput,
} from "./schema.ts";
import {
  editorialCollections,
  type Article,
  type ArticleContent,
  type Taxonomy,
} from "./store.ts";

type Id = mongo.ObjectId;
type Transaction = mongo.ClientSession;
const missing = () =>
  new AccountError(
    404,
    "NOT_FOUND",
    "The requested editorial item could not be found.",
  );
const conflict = () =>
  new AccountError(
    409,
    "DRAFT_CONFLICT",
    "A newer draft exists. Your local edits have been kept.",
  );
const taken = () =>
  new AccountError(
    409,
    "EDITORIAL_DUPLICATE",
    "That slug or name is already in use.",
  );
const searchPattern = (value: string) =>
  new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

const links = [
  ["categories", "categoryId"],
  ["tags", "tagIds"],
  ["series", "seriesId"],
] as const;

function editable(content: ArticleContent) {
  const {
    schemaVersion,
    title,
    subtitle,
    excerpt,
    slug,
    editorJson,
    categoryId,
    tagIds,
    seriesId,
    seo,
    commentsEnabled,
    featured,
  } = content;
  return {
    schemaVersion,
    title,
    subtitle,
    excerpt,
    slug,
    editorJson,
    categoryId: categoryId?.toHexString() ?? null,
    tagIds: tagIds.map((id) => id.toHexString()),
    seriesId: seriesId?.toHexString() ?? null,
    seo,
    commentsEnabled,
    featured,
  };
}

function fingerprint(content: ArticleContent) {
  return createHash("sha256")
    .update(
      JSON.stringify(editable(content), (_key, value: unknown) =>
        value && typeof value === "object" && !Array.isArray(value)
          ? Object.fromEntries(
              Object.entries(value).sort(([a], [b]) =>
                a < b ? -1 : a > b ? 1 : 0,
              ),
            )
          : value,
      ),
    )
    .digest("hex");
}

const dto = (article: Article): DraftRecord => ({
  id: article._id.toHexString(),
  draftVersion: article.draftVersion,
  updatedAt: article.updatedAt.toISOString(),
  draft: editable(article.draft),
});
const taxDto = ({
  _id,
  name,
  slug,
  description,
  active,
}: Taxonomy): TaxonomyEntry => ({
  id: _id.toHexString(),
  name,
  slug,
  description,
  active,
});
const ids = (value: Id | Id[] | null): Id[] =>
  Array.isArray(value) ? value : value ? [value] : [];
const status = (row: Article): ArticleListItem["status"] => {
  if (row.lifecycle === "ARCHIVED") return "archived";
  if (row.lifecycle === "TRASHED") return "trashed";
  return row.liveRevisionId
    ? "published"
    : row.schedule
      ? "scheduled"
      : "draft";
};
const isoStatus = {
  all: {},
  draft: {
    lifecycle: "ACTIVE",
    liveRevisionId: { $exists: false },
    schedule: { $exists: false },
  },
  published: { lifecycle: "ACTIVE", liveRevisionId: { $exists: true } },
  scheduled: {
    lifecycle: "ACTIVE",
    liveRevisionId: { $exists: false },
    schedule: { $exists: true },
  },
  archived: { lifecycle: "ARCHIVED" },
  trashed: { lifecycle: "TRASHED" },
} satisfies Record<string, mongo.Filter<Article>>;

export function editorial(db: mongo.Db, client: mongo.MongoClient, owner: Id) {
  const { articles, revisions, slugs, taxonomy } = editorialCollections(db);
  async function transact<T>(fn: (session: Transaction) => Promise<T>) {
    return client
      .withSession((session) => session.withTransaction(() => fn(session)))
      .catch((error: unknown) => {
        if (error instanceof mongo.MongoServerError && error.code === 11000)
          throw taken();
        throw error;
      });
  }
  function audit(
    entityType: "ARTICLE" | "TAXONOMY",
    entityId: Id,
    action: string,
    session: Transaction,
  ) {
    return authCollections(db).activity.insertOne(
      {
        actorId: owner,
        entityType,
        entityId,
        action,
        safeMetadata: {},
        createdAt: new Date(),
      },
      { session },
    );
  }
  async function get(id: Id, session?: Transaction) {
    const row = await articles.findOne(
      { _id: id, authorId: owner },
      { session },
    );
    if (!row) throw missing();
    return row;
  }
  async function lockReferences(
    content: ArticleContent,
    session: Transaction,
    previous?: ArticleContent,
  ) {
    for (const [kind, field] of links) {
      const preserved = ids(previous?.[field] ?? null);
      for (const id of ids(content[field])) {
        const existing = preserved.some((value) => value.equals(id));
        const locked = await taxonomy(kind).updateOne(
          { _id: id, ...(existing ? {} : { active: true }) },
          { $inc: { referenceVersion: 1 } },
          { session },
        );
        if (!locked.matchedCount)
          throw new AccountError(
            422,
            "INVALID_TAXONOMY",
            "Choose available taxonomy entries.",
          );
      }
    }
  }
  async function reserve(slug: string, articleId: Id, session: Transaction) {
    await slugs.insertOne(
      { slug, articleId, kind: "RESERVED", createdAt: new Date() },
      { session },
    );
  }
  async function create(
    source: ArticleContent | undefined,
    session: Transaction,
  ) {
    const _id = new mongo.ObjectId();
    const slug =
      (slugify(source?.title ?? "", 72) || "draft") + "-" + _id.toHexString();
    const draft: ArticleContent = source
      ? { ...source, slug }
      : {
          schemaVersion: 1,
          title: "",
          subtitle: "",
          excerpt: "",
          slug,
          coverAssetId: null,
          ...renderDocument({ type: "doc", content: [{ type: "paragraph" }] }),
          categoryId: null,
          tagIds: [],
          seriesId: null,
          seo: { title: "", description: "" },
          commentsEnabled: true,
          featured: false,
        };
    if (source) await lockReferences(draft, session, source);
    const now = new Date();
    const row: Article = {
      _id,
      authorId: owner,
      lifecycle: "ACTIVE",
      draft,
      draftVersion: 1,
      scheduleGeneration: 0,
      nextRevisionNo: 1,
      createdAt: now,
      updatedAt: now,
    };
    await reserve(slug, _id, session);
    await articles.insertOne(row, { session });
    await audit(
      "ARTICLE",
      _id,
      source ? "ARTICLE_DUPLICATED" : "ARTICLE_CREATED",
      session,
    );
    return dto(row);
  }

  return {
    create: () => transact((session) => create(undefined, session)),
    duplicate: (id: Id) =>
      transact(async (session) =>
        create((await get(id, session)).draft, session),
      ),
    get: async (id: Id) => dto(await get(id)),
    async list(query: z.output<typeof articleQuery>) {
      const filter = {
        authorId: owner,
        ...isoStatus[query.status],
        ...(query.q
          ? {
              $or: [
                { "draft.title": searchPattern(query.q) },
                { "draft.slug": searchPattern(query.q) },
              ],
            }
          : {}),
      };
      const sort: mongo.Sort =
        query.sort === "title"
          ? { "draft.title": 1, _id: 1 }
          : query.sort === "created"
            ? { createdAt: -1, _id: -1 }
            : { updatedAt: -1, _id: -1 };
      const [total, rows] = await Promise.all([
        articles.countDocuments(filter),
        articles
          .find(filter, {
            projection: {
              authorId: 1,
              draftVersion: 1,
              lifecycle: 1,
              liveRevisionId: 1,
              schedule: 1,
              updatedAt: 1,
              "draft.title": 1,
              "draft.slug": 1,
              "draft.categoryId": 1,
              "draft.seriesId": 1,
            },
          })
          .sort(sort)
          .skip((query.page - 1) * query.limit)
          .limit(query.limit)
          .toArray(),
      ]);
      const [categories, series] = await Promise.all(
        (["categories", "series"] as const).map((kind) =>
          taxonomy(kind)
            .find(
              {
                _id: {
                  $in: rows.flatMap((row) =>
                    ids(
                      kind === "categories"
                        ? row.draft.categoryId
                        : row.draft.seriesId,
                    ),
                  ),
                },
              },
              { projection: { name: 1 } },
            )
            .toArray(),
        ),
      );
      const names = (items: Taxonomy[]) =>
        new Map(items.map((entry) => [entry._id.toHexString(), entry.name]));
      const categoryNames = names(categories!);
      const seriesNames = names(series!);
      return {
        total,
        page: query.page,
        limit: query.limit,
        items: rows.map((row) => ({
          id: row._id.toHexString(),
          title: row.draft.title,
          slug: row.draft.slug,
          status: status(row),
          draftVersion: row.draftVersion,
          updatedAt: row.updatedAt.toISOString(),
          category:
            categoryNames.get(row.draft.categoryId?.toHexString() ?? "") ??
            null,
          series:
            seriesNames.get(row.draft.seriesId?.toHexString() ?? "") ?? null,
        })),
      };
    },
    update(id: Id, expected: number, draft: z.output<typeof draftInput>) {
      const content: ArticleContent = {
        ...draft,
        ...renderDocument(draft.editorJson),
        coverAssetId: null,
        categoryId: draft.categoryId
          ? new mongo.ObjectId(draft.categoryId)
          : null,
        seriesId: draft.seriesId ? new mongo.ObjectId(draft.seriesId) : null,
        tagIds: draft.tagIds.map((value) => new mongo.ObjectId(value)),
      };
      return transact(async (session) => {
        const current = await get(id, session);
        if (current.lifecycle !== "ACTIVE" || current.draftVersion !== expected)
          throw conflict();
        if (fingerprint(content) === fingerprint(current.draft))
          return dto(current);
        await lockReferences(content, session, current.draft);
        if (content.slug !== current.draft.slug) {
          const existing = await slugs.findOne(
            { slug: content.slug },
            { session },
          );
          if (existing && !existing.articleId.equals(id)) throw taken();
          if (!existing) await reserve(content.slug, id, session);
          await slugs.deleteOne(
            { slug: current.draft.slug, articleId: id, kind: "RESERVED" },
            { session },
          );
        }
        const saved = await articles.findOneAndUpdate(
          {
            _id: id,
            authorId: owner,
            lifecycle: "ACTIVE",
            draftVersion: expected,
          },
          {
            $set: { draft: content },
            $inc: { draftVersion: 1 },
            $currentDate: { updatedAt: true },
          },
          { session, returnDocument: "after" },
        );
        if (!saved) throw conflict();
        return dto(saved);
      });
    },
    checkpoint(id: Id, expected: number) {
      return transact(async (session) => {
        const row = await get(id, session);
        if (row.lifecycle !== "ACTIVE" || row.draftVersion !== expected)
          throw conflict();
        const hash = fingerprint(row.draft);
        const latest = await revisions.findOne(
          { articleId: id },
          { session, sort: { revisionNo: -1 } },
        );
        if (latest?.fingerprint === hash)
          return { revisionNo: latest.revisionNo, created: false };
        const written = await articles.updateOne(
          {
            _id: id,
            authorId: owner,
            lifecycle: "ACTIVE",
            draftVersion: expected,
            nextRevisionNo: row.nextRevisionNo,
          },
          { $inc: { nextRevisionNo: 1 } },
          { session },
        );
        if (!written.matchedCount) throw conflict();
        await lockReferences(row.draft, session, row.draft);
        await revisions.insertOne(
          {
            _id: new mongo.ObjectId(),
            articleId: id,
            revisionNo: row.nextRevisionNo,
            snapshot: row.draft,
            fingerprint: hash,
            source: "SAVE",
            createdBy: owner,
            createdAt: new Date(),
          },
          { session },
        );
        const protectedIds = [
          row.liveRevisionId,
          row.schedule?.revisionId,
        ].filter((value) => value !== undefined);
        const expired = await revisions
          .find(
            {
              articleId: id,
              source: "SAVE",
              retained: { $ne: true },
              _id: { $nin: protectedIds },
            },
            { session, projection: { _id: 1 } },
          )
          .sort({ revisionNo: -1 })
          .skip(50)
          .limit(50)
          .toArray();
        if (expired.length)
          await revisions.deleteMany(
            { _id: { $in: expired.map((version) => version._id) } },
            { session },
          );
        await audit("ARTICLE", id, "ARTICLE_CHECKPOINT_CREATED", session);
        return { revisionNo: row.nextRevisionNo, created: true };
      });
    },
    async taxonomyList(kind: TaxonomyKind, query: z.output<typeof paging>) {
      const filter = query.q
        ? {
            $or: [
              { name: searchPattern(query.q) },
              { slug: searchPattern(query.q) },
            ],
          }
        : {};
      const storage = taxonomy(kind);
      const [total, entries] = await Promise.all([
        storage.countDocuments(filter),
        storage
          .find(filter)
          .sort({ nameNormalized: 1, _id: 1 })
          .skip((query.page - 1) * query.limit)
          .limit(query.limit)
          .toArray(),
      ]);
      return {
        total,
        page: query.page,
        limit: query.limit,
        items: entries.map(taxDto),
      };
    },
    saveTaxonomy(
      kind: TaxonomyKind,
      input: z.output<typeof taxonomyInput>,
      id?: Id,
    ) {
      return transact(async (session) => {
        const storage = taxonomy(kind);
        const values = {
          ...input,
          nameNormalized: input.name
            .normalize("NFKC")
            .replace(/\s+/g, " ")
            .toLowerCase(),
        };
        if (id) {
          const updated = await storage.findOneAndUpdate(
            { _id: id },
            { $set: values, $currentDate: { updatedAt: true } },
            { session, returnDocument: "after" },
          );
          if (!updated) throw missing();
          await audit("TAXONOMY", id, "TAXONOMY_UPDATED", session);
          return taxDto(updated);
        }
        const now = new Date();
        const row = {
          _id: new mongo.ObjectId(),
          ...values,
          referenceVersion: 0,
          ...(kind === "series" ? { orderVersion: 0 } : {}),
          createdAt: now,
          updatedAt: now,
        };
        await storage.insertOne(row, { session });
        await audit("TAXONOMY", row._id, "TAXONOMY_CREATED", session);
        return taxDto(row);
      });
    },
    deleteTaxonomy(kind: TaxonomyKind, id: Id) {
      return transact(async (session) => {
        const removed = await taxonomy(kind).deleteOne(
          { _id: id },
          { session },
        );
        if (!removed.deletedCount) throw missing();
        const field = links.find(([name]) => name === kind)![1];
        const options = { session, projection: { _id: 1 } };
        const linked = await articles.findOne(
          {
            $or: [{ ["draft." + field]: id }, { ["liveSummary." + field]: id }],
          },
          options,
        );
        const saved = await revisions.findOne(
          { ["snapshot." + field]: id },
          options,
        );
        if (linked || saved)
          throw new AccountError(
            409,
            "TAXONOMY_REFERENCED",
            "Remove the entry from its articles and retained revisions before deleting it.",
          );
        await audit("TAXONOMY", id, "TAXONOMY_DELETED", session);
      });
    },
  };
}
