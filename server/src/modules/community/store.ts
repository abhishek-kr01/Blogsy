import type { mongo } from "mongoose";

type Id = mongo.ObjectId;
export type NotificationType =
  | "REPLY"
  | "APPROVAL"
  | "FEEDBACK_NEW"
  | "CONTACT_NEW"
  | "FEEDBACK_RESPONSE"
  | "FEEDBACK_STATUS"
  | "PUBLICATION"
  | "PUBLICATION_FAILURE"
  | "MODERATION_PENDING"
  | "REPORT_NEW"
  | "CAMPAIGN_FAILURE";
export type Comment = {
  articleId: Id;
  authorId?: Id;
  authorRoleSnapshot: "READER" | "ADMIN";
  rootId: Id | null;
  replyToId?: Id;
  status: "PENDING" | "APPROVED" | "REJECTED" | "REMOVED" | "DELETED";
  visibleText?: string;
  pendingText?: string;
  version: number;
  createdAt: Date;
  approvedAt?: Date;
  editedAt?: Date;
  pinnedAt?: Date;
  moderationReason?: string;
};
export type Report = {
  reporterId?: Id;
  commentId: Id;
  articleId: Id;
  reasonCode: string;
  detail?: string;
  createdAt: Date;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  resolution?: string;
  resolvedBy?: Id;
  resolvedAt?: Date;
};
export const communityCollections = (db: mongo.Db) => ({
  bookmarks: db.collection<{ userId: Id; articleId: Id; createdAt: Date }>(
    "bookmarks",
  ),
  reactions: db.collection<{
    userId: Id;
    targetType: "ARTICLE" | "COMMENT";
    targetId: Id;
    kind: "LIKE";
    createdAt: Date;
  }>("reactions"),
  history: db.collection<{
    userId: Id;
    articleId: Id;
    lastReadAt: Date;
    generation: number;
    progress?: number;
    expiresAt: Date;
  }>("readingHistory"),
  comments: db.collection<Comment>("comments"),
  reports: db.collection<Report>("reports"),
  notifications: db.collection<{
    recipientId: Id;
    targetId: Id;
    type: NotificationType;
    dedupeKey: string;
    createdAt: Date;
    expiresAt: Date;
    readAt?: Date;
  }>("notifications"),
});

export async function migrateCommunity(db: mongo.Db) {
  const { bookmarks, reactions, history, comments, reports, notifications } =
    communityCollections(db);
  await Promise.all([
    bookmarks.createIndexes([
      { key: { articleId: 1 } },
      { key: { userId: 1, articleId: 1 }, unique: true },
      { key: { userId: 1, createdAt: -1 } },
    ]),
    reactions.createIndexes([
      { key: { userId: 1, targetType: 1, targetId: 1, kind: 1 }, unique: true },
      { key: { targetType: 1, targetId: 1, kind: 1 } },
      { key: { userId: 1, targetType: 1, createdAt: -1 } },
    ]),
    history.createIndexes([
      { key: { articleId: 1 } },
      { key: { userId: 1, articleId: 1 }, unique: true },
      { key: { userId: 1, lastReadAt: -1 } },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]),
    comments.createIndexes([
      { key: { articleId: 1, rootId: 1, status: 1, createdAt: -1, _id: 1 } },
      { key: { articleId: 1, status: 1, pinnedAt: -1, createdAt: -1 } },
      { key: { authorId: 1, createdAt: -1 } },
      { key: { status: 1, createdAt: -1 } },
    ]),
    reports.createIndexes([
      { key: { articleId: 1 } },
      {
        key: { reporterId: 1, commentId: 1 },
        unique: true,
        partialFilterExpression: { reporterId: { $type: "objectId" } },
      },
      { key: { status: 1, createdAt: -1 } },
    ]),
    notifications.createIndexes([
      { key: { recipientId: 1, dedupeKey: 1 }, unique: true },
      { key: { recipientId: 1, readAt: 1, createdAt: -1 } },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]),
  ]);
}

export async function detachCommunity(
  db: mongo.Db,
  session: mongo.ClientSession,
  userId: Id,
) {
  const limit = 100;
  let remaining = false;
  async function batch(collection: string, filter: mongo.Document) {
    const rows = await db
      .collection(collection)
      .find(filter, { session, projection: { _id: 1 } })
      .limit(limit + 1)
      .toArray();
    remaining ||= rows.length > limit;
    return { _id: { $in: rows.slice(0, limit).map((row) => row._id) } };
  }
  for (const [collection, field] of [
    ["bookmarks", "userId"],
    ["reactions", "userId"],
    ["readingHistory", "userId"],
    ["notifications", "recipientId"],
    ["reports", "reporterId"],
  ] as const) {
    await db
      .collection(collection)
      .deleteMany(await batch(collection, { [field]: userId }), { session });
  }
  const { comments } = communityCollections(db);
  await comments.updateMany(
    await batch("comments", { authorId: userId, status: "APPROVED" }),
    {
      $unset: { authorId: "", pendingText: "", moderationReason: "" },
      $inc: { version: 1 },
    },
    { session },
  );
  await comments.updateMany(
    await batch("comments", { authorId: userId, status: { $ne: "APPROVED" } }),
    {
      $set: { status: "DELETED" },
      $unset: {
        authorId: "",
        visibleText: "",
        pendingText: "",
        pinnedAt: "",
        moderationReason: "",
      },
      $inc: { version: 1 },
    },
    { session },
  );
  return remaining;
}
