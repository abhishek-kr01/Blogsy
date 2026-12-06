import { mongo } from "mongoose";
import sharp from "sharp";
import { slugify } from "@blogsy/shared";
import { AccountError } from "../auth/account.ts";
import { guardAdminSession } from "../auth/admin.ts";
import type { Current } from "../auth/service.ts";
import { day } from "../auth/crypto.ts";
import { authCollections } from "../auth/store.ts";
import { queueCommunication } from "../communication/store.ts";
import { mediaCollections, mediaReferences } from "../media/store.ts";
import { providerSignal, type MediaRuntime } from "../media/service.ts";
import { renderDocument } from "./document.ts";
import {
  editorialCollections,
  type Article,
  type ArticleContent,
  type LiveSummary,
} from "./store.ts";
import { draftImages, editorial, fingerprint } from "./service.ts";

type Id = mongo.ObjectId;
type Session = mongo.ClientSession;
const invalid = (field: string, message: string) =>
  new AccountError(422, "PUBLICATION_VALIDATION", message, [
    { field, message },
  ]);
const stale = () =>
  new AccountError(
    409,
    "PUBLICATION_CONFLICT",
    "The article changed. Reload its saved state before trying again.",
  );
const missing = () =>
  new AccountError(404, "NOT_FOUND", "The article or series is unavailable.");
const mediaError = () =>
  new AccountError(
    503,
    "PUBLICATION_MEDIA",
    "A private image derivative could not be verified. The live article was left intact.",
  );
const idempotencyConflict = () =>
  new AccountError(
    409,
    "REQUEST_KEY_CONFLICT",
    "This request key belongs to a different publication request.",
  );

function altMissing(node: ArticleContent["editorJson"]): boolean {
  return (
    (node.type === "assetImage" && !String(node.attrs?.alt ?? "").trim()) ||
    (node.content?.some(altMissing) ?? false)
  );
}

export const publicationJobKey = (id: Id, generation: number) =>
  "publish:" + id.toHexString() + ":" + generation;

export async function cancelPublicationJob(
  db: mongo.Db,
  row: Article,
  session: Session,
) {
  const now = new Date();
  await authCollections(db).jobs.updateOne(
    {
      businessKey: publicationJobKey(row._id, row.scheduleGeneration),
      state: { $ne: "SUCCEEDED" },
    },
    {
      $set: {
        state: "CANCELLED",
        updatedAt: now,
        expiresAt: new Date(now.getTime() + 30 * day),
      },
      $unset: { claimToken: "", leaseUntil: "" },
    },
    { session },
  );
}

export function validatePublication(source: ArticleContent) {
  if (!source.title.trim()) throw invalid("title", "Enter an article title.");
  if (source.schemaVersion !== 1)
    throw invalid("editorJson", "This saved document format is unsupported.");
  if (!source.slug || slugify(source.slug, 100) !== source.slug)
    throw invalid("slug", "Choose a valid article slug.");
  let rendered: ReturnType<typeof renderDocument>;
  try {
    rendered = renderDocument(source.editorJson);
  } catch {
    throw invalid("editorJson", "Review the saved article content.");
  }
  if (!rendered.plainText.trim())
    throw invalid(
      "editorJson",
      "Write some article content before publishing.",
    );
  if (!source.categoryId)
    throw invalid("categoryId", "Choose an active primary category.");
  if (new Set(source.tagIds.map(String)).size !== source.tagIds.length)
    throw invalid("tagIds", "Choose each tag once.");
  if (altMissing(source.editorJson))
    throw invalid("editorJson", "Add alt text to each inline image.");
  if (source.coverAssetId && !source.coverAlt?.trim())
    throw invalid("coverAlt", "Add alt text to the cover.");
  return rendered;
}

