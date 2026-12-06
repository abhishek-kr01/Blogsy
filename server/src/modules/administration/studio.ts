import { mongo } from "mongoose";
import { z } from "zod";
import { AccountError } from "../auth/account.ts";
import { day } from "../auth/crypto.ts";
import { authCollections, type User } from "../auth/store.ts";
import { communityCollections } from "../community/store.ts";
import { communications } from "../communication/store.ts";
import { editorialCollections } from "../editorial/store.ts";
import { scheduling } from "../editorial/scheduling.ts";
import { mediaCollections, queueMedia } from "../media/store.ts";
import { analytics, reportRange } from "./metrics.ts";

type Id = mongo.ObjectId;
type Session = mongo.ClientSession;
export const studioPage = z.object({
  page: z.coerce.number().int().min(1).max(250).default(1),
});
export const readerQuery = studioPage.extend({
  q: z.string().trim().max(120).default(""),
  filter: z
    .enum(["all", "active", "suspended", "restricted", "trusted"])
    .default("all"),
});
const pageSize = 20;
const unavailable = () =>
  new AccountError(
    409,
    "OPERATION_CONFLICT",
    "The current state has changed or this operation is unavailable.",
  );
const readerFilter = {
  role: "READER" as const,
  status: { $in: ["ACTIVE", "SUSPENDED"] as User["status"][] },
};
const readerProjection = {
  displayName: 1,
  emailNormalized: 1,
  status: 1,
  emailVerifiedAt: 1,
  commentRestricted: 1,
  commentTrusted: 1,
  createdAt: 1,
};
const readerView = (row: User) => ({
  id: String(row._id),
  name: row.displayName,
  email: row.emailNormalized,
  status: row.status,
  verified: Boolean(row.emailVerifiedAt),
  restricted: row.commentRestricted,
  trusted: Boolean(row.commentTrusted),
  createdAt: row.createdAt,
});
export function readers(db: mongo.Db) {
  const { users, sessions, activity } = authCollections(db);
  const { comments } = communityCollections(db);
  return {
    async list(query: z.output<typeof readerQuery>) {
      const prefix = new RegExp(
        "^" + query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i",
      );
      const filter: mongo.Filter<User> = {
        ...readerFilter,
        ...(query.filter === "active"
          ? { status: "ACTIVE" }
          : query.filter === "suspended"
            ? { status: "SUSPENDED" }
            : query.filter === "restricted"
              ? { commentRestricted: true }
              : query.filter === "trusted"
                ? { commentTrusted: true }
                : {}),
        ...(query.q
          ? {
              $or: [
                { displayName: prefix },
                { emailNormalized: query.q.toLowerCase() },
              ],
            }
          : {}),
      };
      const [total, rows] = await Promise.all([
        users.countDocuments(filter, { maxTimeMS: 4000 }),
        users
          .find(filter, { projection: readerProjection, maxTimeMS: 4000 })
          .sort({ _id: -1 })
          .skip((query.page - 1) * pageSize)
          .limit(pageSize)
          .toArray(),
      ]);
      return {
        items: rows.map(readerView),
        total,
        page: query.page,
        limit: pageSize,
      };
    },
    async detail(id: Id) {
      const row = await users.findOne(
        { _id: id, ...readerFilter },
        { projection: readerProjection },
      );
      if (!row)
        throw new AccountError(404, "NOT_FOUND", "The reader is unavailable.");
      const moderation = await comments
        .aggregate<{ _id: string; count: number }>(
          [
            { $match: { authorId: id } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          { maxTimeMS: 4000 },
        )
        .toArray();
      return {
        ...readerView(row),
        comments: Object.fromEntries(
          moderation.map(({ _id, count }) => [_id, count]),
        ),
      };
    },
    async changeStatus(
      actor: Id,
      id: Id,
      action: "suspend" | "restore",
      reason: string,
      session: Session,
    ) {
      const now = new Date();
      const suspended = action === "suspend";
      const result = await users.updateOne(
        { _id: id, role: "READER", status: suspended ? "ACTIVE" : "SUSPENDED" },
        {
          $set: { status: suspended ? "SUSPENDED" : "ACTIVE", updatedAt: now },
          $inc: { authVersion: 1, communityVersion: 1 },
        },
        { session },
      );
      if (!result.matchedCount) throw unavailable();
      await sessions.updateMany(
        { userId: id, revokedAt: { $exists: false } },
        { $set: { revokedAt: now, updatedAt: now } },
        { session },
      );
      await activity.insertOne(
        {
          actorId: actor,
          entityId: id,
          entityType: "READER",
          createdAt: now,
          action: suspended ? "READER_SUSPENDED" : "READER_RESTORED",
          reasonCode: reason,
          safeMetadata: {},
        },
        { session },
      );
      return { status: suspended ? "SUSPENDED" : "ACTIVE" };
    },
  };
}

const actions = [
  "USER",
  "ARTICLE",
  "TAXONOMY",
  "COMMENT",
  "READER",
  "REPORT",
] as const;
export const activityQuery = studioPage.extend({
  entity: z.enum(actions).optional(),
});
export async function activityLog(
  db: mongo.Db,
  { page, entity }: z.output<typeof activityQuery>,
) {
  const { activity, users } = authCollections(db);
  const filter = entity ? { entityType: entity } : {};
  const [total, rows] = await Promise.all([
    activity.countDocuments(filter),
    activity
      .find(filter, {
        projection: {
          action: 1,
          actorId: 1,
          entityType: 1,
          entityId: 1,
          createdAt: 1,
        },
      })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
  ]);
  const actors = await users
    .find(
      { _id: { $in: rows.map((row) => row.actorId) }, role: "ADMIN" },
      { projection: { displayName: 1 } },
    )
    .toArray();
  const names = new Map(
    actors.map((row) => [String(row._id), row.displayName]),
  );
  return {
    total,
    page,
    limit: pageSize,
    items: rows.map(
      ({ _id, action, actorId, entityType, entityId, createdAt }) => ({
        id: String(_id),
        action,
        actor: names.get(String(actorId)) ?? "Account or system",
        entityType,
        entityId: String(entityId),
        createdAt,
      }),
    ),
  };
}

const jobStates = [
  "READY",
  "RUNNING",
  "RETRY",
  "SUCCEEDED",
  "DEAD",
  "NEEDS_REVIEW",
  "CANCELLED",
] as const;
export const jobsQuery = studioPage.extend({
  state: z.enum(jobStates).optional(),
});
const safeErrors: Record<string, string> = {
  PUBLICATION_MEDIA: "Private media verification failed",
  PUBLICATION_ATTEMPTS_EXHAUSTED: "Publication retry limit reached",
  PUBLICATION_VALIDATION: "The saved revision needs validation",
  ACCOUNT_CLEANUP_EXHAUSTED: "Account cleanup needs review",
  MEDIA_CLEANUP_EXHAUSTED: "Media cleanup needs review",
  PROVIDER_UNCERTAIN: "Provider outcome is uncertain",
  INTERRUPTED_PROVIDER_ATTEMPT: "Provider attempt was interrupted",
  PROVIDER_THROTTLED: "Provider rate limited the request",
};
export async function jobsList(
  db: mongo.Db,
  { page, state }: z.output<typeof jobsQuery>,
) {
  const { jobs } = authCollections(db);
  const filter = state ? { state } : {};
  const [total, rows, uncertain] = await Promise.all([
    jobs.countDocuments(filter),
    jobs
      .find(filter, {
        projection: {
          type: 1,
          state: 1,
          runAt: 1,
          attempts: 1,
          maxAttempts: 1,
          updatedAt: 1,
          lastError: 1,
        },
      })
      .sort({ updatedAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
    communications(db).deliveries.countDocuments({ status: "UNKNOWN" }),
  ]);
  return {
    total,
    page,
    limit: pageSize,
    uncertain,
    items: rows.map((row) => ({
      id: String(row._id),
      type: row.type,
      state: row.state,
      runAt: row.runAt,
      attempts: row.attempts,
      maxAttempts: row.maxAttempts,
      updatedAt: row.updatedAt,
      summary: row.lastError
        ? Object.hasOwn(safeErrors, row.lastError)
          ? safeErrors[row.lastError]
          : "Operation needs attention"
        : undefined,
      retryable:
        (row.state === "DEAD" && row.type === "ARTICLE_PUBLISH") ||
        (row.state === "NEEDS_REVIEW" &&
          ["ACCOUNT_DELETE", "MEDIA_CLEANUP"].includes(row.type)),
    })),
  };
}

export async function retryJob(
  db: mongo.Db,
  client: mongo.MongoClient,
  actor: Id,
  id: Id,
  reason: string,
  expectedUpdatedAt: Date,
  session: Session,
) {
  const { jobs, activity, users } = authCollections(db);
  const job = await jobs.findOne(
    { _id: id, updatedAt: expectedUpdatedAt },
    { session },
  );
  if (!job) throw unavailable();
  const now = new Date();
  if (job.type === "ARTICLE_PUBLISH" && job.state === "DEAD" && job.articleId) {
    await scheduling(db, client).control(
      job.articleId,
      actor,
      { expectedGeneration: job.generation, action: "RETRY", confirm: true },
      session,
    );
  } else if (
    job.state === "NEEDS_REVIEW" &&
    job.type === "ACCOUNT_DELETE" &&
    job.deletionUserId &&
    (await users.findOne(
      { _id: job.deletionUserId, role: "READER", status: "DELETING" },
      { session },
    ))
  ) {
    await jobs.updateOne(
      { _id: id, state: job.state, generation: job.generation },
      {
        $set: {
          state: "READY",
          attempts: 0,
          runAt: now,
          deliverBy: new Date(now.getTime() + 30 * day),
          updatedAt: now,
        },
        $inc: { generation: 1 },
        $unset: { completedAt: "", lastError: "", expiresAt: "" },
      },
      { session },
    );
  } else if (
    job.state === "NEEDS_REVIEW" &&
    job.type === "MEDIA_CLEANUP" &&
    job.assetId &&
    (await mediaCollections(db).assets.findOne(
      { _id: job.assetId },
      { session },
    ))
  ) {
    await queueMedia(db, job.assetId, now, session);
  } else throw unavailable();
  await activity.insertOne(
    {
      actorId: actor,
      entityId: id,
      entityType: "USER",
      action: "JOB_RETRY_REQUESTED",
      createdAt: now,
      reasonCode: reason,
      safeMetadata: {},
    },
    { session },
  );
  return { queued: true };
}

export async function studioOverview(db: mongo.Db) {
  const { articles } = editorialCollections(db);
  const { jobs } = authCollections(db);
  const { comments, reports } = communityCollections(db);
  const { campaigns } = communications(db);
  const [
    metrics,
    published,
    drafts,
    scheduled,
    pendingDiscussion,
    pendingReports,
    pendingFeedback,
    contact,
    failedJobs,
    draftCampaigns,
    recent,
  ] = await Promise.all([
    analytics(db, reportRange({})),
    articles.countDocuments({
      lifecycle: "ACTIVE",
      liveRevisionId: { $exists: true },
    }),
    articles.countDocuments({
      lifecycle: "ACTIVE",
      liveRevisionId: { $exists: false },
    }),
    articles.countDocuments({
      lifecycle: "ACTIVE",
      schedule: { $exists: true },
    }),
    comments.countDocuments({
      $or: [
        { status: "PENDING" },
        { status: "APPROVED", pendingText: { $exists: true } },
      ],
    }),
    reports.countDocuments({ status: "OPEN" }),
    db
      .collection("suggestions")
      .countDocuments({ status: { $in: ["SUBMITTED", "UNDER_REVIEW"] } }),
    db.collection("contactMessages").countDocuments({ status: "NEW" }),
    jobs.countDocuments({ state: { $in: ["DEAD", "NEEDS_REVIEW"] } }),
    campaigns.countDocuments({ status: "DRAFT" }),
    activityLog(db, { page: 1 }),
  ]);
  return {
    counts: {
      published,
      drafts,
      scheduled,
      readers: metrics.activeReaders,
      subscribers: metrics.activeSubscribers,
    },
    engagement: {
      views: metrics.views,
      likes: metrics.likes,
      bookmarks: metrics.bookmarks,
      comments: metrics.comments,
    },
    pending: {
      pendingDiscussion,
      pendingReports,
      pendingFeedback,
      contact,
      failedJobs,
      draftCampaigns,
    },
    recent: recent.items.slice(0, 5),
  };
}
