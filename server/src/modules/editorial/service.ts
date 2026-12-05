import { readSettings } from "../administration/settings.ts";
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
import { mediaCollections, mediaReferences } from "../media/store.ts";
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
  type Revision,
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
    coverAssetId: content.coverAssetId?.toHexString() ?? null,
    coverAlt: content.coverAlt ?? "",
    seo: { ...seo, socialAssetId: seo.socialAssetId?.toHexString() ?? null },
    commentsEnabled,
    featured,
  };
}

export function fingerprint(content: ArticleContent) {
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

function liveDto(
  article: Article,
  draftFingerprint = article.draftFingerprint,
): DraftRecord["live"] {
  const live = article.liveSummary;
  if (
    !live?.slug ||
    !live.publishedAt ||
    !live.updatedAt ||
    !live.fingerprint ||
    !article.liveRevisionId
  )
    return;
  return {
    slug: live.slug,
    publishedAt: live.publishedAt.toISOString(),
    updatedAt: live.updatedAt.toISOString(),
    hasUnpublishedChanges:
      live.fingerprint !== (draftFingerprint ?? fingerprint(article.draft)),
  };
}
function scheduleDto(row: Article) {
  const schedule = row.schedule;
  return schedule?.runAt && schedule.timezone
    ? {
        revisionId: String(schedule.revisionId),
        runAt: schedule.runAt.toISOString(),
        timezone: schedule.timezone,
        failure: schedule.failure,
        retryAt: schedule.retryAt?.toISOString(),
      }
    : undefined;
}
const dto = (article: Article): DraftRecord => ({
  id: article._id.toHexString(),
  draftVersion: article.draftVersion,
  updatedAt: article.updatedAt.toISOString(),
  draft: editable(article.draft),
  live: liveDto(article),
  generation: article.scheduleGeneration,
  lifecycle: article.lifecycle,
  purging: Boolean(article.purgeStartedAt),
  purgeAfter: article.purgeAfter?.toISOString(),
  schedule: scheduleDto(article),
});
const taxDto = ({
  _id,
  name,
  slug,
  description,
  active,
  coverAssetId,
}: Taxonomy): TaxonomyEntry => ({
  id: _id.toHexString(),
  name,
  slug,
  description,
  active,
  ...(coverAssetId !== undefined
    ? { coverAssetId: coverAssetId?.toHexString() ?? null }
    : {}),
});
export function draftImages(content: ArticleContent) {
  return [
    ...(content.coverAssetId
      ? [{ assetId: content.coverAssetId, fieldKey: "cover" }]
      : []),
    ...(content.seo.socialAssetId
      ? [{ assetId: content.seo.socialAssetId, fieldKey: "social" }]
      : []),
    ...(content.imageIds ?? []).map((id, index) => ({
      assetId: new mongo.ObjectId(id),
      fieldKey: "inline:" + index,
    })),
  ];
}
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
  async function releaseUnusedSlug(
    slug: string,
    articleId: Id,
    session: Transaction,
  ) {
    if (
      await revisions.findOne(
        { articleId, "snapshot.slug": slug },
        { session, projection: { _id: 1 } },
      )
    )
      return;
    await slugs.deleteOne({ slug, articleId, kind: "RESERVED" }, { session });
  }
  async function requireUnusedTaxonomy(
    kind: TaxonomyKind,
    id: Id,
    session: Transaction,
  ) {
    if (
      kind === "categories" &&
      (await readSettings(db, session)).value.defaultCategoryId === String(id)
    )
      throw new AccountError(
        409,
        "TAXONOMY_REFERENCED",
        "Change the default category in publication settings first.",
      );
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
        "Remove the entry from its articles and retained revisions before deactivating or deleting it.",
      );
  }
  async function create(
    source: ArticleContent | undefined,
    session: Transaction,
    title = "",
  ) {
    const _id = new mongo.ObjectId();
    const slug =
      (slugify(source?.title ?? title, 72) || "draft") +
      "-" +
      _id.toHexString();
    const { value: defaults } = await readSettings(db, session);
    const defaultCategory =
      !source && defaults.defaultCategoryId
        ? await taxonomy("categories").findOne(
            {
              _id: new mongo.ObjectId(defaults.defaultCategoryId),
              active: true,
            },
            { session },
          )
        : null;
    const draft: ArticleContent = source
      ? { ...source, slug }
      : {
          schemaVersion: 1,
          title,
          subtitle: "",
          excerpt: "",
          slug,
          coverAssetId: null,
          ...renderDocument({ type: "doc", content: [{ type: "paragraph" }] }),
          categoryId: defaultCategory?._id ?? null,
          tagIds: [],
          seriesId: null,
          seo: { title: "", description: "" },
          commentsEnabled: defaults.commentsEnabled,
          featured: false,
        };
    if (source || defaultCategory) await lockReferences(draft, session, source);
    const now = new Date();
    const row: Article = {
      _id,
      authorId: owner,
      lifecycle: "ACTIVE",
      draft,
      draftVersion: 1,
      draftFingerprint: fingerprint(draft),
      scheduleGeneration: 0,
      nextRevisionNo: 1,
      createdAt: now,
      updatedAt: now,
    };
    await reserve(slug, _id, session);
    await articles.insertOne(row, { session });
    if (source)
      await mediaReferences(
        db,
        session,
        "DRAFT",
        _id,
        owner,
        draftImages(draft),
        "ARTICLE",
      );
    await audit(
      "ARTICLE",
      _id,
      source ? "ARTICLE_DUPLICATED" : "ARTICLE_CREATED",
      session,
    );
    return dto(row);
  }

  async function pruneRevisions(id: Id, session: Transaction) {
    const row = await get(id, session);
    const protectedIds = [row.liveRevisionId, row.schedule?.revisionId].filter(
      (id) => id !== undefined,
    );
    const expired = await revisions
      .find(
        { articleId: id, retained: { $ne: true }, _id: { $nin: protectedIds } },
        { session, projection: { _id: 1, "snapshot.slug": 1 } },
      )
      .sort({ revisionNo: -1 })
      .skip(50)
      .limit(10)
      .toArray();
    if (!expired.length) return;
    await revisions.deleteMany(
      { _id: { $in: expired.map((version) => version._id) } },
      { session },
    );
    for (const revision of expired)
      await mediaReferences(
        db,
        session,
        "REVISION",
        revision._id,
        owner,
        [],
        "ARTICLE",
      );
    for (const slug of new Set(
      expired.map((revision) => revision.snapshot.slug),
    ))
      if (slug !== row.draft.slug) await releaseUnusedSlug(slug, id, session);
  }
  async function saveRevision(
    row: Article,
    snapshot: ArticleContent,
    source: Revision["source"],
    revisionNo: number,
    session: Transaction,
  ) {
    const id = new mongo.ObjectId();
    await mediaReferences(
      db,
      session,
      "REVISION",
      id,
      owner,
      draftImages(snapshot),
      "ARTICLE",
    );
    await revisions.insertOne(
      {
        _id: id,
        articleId: row._id,
        revisionNo,
        snapshot,
        fingerprint: fingerprint(snapshot),
        source,
        createdBy: owner,
        createdAt: new Date(),
      },
      { session },
    );
    return id;
  }

  return {
    create: () => transact((session) => create(undefined, session)),
    createFromIdea: (title: string, session: Transaction) =>
      create(undefined, session, title),
    pruneRevisions,
    async revisionList(id: Id, page: { page: number; limit: number }) {
      const row = await get(id);
      if (row.purgeStartedAt) throw missing();
      const filter = { articleId: id };
      const [total, versions] = await Promise.all([
        revisions.countDocuments(filter),
        revisions
          .find(filter, {
            projection: {
              "snapshot.title": 1,
              revisionNo: 1,
              source: 1,
              createdAt: 1,
              fingerprint: 1,
            },
          })
          .sort({ revisionNo: -1 })
          .skip((page.page - 1) * page.limit)
          .limit(page.limit)
          .toArray(),
      ]);
      const currentFingerprint = fingerprint(row.draft);
      return {
        ...page,
        total,
        draftVersion: row.draftVersion,
        lifecycle: row.lifecycle,
        items: versions.map((item) => ({
          id: String(item._id),
          title: item.snapshot.title,
          number: item.revisionNo,
          source: item.source,
          createdAt: item.createdAt,
          live: item._id.equals(row.liveRevisionId),
          scheduled: item._id.equals(row.schedule?.revisionId),
          sameAsDraft: item.fingerprint === currentFingerprint,
        })),
      };
    },
    async restoreRevision(
      id: Id,
      revisionId: Id,
      expected: number,
      session: Transaction,
    ) {
      const row = await get(id, session);
      if (row.lifecycle !== "ACTIVE" || row.draftVersion !== expected)
        throw conflict();
      const chosen = await revisions.findOne(
        { _id: revisionId, articleId: id },
        { session },
      );
      if (!chosen) throw missing();
      if (chosen.fingerprint === fingerprint(row.draft)) return dto(row);
      const next = chosen.snapshot;
      await lockReferences(next, session, next);
      const slug = await slugs.findOne({ slug: next.slug }, { session });
      if (slug && (!slug.articleId.equals(id) || slug.kind === "RETIRED"))
        throw taken();
      if (!slug) await reserve(next.slug, id, session);
      const latest = await revisions.findOne(
        { articleId: id },
        { session, sort: { revisionNo: -1 } },
      );
      let revisionNo = row.nextRevisionNo;
      if (latest?.fingerprint !== fingerprint(row.draft))
        await saveRevision(row, row.draft, "SAVE", revisionNo++, session);
      await saveRevision(row, next, "RESTORE", revisionNo++, session);
      await mediaReferences(
        db,
        session,
        "DRAFT",
        id,
        owner,
        draftImages(next),
        "ARTICLE",
      );
      const saved = await articles.findOneAndUpdate(
        { _id: id },
        {
          $set: {
            draft: next,
            draftFingerprint: chosen.fingerprint,
            nextRevisionNo: revisionNo,
          },
          $inc: { draftVersion: 1 },
          $currentDate: { updatedAt: true },
        },
        { session, returnDocument: "after" },
      );
      await pruneRevisions(id, session);
      await audit("ARTICLE", id, "ARTICLE_REVISION_RESTORED", session);
      return dto(saved!);
    },
    duplicate: (id: Id) =>
      transact(async (session) => {
        const row = await get(id, session);
        if (row.purgeStartedAt) throw missing();
        return create(row.draft, session);
      }),
    get: async (id: Id) => dto(await get(id)),
    async preview(id: Id, revisionId?: Id) {
      return transact(async (session) => {
        const row = await get(id, session);
        if (row.purgeStartedAt || (!revisionId && row.lifecycle !== "ACTIVE"))
          throw missing();
        const revision = revisionId
          ? await revisions.findOne(
              { articleId: id, _id: revisionId },
              { session },
            )
          : null;
        if (revisionId && !revision) throw missing();
        const snapshot = revision?.snapshot ?? row.draft;
        const rendered = renderDocument(snapshot.editorJson, true);
        const media = mediaCollections(db);
        const expected = draftImages({
          ...snapshot,
          imageIds: rendered.imageIds,
        }).filter((item) => item.fieldKey !== "social");
        for (const item of expected) {
          const asset = await media.assets.findOne(
            {
              _id: item.assetId,
              uploaderId: owner,
              purpose: "ARTICLE",
              status: "READY",
            },
            { session, projection: { _id: 1 } },
          );
          const reference = await media.references.findOne(
            {
              ...item,
              ownerType: revisionId ? "REVISION" : "DRAFT",
              ownerId: revisionId ?? id,
            },
            { session, projection: { _id: 1 } },
          );
          if (!asset || !reference)
            throw new AccountError(
              409,
              "MEDIA_UNAVAILABLE",
              "A saved image is unavailable. Return to the editor to update the draft.",
            );
        }
        const author = await authCollections(db).users.findOne(
          { _id: owner },
          { session, projection: { displayName: 1 } },
        );
        const category = snapshot.categoryId
          ? await taxonomy("categories").findOne(
              { _id: snapshot.categoryId },
              { session, projection: { name: 1 } },
            )
          : null;
        const series = snapshot.seriesId
          ? await taxonomy("series").findOne(
              { _id: snapshot.seriesId },
              { session, projection: { name: 1 } },
            )
          : null;
        const { title, subtitle, excerpt, coverAssetId, coverAlt } =
          editable(snapshot);
        return {
          id: id.toHexString(),
          draftVersion: row.draftVersion,
          revisionNo: revision?.revisionNo,
          title,
          subtitle,
          excerpt,
          coverAssetId,
          coverAlt,
          author: author?.displayName ?? "Owner",
          category: category?.name ?? null,
          series: series?.name ?? null,
          html: rendered.sanitizedHtml,
          headings: rendered.headings,
          readingMinutes: rendered.readingMinutes,
        };
      });
    },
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
              draftFingerprint: 1,
              lifecycle: 1,
              liveRevisionId: 1,
              "liveSummary.slug": 1,
              "liveSummary.publishedAt": 1,
              "liveSummary.updatedAt": 1,
              "liveSummary.fingerprint": 1,
              schedule: 1,
              scheduleGeneration: 1,
              purgeAfter: 1,
              purgeStartedAt: 1,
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
      const legacyIds = rows
        .filter((row) => row.liveSummary && !row.draftFingerprint)
        .map((row) => row._id);
      const legacyDrafts = legacyIds.length
        ? await articles
            .find({ _id: { $in: legacyIds } }, { projection: { draft: 1 } })
            .toArray()
        : [];
      const legacyFingerprints = new Map(
        legacyDrafts.map((row) => [String(row._id), fingerprint(row.draft)]),
      );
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
          live: liveDto(
            row,
            row.draftFingerprint ??
              legacyFingerprints.get(String(row._id)) ??
              "",
          ),
          generation: row.scheduleGeneration,
          schedule: scheduleDto(row),
          purgeAfter: row.purgeAfter?.toISOString(),
          purging: Boolean(row.purgeStartedAt),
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
        coverAssetId: draft.coverAssetId
          ? new mongo.ObjectId(draft.coverAssetId)
          : null,
        seo: {
          title: draft.seo.title,
          description: draft.seo.description,
          socialAssetId: draft.seo.socialAssetId
            ? new mongo.ObjectId(draft.seo.socialAssetId)
            : null,
        },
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
        if (draft.coverAssetId === undefined)
          content.coverAssetId = current.draft.coverAssetId ?? null;
        if (draft.coverAlt === undefined)
          content.coverAlt = current.draft.coverAlt;
        if (draft.seo.socialAssetId === undefined)
          content.seo.socialAssetId = current.draft.seo.socialAssetId;
        const draftFingerprint = fingerprint(content);
        if (
          draftFingerprint ===
          (current.draftFingerprint ?? fingerprint(current.draft))
        )
          return dto(current);
        await lockReferences(content, session, current.draft);
        await mediaReferences(
          db,
          session,
          "DRAFT",
          id,
          owner,
          draftImages(content),
          "ARTICLE",
        );
        if (content.slug !== current.draft.slug) {
          const existing = await slugs.findOne(
            { slug: content.slug },
            { session },
          );
          if (existing && !existing.articleId.equals(id)) throw taken();
          if (!existing) await reserve(content.slug, id, session);
          await releaseUnusedSlug(current.draft.slug, id, session);
        }
        const saved = await articles.findOneAndUpdate(
          {
            _id: id,
            authorId: owner,
            lifecycle: "ACTIVE",
            draftVersion: expected,
          },
          {
            $set: { draft: content, draftFingerprint },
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
        await saveRevision(row, row.draft, "SAVE", row.nextRevisionNo, session);
        await pruneRevisions(id, session);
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
        const { coverAssetId, ...fields } = input;
        if (coverAssetId !== undefined && kind !== "series")
          throw new AccountError(
            422,
            "VALIDATION_ERROR",
            "Only a series can have a cover.",
          );
        const cover = coverAssetId ? new mongo.ObjectId(coverAssetId) : null;
        const values = {
          ...fields,
          ...(coverAssetId !== undefined ? { coverAssetId: cover } : {}),
          nameNormalized: input.name
            .normalize("NFKC")
            .replace(/\s+/g, " ")
            .toLowerCase(),
        };
        if (id) {
          if (
            fields.active === false &&
            (await storage.findOne(
              { _id: id, active: true },
              { session, projection: { _id: 1 } },
            ))
          )
            await requireUnusedTaxonomy(kind, id, session);
          const updated = await storage.findOneAndUpdate(
            { _id: id },
            { $set: values, $currentDate: { updatedAt: true } },
            { session, returnDocument: "after" },
          );
          if (!updated) throw missing();
          if (coverAssetId !== undefined)
            await mediaReferences(
              db,
              session,
              "SERIES",
              id,
              owner,
              cover ? [{ assetId: cover, fieldKey: "cover" }] : [],
              "ARTICLE",
            );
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
        if (cover)
          await mediaReferences(
            db,
            session,
            "SERIES",
            row._id,
            owner,
            [{ assetId: cover, fieldKey: "cover" }],
            "ARTICLE",
          );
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
        if (kind === "series")
          await mediaReferences(
            db,
            session,
            "SERIES",
            id,
            owner,
            [],
            "ARTICLE",
          );
        await requireUnusedTaxonomy(kind, id, session);
        await audit("TAXONOMY", id, "TAXONOMY_DELETED", session);
      });
    },
  };
}