export function publication(
  db: mongo.Db,
  client: mongo.MongoClient,
  actor:
    | Current
    | {
        ownerId: Id;
        jobId: Id;
        claimToken: string;
        generation: number;
        revisionId: Id;
      },
  runtime: MediaRuntime,
) {
  const { articles, revisions, slugs, taxonomy, memberships, operations } =
    editorialCollections(db);
  const { assets, references } = mediaCollections(db);
  const { activity } = authCollections(db);
  const scheduled = "jobId" in actor ? actor : undefined;
  const owner = "user" in actor ? actor.user._id : actor.ownerId;
  const { jobs, users } = authCollections(db);
  const transact = <T>(work: (session: Session) => Promise<T>) =>
    client.withSession((session) =>
      session.withTransaction(() => work(session)),
    );
  async function requireOwner(session: Session) {
    if ("jobId" in actor) {
      const held = await jobs.updateOne(
        {
          _id: actor.jobId,
          state: "RUNNING",
          claimToken: actor.claimToken,
          $expr: { $gt: ["$leaseUntil", "$$NOW"] },
        },
        { $currentDate: { updatedAt: true } },
        { session },
      );
      if (!held.matchedCount) throw stale();
      const enabled = await users.updateOne(
        {
          _id: owner,
          role: "ADMIN",
          status: "ACTIVE",
          "mfa.enabledAt": { $type: "date" },
        },
        { $currentDate: { updatedAt: true } },
        { session },
      );
      if (!enabled.matchedCount)
        throw new AccountError(
          401,
          "AUTH_REQUIRED",
          "Studio MFA is unavailable.",
        );
      return;
    }
    if (!(await guardAdminSession(db, actor, session)))
      throw new AccountError(
        401,
        "AUTH_REQUIRED",
        "Sign in to Studio and verify MFA.",
      );
  }
  async function get(id: Id, session?: Session) {
    const row = await articles.findOne(
      { _id: id, authorId: owner, lifecycle: "ACTIVE" },
      { session },
    );
    if (!row) throw missing();
    if (
      scheduled &&
      (row.scheduleGeneration !== scheduled.generation ||
        !row.schedule?.revisionId.equals(scheduled.revisionId) ||
        row.schedule.failure ||
        !row.schedule.runAt ||
        row.schedule.runAt > new Date())
    )
      throw stale();
    return row;
  }
  async function audit(
    id: Id,
    action: string,
    session: Session,
    entityType: "ARTICLE" | "TAXONOMY" = "ARTICLE",
  ) {
    await activity.insertOne(
      {
        actorId: owner,
        entityType,
        entityId: id,
        action,
        safeMetadata: {},
        createdAt: new Date(),
      },
      { session },
    );
  }
  async function setMembership(
    row: Article,
    next: Id | null,
    session: Session,
  ) {
    const existing = await memberships.findOne(
      { articleId: row._id },
      { session },
    );
    if (existing && next?.equals(existing.seriesId)) return;
    if (existing) {
      await memberships.deleteOne({ _id: existing._id }, { session });
      await taxonomy("series").updateOne(
        { _id: existing.seriesId },
        { $inc: { orderVersion: 1 } },
        { session },
      );
    }
    if (next) {
      await taxonomy("series").updateOne(
        { _id: next },
        { $inc: { orderVersion: 1 } },
        { session },
      );
      const tail = await memberships.findOne(
        { seriesId: next },
        { session, sort: { position: -1 } },
      );
      await memberships.insertOne(
        {
          seriesId: next,
          articleId: row._id,
          position: (tail?.position ?? 0) + 1,
        },
        { session },
      );
    }
  }
  async function replay(
    id: Id,
    requestKey: string,
    payload: string,
    session?: Session,
  ) {
    const previous = await operations.findOne(
      { articleId: id, requestKey },
      { session },
    );
    if (previous && previous.payload !== payload) throw idempotencyConflict();
    return previous?.result;
  }

  return {
    async publish(
      id: Id,
      input: {
        expectedDraftVersion: number;
        revisionId?: string;
        requestKey: string;
        confirm: true;
      },
    ) {
      const payload = JSON.stringify([
        input.expectedDraftVersion,
        input.revisionId ?? null,
        scheduled ? scheduled.generation : "PUBLISH",
      ]);
      const committed = await replay(id, input.requestKey, payload);
      if (committed) return committed;
      const row = await get(id);
      if (!scheduled && row.draftVersion !== input.expectedDraftVersion)
        throw stale();
      const prior = input.revisionId
        ? await revisions.findOne({
            _id: new mongo.ObjectId(input.revisionId),
            articleId: id,
          })
        : null;
      if (input.revisionId && !prior)
        throw invalid(
          "revisionId",
          "Choose a saved revision from this article.",
        );
      const source = prior?.snapshot ?? row.draft;
      const rendered = validatePublication(source);
      const content = { ...source, ...rendered };
      const hash = fingerprint(content);
      const sourceHash = fingerprint(source);
      const images = draftImages(content);
      const series = content.seriesId
        ? await taxonomy("series").findOne({
            _id: content.seriesId,
            active: true,
          })
        : null;
      if (content.seriesId && !series)
        throw invalid("seriesId", "Choose an active series.");
      if (series?.coverAssetId)
        images.push({ assetId: series.coverAssetId, fieldKey: "series-cover" });
      const unique = [
        ...new Map(
          images.map((ref) => [String(ref.assetId), ref.assetId]),
        ).values(),
      ];
      const prepared = unique.length
        ? await assets
            .find({
              _id: { $in: unique },
              uploaderId: owner,
              purpose: "ARTICLE",
              status: "READY",
            })
            .toArray()
        : [];
      if (prepared.length !== unique.length)
        throw invalid("media", "Replace unavailable article images.");
      if (prepared.length && !runtime.storage) throw mediaError();
      const deadline = AbortSignal.timeout(scheduled ? 50_000 : 70_000);
      for (const asset of prepared) {
        if (!asset.derivatives.length) throw mediaError();
        for (const derivative of asset.derivatives) {
          try {
            deadline.throwIfAborted();
            const bytes = await runtime.storage!.get(
              derivative.key,
              AbortSignal.any([deadline, providerSignal(runtime)]),
              derivative.bytes,
            );
            const metadata = await sharp(bytes, {
              limitInputPixels: 5_120_000,
              failOn: "warning",
            }).metadata();
            if (
              !bytes.length ||
              metadata.format !== "webp" ||
              metadata.width !== derivative.width ||
              metadata.height !== derivative.height
            )
              throw Error("Invalid media");
            await sharp(bytes, {
              limitInputPixels: 5_120_000,
              failOn: "warning",
            }).stats();
          } catch {
            throw mediaError();
          }
        }
      }
      try {
        return await transact(async (session) => {
          await requireOwner(session);
          const repeated = await replay(id, input.requestKey, payload, session);
          if (repeated) return repeated;
          const current = await get(id, session);
          if (
            (!scheduled &&
              current.draftVersion !== input.expectedDraftVersion) ||
            current.scheduleGeneration !== row.scheduleGeneration
          )
            throw stale();
          const selected = prior
            ? await revisions.findOne(
                { _id: prior._id, articleId: id },
                { session },
              )
            : undefined;
          if (
            (prior && !selected) ||
            fingerprint(selected?.snapshot ?? current.draft) !== sourceHash
          )
            throw stale();
          for (const [kind, field, values] of [
            ["categories", "categoryId", [content.categoryId!]],
            ["tags", "tagIds", content.tagIds],
            ["series", "seriesId", content.seriesId ? [content.seriesId] : []],
          ] as const) {
            if (!values.length) continue;
            const lock = await taxonomy(kind).updateMany(
              { _id: { $in: values }, active: true },
              { $inc: { referenceVersion: 1 } },
              { session },
            );
            if (lock.matchedCount !== values.length)
              throw invalid(field, "Choose active taxonomy entries.");
          }
          if (content.seriesId) {
            const currentSeries = await taxonomy("series").findOne(
              { _id: content.seriesId },
              { session },
            );
            if (
              String(currentSeries?.coverAssetId ?? "") !==
              String(series?.coverAssetId ?? "")
            )
              throw stale();
          }
          for (const asset of prepared) {
            const saved = await assets.findOne(
              {
                _id: asset._id,
                status: "READY",
                uploaderId: owner,
                purpose: "ARTICLE",
              },
              { session },
            );
            if (
              !saved ||
              JSON.stringify(saved.derivatives) !==
                JSON.stringify(asset.derivatives)
            )
              throw mediaError();
          }
          for (const image of images) {
            const scope =
              image.fieldKey === "series-cover"
                ? {
                    ownerType: "SERIES" as const,
                    ownerId: content.seriesId!,
                    fieldKey: "cover",
                  }
                : {
                    ownerType: prior
                      ? ("REVISION" as const)
                      : ("DRAFT" as const),
                    ownerId: prior?._id ?? id,
                    fieldKey: image.fieldKey,
                  };
            if (
              !(await references.findOne(
                { assetId: image.assetId, ...scope },
                { session },
              ))
            )
              throw invalid(
                "media",
                "Save the correct image references before publishing.",
              );
          }
          const slug = await slugs.findOne({ slug: content.slug }, { session });
          if (slug && (!slug.articleId.equals(id) || slug.kind === "RETIRED"))
            throw new AccountError(
              409,
              "SLUG_CONFLICT",
              "That article slug is unavailable.",
            );
          const now = new Date();
          const revisionId = scheduled
            ? scheduled.revisionId
            : new mongo.ObjectId();
          await mediaReferences(
            db,
            session,
            "REVISION",
            revisionId,
            owner,
            images,
            "ARTICLE",
          );
          if (!scheduled)
            await revisions.insertOne(
              {
                _id: revisionId,
                articleId: id,
                revisionNo: current.nextRevisionNo,
                snapshot: content,
                fingerprint: hash,
                source: "PUBLISH",
                createdBy: owner,
                createdAt: now,
              },
              { session },
            );
          await slugs.updateMany(
            { articleId: id, slug: { $ne: content.slug }, kind: "CANONICAL" },
            { $set: { kind: "ALIAS" } },
            { session },
          );
          await slugs.updateOne(
            { slug: content.slug, articleId: id },
            { $set: { kind: "CANONICAL" }, $setOnInsert: { createdAt: now } },
            { session, upsert: true },
          );
          await setMembership(current, content.seriesId, session);
          const publishedAt = current.liveSummary?.publishedAt ?? now;
          const summary: LiveSummary = {
            slug: content.slug,
            title: content.title,
            excerpt: content.excerpt,
            coverAssetId: content.coverAssetId,
            seriesCoverAssetId: series?.coverAssetId ?? null,
            categoryId: content.categoryId!,
            tagIds: content.tagIds,
            seriesId: content.seriesId,
            featured: content.featured,
            commentsEnabled: content.commentsEnabled,
            publishedAt,
            updatedAt: now,
            searchText: content.plainText,
            fingerprint: hash,
          };
          await articles.updateOne(
            { _id: id },
            {
              $set: {
                liveRevisionId: revisionId,
                liveSummary: summary,
                firstPublishedAt: current.firstPublishedAt ?? now,
              },
              $unset: { schedule: "" },
              $inc: {
                nextRevisionNo: scheduled ? 0 : 1,
                scheduleGeneration: 1,
              },
              $currentDate: { updatedAt: true },
            },
            { session },
          );
          await audit(
            id,
            current.liveRevisionId
              ? "ARTICLE_UPDATED_LIVE"
              : "ARTICLE_PUBLISHED",
            session,
          );
          const result = {
            slug: content.slug,
            publishedAt: publishedAt.toISOString(),
            updatedAt: now.toISOString(),
            generation: current.scheduleGeneration + 1,
            revisionId: revisionId.toHexString(),
          };
          await operations.insertOne(
            { articleId: id, requestKey: input.requestKey, payload, result },
            { session },
          );
          if (current.schedule && !scheduled)
            await cancelPublicationJob(db, current, session);
          if (scheduled)
            await jobs.updateOne(
              { _id: scheduled.jobId, claimToken: scheduled.claimToken },
              {
                $set: {
                  state: "SUCCEEDED",
                  completedAt: now,
                  updatedAt: now,
                  expiresAt: new Date(now.getTime() + 30 * day),
                },
                $unset: { claimToken: "", leaseUntil: "" },
              },
              { session },
            );
          await editorial(db, client, owner).pruneRevisions(id, session);
          if (!current.liveSummary?.publishedAt && !current.liveRevisionId)
            await queueCommunication(
              db,
              "PUBLICATION",
              "publication-notice:" + id,
              id,
              session,
            );
          return result;
        });
      } catch (error) {
        const repeated = await replay(id, input.requestKey, payload);
        if (repeated) return repeated;
        if (error instanceof mongo.MongoServerError && error.code === 11000)
          throw new AccountError(
            409,
            "SLUG_CONFLICT",
            "That article slug is unavailable.",
          );
        throw error;
      }
    },
    async unpublish(
      id: Id,
      expectedDraftVersion: number,
      expectedGeneration: number,
      action: "UNPUBLISH" | "ARCHIVE" | "TRASH" = "UNPUBLISH",
    ) {
      return transact(async (session) => {
        await requireOwner(session);
        const row = await articles.findOne(
          {
            _id: id,
            authorId: owner,
            lifecycle: {
              $in: action === "TRASH" ? ["ACTIVE", "ARCHIVED"] : ["ACTIVE"],
            },
          },
          { session },
        );
        if (!row) throw missing();
        if (
          row.draftVersion !== expectedDraftVersion ||
          row.scheduleGeneration !== expectedGeneration
        )
          throw stale();
        if (action === "UNPUBLISH" && !row.liveRevisionId) throw stale();
        if (row.schedule) await cancelPublicationJob(db, row, session);
        await articles.updateOne(
          { _id: id },
          {
            $set: {
              ...(action === "ARCHIVE"
                ? { lifecycle: "ARCHIVED" as const }
                : {}),
              ...(action === "TRASH"
                ? {
                    lifecycle: "TRASHED" as const,
                    purgeAfter: new Date(Date.now() + 30 * day),
                  }
                : {}),
            },
            $unset: { liveRevisionId: "", liveSummary: "", schedule: "" },
            $inc: { scheduleGeneration: 1 },
            $currentDate: { updatedAt: true },
          },
          { session },
        );
        await setMembership(row, null, session);
        await audit(
          id,
          action === "UNPUBLISH"
            ? "ARTICLE_UNPUBLISHED"
            : action === "ARCHIVE"
              ? "ARTICLE_ARCHIVED"
              : "ARTICLE_TRASHED",
          session,
        );
        return { generation: expectedGeneration + 1 };
      });
    },
    async seriesOrder(id: Id) {
      const series = await taxonomy("series").findOne({ _id: id });
      if (!series) throw missing();
      const entries = await memberships
        .find({ seriesId: id })
        .sort({ position: 1 })
        .limit(501)
        .toArray();
      const items = await articles
        .find(
          {
            _id: { $in: entries.map((item) => item.articleId) },
            lifecycle: "ACTIVE",
            liveRevisionId: { $exists: true },
            "liveSummary.seriesId": id,
          },
          { projection: { liveSummary: 1 } },
        )
        .toArray();
      return {
        orderVersion: series.orderVersion ?? 0,
        items: entries.flatMap((entry) => {
          const article = items.find((item) =>
            item._id.equals(entry.articleId),
          );
          return article?.liveSummary
            ? [{ id: String(article._id), title: article.liveSummary.title }]
            : [];
        }),
      };
    },
    async reorder(id: Id, expected: number, articleIds: Id[]) {
      return transact(async (session) => {
        await requireOwner(session);
        const series = await taxonomy("series").updateOne(
          { _id: id, orderVersion: expected, active: true },
          { $inc: { orderVersion: 1 } },
          { session },
        );
        if (!series.matchedCount) throw stale();
        const all = await memberships
          .find({ seriesId: id }, { session })
          .limit(501)
          .toArray();
        if (
          all.length !== articleIds.length ||
          new Set(articleIds.map(String)).size !== all.length ||
          articleIds.some(
            (articleId) =>
              !all.some((entry) => entry.articleId.equals(articleId)),
          )
        )
          throw invalid(
            "articleIds",
            "Provide every current live series member once.",
          );
        if (
          (await articles.countDocuments(
            {
              _id: { $in: articleIds },
              lifecycle: "ACTIVE",
              liveRevisionId: { $exists: true },
              "liveSummary.seriesId": id,
            },
            { session },
          )) !== articleIds.length
        )
          throw stale();
        await memberships.deleteMany({ seriesId: id }, { session });
        if (articleIds.length)
          await memberships.insertMany(
            articleIds.map((articleId, index) => ({
              articleId,
              seriesId: id,
              position: index + 1,
            })),
            { session },
          );
        await audit(id, "SERIES_REORDERED", session, "TAXONOMY");
        return { orderVersion: expected + 1 };
      });
    },
  };
}
