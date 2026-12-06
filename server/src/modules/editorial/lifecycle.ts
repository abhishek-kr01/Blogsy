import type { mongo } from "mongoose";
import { AccountError } from "../auth/account.ts";
import { authCollections } from "../auth/store.ts";
import { communityCollections } from "../community/store.ts";
import { mediaReferences } from "../media/store.ts";
import { ideaCollection } from "./ideas.ts";
import { editorialCollections } from "./store.ts";

type Id = mongo.ObjectId;
type Session = mongo.ClientSession;
const missing = () =>
  new AccountError(
    409,
    "LIFECYCLE_CONFLICT",
    "The article changed or its permanent deletion has started.",
  );
const batchSize = 50;

export async function restoreArticle(
  db: mongo.Db,
  owner: Id,
  id: Id,
  expectedGeneration: number,
  session: Session,
) {
  const saved = await editorialCollections(db).articles.updateOne(
    {
      _id: id,
      authorId: owner,
      lifecycle: { $in: ["ARCHIVED", "TRASHED"] },
      purgeStartedAt: { $exists: false },
      scheduleGeneration: expectedGeneration,
    },
    {
      $set: { lifecycle: "ACTIVE" },
      $unset: {
        purgeAfter: "",
        liveRevisionId: "",
        liveSummary: "",
        schedule: "",
      },
      $inc: { scheduleGeneration: 1 },
      $currentDate: { updatedAt: true },
    },
    { session },
  );
  if (!saved.matchedCount) throw missing();
  await audit(db, owner, id, "ARTICLE_RESTORED", session);
  return { restored: true };
}

export async function requestArticlePurge(
  db: mongo.Db,
  owner: Id,
  id: Id,
  expectedGeneration: number,
  session: Session,
) {
  const saved = await editorialCollections(db).articles.updateOne(
    {
      _id: id,
      authorId: owner,
      lifecycle: "TRASHED",
      purgeStartedAt: { $exists: false },
      scheduleGeneration: expectedGeneration,
    },
    {
      $currentDate: { purgeStartedAt: true, purgeAfter: true, updatedAt: true },
    },
    { session },
  );
  if (!saved.matchedCount) throw missing();
  await audit(db, owner, id, "ARTICLE_PURGE_REQUESTED", session);
  return { queued: true };
}

function audit(
  db: mongo.Db,
  actorId: Id,
  entityId: Id,
  action: string,
  session: Session,
) {
  return authCollections(db).activity.insertOne(
    {
      actorId,
      entityId,
      entityType: "ARTICLE",
      action,
      safeMetadata: {},
      createdAt: new Date(),
    },
    { session },
  );
}

export async function purgeTrashedArticle(
  db: mongo.Db,
  client: mongo.MongoClient,
) {
  const { articles, revisions, slugs, operations, memberships } =
    editorialCollections(db);
  const { comments, reactions, reports, bookmarks, history, notifications } =
    communityCollections(db);
  // Persist the transition before removing any dependencies. Restore and other
  // worker instances contend on the same article record.
  const article = await articles.findOneAndUpdate(
    {
      lifecycle: "TRASHED",
      purgeAfter: { $lte: new Date() },
    },
    [{ $set: { purgeStartedAt: { $ifNull: ["$purgeStartedAt", "$$NOW"] } } }],
    { sort: { purgeAfter: 1, _id: 1 }, returnDocument: "after" },
  );
  if (!article) return false;
  return client.withSession((session) =>
    session.withTransaction(async () => {
      const id = article._id;
      const guard = {
        _id: id,
        lifecycle: "TRASHED" as const,
        purgeStartedAt: { $exists: true },
      };
      const held = await articles.updateOne(
        guard,
        { $currentDate: { updatedAt: true } },
        { session },
      );
      if (!held.matchedCount) return false;
      async function remove<T extends mongo.Document>(
        collection: mongo.Collection<T>,
        filter: mongo.Filter<T>,
      ) {
        const rows = await collection
          .find(filter, { session, projection: { _id: 1 } })
          .limit(batchSize)
          .toArray();
        await collection.deleteMany(
          { _id: { $in: rows.map((row) => row._id) } } as mongo.Filter<T>,
          { session },
        );
        return rows.length === batchSize;
      }
      const roots = await comments
        .find({ articleId: id }, { session, projection: { _id: 1 } })
        .limit(batchSize)
        .toArray();
      const ids = roots.map((entry) => entry._id);
      if (
        await remove(reactions, {
          targetType: "COMMENT",
          targetId: { $in: ids },
        })
      )
        return true;
      if (
        await remove(notifications, {
          type: { $in: ["REPLY", "APPROVAL", "MODERATION_PENDING"] },
          targetId: { $in: ids },
        })
      )
        return true;
      if (await remove(comments, { _id: { $in: ids } })) return true;
      const articleReports = await reports
        .find({ articleId: id }, { session, projection: { _id: 1 } })
        .limit(batchSize)
        .toArray();
      const reportIds = articleReports.map((row) => row._id);
      if (
        await remove(notifications, {
          type: "REPORT_NEW",
          targetId: { $in: reportIds },
        })
      )
        return true;
      if (await remove(reports, { _id: { $in: reportIds } })) return true;
      if (await remove(reactions, { targetType: "ARTICLE", targetId: id }))
        return true;
      if (await remove(bookmarks, { articleId: id })) return true;
      if (await remove(history, { articleId: id })) return true;
      if (
        await remove(notifications, {
          type: { $in: ["PUBLICATION", "PUBLICATION_FAILURE"] },
          targetId: id,
        })
      )
        return true;
      if (await remove(operations, { articleId: id })) return true;
      if (
        await remove(authCollections(db).jobs, {
          type: "ARTICLE_PUBLISH",
          articleId: id,
        })
      )
        return true;
      const snapshots = await revisions
        .find({ articleId: id }, { session, projection: { _id: 1 } })
        .limit(10)
        .toArray();
      for (const snapshot of snapshots)
        await mediaReferences(
          db,
          session,
          "REVISION",
          snapshot._id,
          article.authorId,
          [],
          "ARTICLE",
        );
      await revisions.deleteMany(
        { _id: { $in: snapshots.map((row) => row._id) } },
        { session },
      );
      if (snapshots.length === 10) return true;
      await mediaReferences(
        db,
        session,
        "DRAFT",
        id,
        article.authorId,
        [],
        "ARTICLE",
      );
      await memberships.deleteOne({ articleId: id }, { session });
      if (await remove(slugs, { articleId: id, kind: "RESERVED" })) return true;
      const publicSlugs = await slugs
        .find(
          { articleId: id, kind: { $in: ["CANONICAL", "ALIAS"] } },
          { session, projection: { _id: 1 } },
        )
        .limit(batchSize)
        .toArray();
      await slugs.updateMany(
        { _id: { $in: publicSlugs.map((row) => row._id) } },
        { $set: { kind: "RETIRED" } },
        { session },
      );
      if (publicSlugs.length === batchSize) return true;
      await ideaCollection(db).updateOne(
        { draftId: id },
        {
          $unset: { draftId: "" },
          $inc: { version: 1 },
          $currentDate: { updatedAt: true },
        },
        { session },
      );
      // Feedback keeps its generic unavailable article reference. No reader text is copied.
      await articles.deleteOne(guard, { session });
      await audit(db, article.authorId, id, "ARTICLE_PURGED", session);
      return true;
    }),
  );
}
