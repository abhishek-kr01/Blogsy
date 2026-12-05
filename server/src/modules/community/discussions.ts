import type { CommunityNotification, DiscussionComment } from "@blogsy/shared";
import type { mongo } from "mongoose";
import { AccountError } from "../auth/account.ts";
import { authCollections } from "../auth/store.ts";
import type { User } from "../auth/store.ts";
import {
  articleLookup,
  conflict,
  library,
  missing,
  windowed,
} from "./library.ts";
import type { Id, Page, Tx } from "./library.ts";
import { communityCollections } from "./store.ts";
import type { Comment, Report, NotificationType } from "./store.ts";
import {
  notify as recordNotice,
  notifyOwner,
} from "../communication/notifications.ts";

const exposed = ["APPROVED", "REMOVED", "DELETED"] as const;
const blocked = () =>
  new AccountError(
    403,
    "DISCUSSION_RESTRICTED",
    "This discussion is closed or your account cannot post.",
  );

export function discussions(db: mongo.Db) {
  const { comments, reports, reactions, notifications } =
    communityCollections(db);
  const { users, activity } = authCollections(db);
  const articles = library(db);
  async function visible(id: Id, session?: Tx) {
    const row = await comments.findOne(
      { _id: id, status: "APPROVED" },
      { session },
    );
    if (!row) throw missing();
    if (
      row.rootId &&
      !(await comments.findOne(
        {
          _id: row.rootId,
          articleId: row.articleId,
          status: { $in: [...exposed] },
        },
        { session },
      ))
    )
      throw missing();
    return row;
  }
  async function checkPosting(user: User, articleId: Id, session: Tx) {
    if (
      user.commentRestricted ||
      !(await articles.liveArticle(articleId, session, true)).commentsEnabled
    )
      throw blocked();
  }
  async function display(
    rows: mongo.WithId<Comment>[],
    privateView = false,
  ): Promise<DiscussionComment[]> {
    const ids = rows.flatMap((row) => (row.authorId ? [row.authorId] : []));
    const names = new Map(
      (
        await users
          .find(
            { _id: { $in: ids }, status: "ACTIVE" },
            { projection: { displayName: 1 } },
          )
          .toArray()
      ).map((row) => [String(row._id), row.displayName]),
    );
    const totals = new Map(
      (
        await reactions
          .aggregate<{ _id: Id; total: number }>([
            {
              $match: {
                targetType: "COMMENT",
                targetId: {
                  $in: rows
                    .filter((r) => r.status === "APPROVED")
                    .map((r) => r._id),
                },
                kind: "LIKE",
              },
            },
            { $group: { _id: "$targetId", total: { $sum: 1 } } },
          ])
          .toArray()
      ).map((row) => [String(row._id), row.total]),
    );
    return rows.map((row) => ({
      id: String(row._id),
      name:
        row.status === "REMOVED" || row.status === "DELETED"
          ? ""
          : (names.get(String(row.authorId)) ??
            (row.authorRoleSnapshot === "ADMIN" ? "Blogsy" : "Deleted reader")),
      author: row.status === "APPROVED" && row.authorRoleSnapshot === "ADMIN",
      text:
        row.status === "APPROVED"
          ? (row.visibleText ?? "")
          : privateView
            ? (row.pendingText ?? "")
            : "",
      date: row.createdAt.toISOString(),
      status: row.status,
      pinned: !!row.pinnedAt && row.status === "APPROVED",
      likes: totals.get(String(row._id)) ?? 0,
      replyToId: row.replyToId && String(row.replyToId),
      ...(privateView
        ? { pendingText: row.pendingText, version: row.version }
        : {}),
    }));
  }
  async function notify(
    row: mongo.WithId<Comment>,
    type: "REPLY" | "APPROVAL",
    session: Tx,
  ) {
    const reply =
      type === "REPLY" && row.replyToId
        ? await comments.findOne(
            {
              _id: row.replyToId,
              articleId: row.articleId,
              status: "APPROVED",
            },
            { session },
          )
        : null;
    const recipientId = type === "APPROVAL" ? row.authorId : reply?.authorId;
    if (!recipientId || (reply && recipientId.equals(row.authorId))) return;
    const eligible = await users.updateOne(
      {
        _id: recipientId,
        status: "ACTIVE",
        emailVerifiedAt: { $exists: true },
        ...(type === "REPLY"
          ? { "notificationPreferences.replies": true }
          : {}),
      },
      { $inc: { communityVersion: 1 } },
      { session },
    );
    if (!eligible.matchedCount) return;
    await recordNotice(db, recipientId, type, row._id, session);
  }
  async function audit(
    actor: User,
    id: Id,
    entityType: "COMMENT" | "READER" | "REPORT",
    action: string,
    reason: string,
    session: Tx,
  ) {
    await activity.insertOne(
      {
        actorId: actor._id,
        entityId: id,
        entityType,
        action,
        safeMetadata: {},
        reasonCode: reason,
        createdAt: new Date(),
      },
      { session },
    );
  }
  async function owned(user: User, id: Id, session: Tx) {
    const row = await comments.findOne(
      {
        _id: id,
        authorId: user._id,
        status: { $in: ["APPROVED", "PENDING", "REJECTED"] },
      },
      { session },
    );
    if (!row) throw missing();
    return row;
  }
  const scrub = { visibleText: "", pendingText: "", pinnedAt: "" } as const;

  return {
    visible,
    async roots(
      articleId: Id,
      page: Page,
      sort: "newest" | "oldest",
      focus?: Id,
    ) {
      const article = await articles.liveArticle(articleId);
      const target = focus
        ? await comments.findOne({ _id: focus, articleId, status: "APPROVED" })
        : null;
      const order = sort === "oldest" ? 1 : -1;
      const rows = await comments
        .aggregate<mongo.WithId<Comment> & { replies: number }>(
          [
            {
              $match: {
                articleId,
                rootId: null,
                status: { $in: [...exposed] },
                ...(target ? { _id: target.rootId ?? target._id } : {}),
              },
            },
            { $sort: { pinnedAt: -1, createdAt: order, _id: order } },
            {
              $lookup: {
                from: "comments",
                localField: "_id",
                foreignField: "rootId",
                pipeline: [
                  { $match: { articleId, status: "APPROVED" } },
                  { $count: "total" },
                ],
                as: "replyCount",
              },
            },
            {
              $set: {
                replies: {
                  $ifNull: [{ $arrayElemAt: ["$replyCount.total", 0] }, 0],
                },
              },
            },
            {
              $match: {
                $or: [{ status: "APPROVED" }, { replies: { $gt: 0 } }],
              },
            },
            ...windowed(target ? { page: 1, limit: 1 } : page),
            { $project: { pendingText: 0, moderationReason: 0 } },
          ],
          { maxTimeMS: 4000 },
        )
        .toArray();
      const items = await display(rows);
      return {
        enabled: article.commentsEnabled,
        likes: await articles.likes("ARTICLE", articleId),
        items: items.map((item, i) => ({ ...item, replies: rows[i]!.replies })),
        ...(target && items.length
          ? {
              focused: true,
              focusedReply: target.rootId
                ? (await display([target]))[0]
                : undefined,
            }
          : {}),
      };
    },
    async replies(id: Id, page: Page) {
      const root = await comments.findOne({
        _id: id,
        rootId: null,
        status: { $in: [...exposed] },
      });
      if (!root) throw missing();
      await articles.liveArticle(root.articleId);
      const visibleReplies = {
        articleId: root.articleId,
        rootId: id,
        status: "APPROVED" as const,
      };
      if (
        root.status !== "APPROVED" &&
        !(await comments.findOne(visibleReplies, { projection: { _id: 1 } }))
      )
        throw missing();
      const rows = await comments
        .find(visibleReplies, {
          projection: { pendingText: 0, moderationReason: 0 },
          maxTimeMS: 4000,
        })
        .sort({ createdAt: 1, _id: 1 })
        .skip((page.page - 1) * page.limit)
        .limit(page.limit)
        .toArray();
      return display(rows);
    },
    async create(
      user: User,
      articleId: Id,
      text: string,
      replyId: Id | undefined,
      session: Tx,
    ) {
      await checkPosting(user, articleId, session);
      const parent = replyId ? await visible(replyId, session) : null;
      if (parent && !parent.articleId.equals(articleId)) throw missing();
      const direct = user.role === "ADMIN" || user.commentTrusted === true;
      const now = new Date();
      const row: Comment = {
        articleId,
        authorId: user._id,
        authorRoleSnapshot: user.role,
        rootId: parent ? (parent.rootId ?? parent._id) : null,
        ...(parent ? { replyToId: parent._id } : {}),
        status: direct ? "APPROVED" : "PENDING",
        version: 1,
        createdAt: now,
        ...(direct
          ? { visibleText: text, approvedAt: now }
          : { pendingText: text }),
      };
      const result = await comments.insertOne(row, { session });
      if (direct && parent)
        await notify({ ...row, _id: result.insertedId }, "REPLY", session);
      if (!direct)
        await notifyOwner(db, "MODERATION_PENDING", result.insertedId, session);
      return {
        id: String(result.insertedId),
        status: row.status,
        version: row.version,
      };
    },
    async edit(user: User, id: Id, text: string, version: number, session: Tx) {
      const row = await owned(user, id, session);
      await checkPosting(user, row.articleId, session);
      if (row.version !== version) throw conflict();
      if (text === (row.pendingText ?? row.visibleText))
        return { status: row.status, version, pending: !!row.pendingText };
      const direct = user.role === "ADMIN";
      await comments.updateOne(
        { _id: id, version },
        {
          $set: direct
            ? { visibleText: text, editedAt: new Date() }
            : {
                pendingText: text,
                ...(row.status === "APPROVED" ? {} : { status: "PENDING" }),
              },
          $inc: { version: 1 },
        },
        { session },
      );
      if (direct)
        await audit(
          user,
          id,
          "COMMENT",
          "COMMENT_EDITED",
          "AUTHOR_EDIT",
          session,
        );
      else await notifyOwner(db, "MODERATION_PENDING", id, session);
      return {
        status: row.status === "REJECTED" ? "PENDING" : row.status,
        version: version + 1,
        pending: !direct,
      };
    },
    async removeOwn(user: User, id: Id, session: Tx) {
      const row = await comments.findOne(
        { _id: id, authorId: user._id },
        { session },
      );
      if (!row) throw missing();
      if (row.status === "DELETED" || row.status === "REMOVED") return;
      // Allow deletion from private activity after the article is withdrawn.
      await db
        .collection("articles")
        .updateOne(
          { _id: row.articleId },
          { $inc: { communityVersion: 1 } },
          { session },
        );
      await comments.updateOne(
        { _id: id },
        { $set: { status: "DELETED" }, $unset: scrub, $inc: { version: 1 } },
        { session },
      );
      await reactions.deleteMany(
        { targetType: "COMMENT", targetId: id },
        { session },
      );
    },
    async report(
      user: User,
      id: Id,
      input: { reasonCode: string; detail?: string },
      session: Tx,
    ) {
      const row = await visible(id, session);
      if (row.authorId?.equals(user._id))
        throw new AccountError(
          422,
          "VALIDATION_ERROR",
          "You cannot report your own comment.",
        );
      await articles.liveArticle(row.articleId, session, true);
      const result = await reports.updateOne(
        { reporterId: user._id, commentId: id },
        {
          $setOnInsert: {
            ...input,
            articleId: row.articleId,
            status: "OPEN",
            createdAt: new Date(),
          },
        },
        { session, upsert: true },
      );
      if (result.upsertedId)
        await notifyOwner(db, "REPORT_NEW", result.upsertedId, session);
      return !!result.upsertedCount;
    },
    async queue(page: Page, status?: Comment["status"], id?: Id) {
      const rows = await comments
        .aggregate<mongo.WithId<Comment> & { article?: { title: string } }>(
          [
            {
              $match: {
                ...(id ? { _id: id } : {}),
                ...(status === "PENDING"
                  ? { pendingText: { $exists: true } }
                  : status
                    ? { status }
                    : {}),
              },
            },
            { $sort: { createdAt: -1, _id: -1 } },
            ...windowed(page),
            ...articleLookup(db, "articleId", true),
          ],
          { maxTimeMS: 4000 },
        )
        .toArray();
      return (await display(rows, true)).map((row, i) => ({
        ...row,
        readerId:
          rows[i]!.authorRoleSnapshot === "READER"
            ? rows[i]!.authorId?.toHexString()
            : undefined,
        article: rows[i]!.article?.title,
      }));
    },
    async moderate(
      actor: User,
      id: Id,
      action: "approve" | "reject" | "remove" | "pin" | "unpin",
      version: number,
      reason: string,
      session: Tx,
    ) {
      const row = await comments.findOne({ _id: id }, { session });
      if (!row) throw missing();
      if (
        row.version !== version ||
        row.status === "DELETED" ||
        row.status === "REMOVED"
      )
        throw conflict();
      const common = {
        $inc: { version: 1 },
        $set: { moderationReason: reason },
      };
      if (action === "approve" || action === "pin")
        await articles.liveArticle(row.articleId, session, true);
      else
        await db
          .collection("articles")
          .updateOne(
            { _id: row.articleId },
            { $inc: { communityVersion: 1 } },
            { session },
          );
      if (action === "approve") {
        if (!row.pendingText) throw conflict();
        if (
          row.rootId &&
          !(await comments.findOne(
            {
              _id: row.rootId,
              articleId: row.articleId,
              status: { $in: [...exposed] },
            },
            { session },
          ))
        )
          throw conflict();
        const first = row.status !== "APPROVED";
        const user =
          row.authorId &&
          (await users.findOne(
            {
              _id: row.authorId,
              role: "READER",
              status: "ACTIVE",
              emailVerifiedAt: { $exists: true },
              commentRestricted: false,
            },
            { session },
          ));
        if (!user) throw conflict();
        await users.updateOne(
          { _id: user._id },
          {
            ...(first ? { $set: { commentTrusted: true } } : {}),
            $inc: { communityVersion: 1 },
          },
          { session },
        );
        await comments.updateOne(
          { _id: id, version },
          {
            ...common,
            $set: {
              ...common.$set,
              status: "APPROVED",
              visibleText: row.pendingText,
              ...(first
                ? { approvedAt: new Date() }
                : { editedAt: new Date() }),
            },
            $unset: { pendingText: "" },
          },
          { session },
        );
        if (first) {
          await notify(row, "APPROVAL", session);
          if (row.replyToId) await notify(row, "REPLY", session);
        }
      } else if (action === "reject") {
        if (!row.pendingText) throw conflict();
        await comments.updateOne(
          { _id: id, version },
          {
            ...common,
            $set: {
              ...common.$set,
              status: row.status === "APPROVED" ? "APPROVED" : "REJECTED",
            },
            $unset: { pendingText: "" },
          },
          { session },
        );
      } else if (action === "remove") {
        await comments.updateOne(
          { _id: id, version },
          {
            ...common,
            $set: { ...common.$set, status: "REMOVED" },
            $unset: scrub,
          },
          { session },
        );
        await reactions.deleteMany(
          { targetType: "COMMENT", targetId: id },
          { session },
        );
      } else {
        if (row.rootId || row.status !== "APPROVED") throw conflict();
        await comments.updateOne(
          { _id: id, version },
          action === "pin"
            ? { ...common, $set: { ...common.$set, pinnedAt: new Date() } }
            : { ...common, $unset: { pinnedAt: "" } },
          { session },
        );
      }
      await audit(
        actor,
        id,
        "COMMENT",
        "COMMENT_" + action.toUpperCase(),
        reason,
        session,
      );
    },
    async restrict(
      actor: User,
      id: Id,
      action: "restrict-comments" | "allow-comments" | "revoke-trust",
      reason: string,
      session: Tx,
    ) {
      const result = await users.updateOne(
        { _id: id, role: "READER", status: "ACTIVE" },
        {
          $set:
            action === "revoke-trust"
              ? { commentTrusted: false }
              : { commentRestricted: action === "restrict-comments" },
          $inc: { communityVersion: 1 },
        },
        { session },
      );
      if (!result.matchedCount) throw missing();
      await audit(
        actor,
        id,
        "READER",
        action.toUpperCase().replaceAll("-", "_"),
        reason,
        session,
      );
    },
    async readers(page: Page, filter: "active" | "restricted" | "trusted") {
      const rows = await users
        .find(
          {
            role: "READER",
            status: "ACTIVE",
            ...(filter === "restricted"
              ? { commentRestricted: true }
              : filter === "trusted"
                ? { commentTrusted: true }
                : {}),
          },
          {
            projection: {
              displayName: 1,
              commentTrusted: 1,
              commentRestricted: 1,
            },
            maxTimeMS: 4000,
          },
        )
        .sort({ _id: -1 })
        .skip((page.page - 1) * page.limit)
        .limit(page.limit)
        .toArray();
      return rows.map((row) => ({
        id: String(row._id),
        name: row.displayName,
        restricted: row.commentRestricted,
        trusted: !!row.commentTrusted,
      }));
    },
    async reportQueue(page: Page, status?: Report["status"], id?: Id) {
      const rows = await reports
        .find(id ? { _id: id } : { status: status ?? "OPEN" }, {
          maxTimeMS: 4000,
        })
        .sort({ createdAt: -1, _id: -1 })
        .skip((page.page - 1) * page.limit)
        .limit(page.limit)
        .toArray();
      return rows.map((row) => ({
        id: String(row._id),
        commentId: String(row.commentId),
        reasonCode: row.reasonCode,
        detail: row.detail,
        status: row.status,
        resolution: row.resolution,
      }));
    },
    async resolveReport(
      actor: User,
      id: Id,
      status: "RESOLVED" | "DISMISSED",
      resolution: string,
      session: Tx,
    ) {
      const result = await reports.updateOne(
        { _id: id, status: "OPEN" },
        {
          $set: {
            status,
            resolution,
            resolvedBy: actor._id,
            resolvedAt: new Date(),
          },
        },
        { session },
      );
      if (!result.matchedCount) throw conflict();
      await audit(actor, id, "REPORT", "REPORT_" + status, resolution, session);
    },
    async inbox(recipientId: Id, page: Page, unread: boolean, owner = false) {
      const filter = { recipientId, expiresAt: { $gt: new Date() } };
      const rows = await notifications
        .aggregate<
          mongo.WithId<{
            type: NotificationType;
            targetId: Id;
            createdAt: Date;
            readAt?: Date;
            target?: { _id: Id; article?: { slug: string } };
          }>
        >(
          [
            {
              $match: {
                ...filter,
                ...(unread ? { readAt: { $exists: false } } : {}),
              },
            },
            { $sort: { createdAt: -1, _id: -1 } },
            ...windowed(page),
            {
              $lookup: {
                from: "comments",
                localField: "targetId",
                foreignField: "_id",
                pipeline: [
                  { $match: { status: "APPROVED" } },
                  ...articleLookup(db, "articleId"),
                  { $project: { article: 1 } },
                ],
                as: "target",
              },
            },
            { $unwind: { path: "$target", preserveNullAndEmptyArrays: true } },
          ],
          { maxTimeMS: 4000 },
        )
        .toArray();
      const items = await Promise.all(
        rows.map(async (row): Promise<CommunityNotification> => {
          const base = {
            id: String(row._id),
            date: row.createdAt.toISOString(),
            read: !!row.readAt,
          };
          const targetId = row.targetId;
          const target = String(targetId);
          if (
            row.type === "FEEDBACK_RESPONSE" ||
            row.type === "FEEDBACK_STATUS"
          ) {
            const available = await db
              .collection("suggestions")
              .findOne({ _id: targetId, userId: recipientId });
            return {
              ...base,
              message: available
                ? row.type === "FEEDBACK_RESPONSE"
                  ? "The author responded to your suggestion."
                  : "Your suggestion status changed."
                : "This suggestion is unavailable.",
              href: available
                ? "/my-library/suggestions?item=" + target
                : undefined,
            };
          }
          if (row.type === "PUBLICATION") {
            const article = await articles
              .liveArticle(targetId)
              .catch(() => null);
            return {
              ...base,
              message: article
                ? "A new article was published."
                : "This article is unavailable.",
              href: article ? "/articles/" + article.slug : undefined,
            };
          }
          if (row.type !== "REPLY" && row.type !== "APPROVAL") {
            const destinations = {
              PUBLICATION_FAILURE: [
                "articles",
                "/studio/articles/" + target + "/edit",
                "A publication attempt needs attention.",
              ],
              FEEDBACK_NEW: [
                "suggestions",
                "/studio/community/feedback",
                "A reader submitted a suggestion.",
              ],
              CONTACT_NEW: [
                "contactMessages",
                "/studio/community/contact",
                "A new contact message arrived.",
              ],
              MODERATION_PENDING: [
                "comments",
                "/studio/community/discussions",
                "A discussion needs moderation.",
              ],
              REPORT_NEW: [
                "reports",
                "/studio/community/reports",
                "A new discussion report arrived.",
              ],
              CAMPAIGN_FAILURE: [
                "newsletterCampaigns",
                "/studio/newsletter/campaigns/" + target,
                "A newsletter delivery needs attention.",
              ],
            } as const;
            const [collection, route, message] = destinations[row.type];
            const available =
              owner &&
              (await db
                .collection(collection)
                .findOne({ _id: targetId }, { projection: { _id: 1 } }));
            const detail =
              row.type === "FEEDBACK_NEW" ||
              row.type === "CONTACT_NEW" ||
              row.type === "REPORT_NEW" ||
              row.type === "MODERATION_PENDING";
            return {
              ...base,
              message: available
                ? message
                : "This Studio update is unavailable.",
              href: available
                ? route +
                  (row.type === "MODERATION_PENDING" ||
                  row.type === "REPORT_NEW"
                    ? "?comment=" + target
                    : detail
                      ? "?item=" + target
                      : "")
                : undefined,
            };
          }
          return {
            id: String(row._id),
            message: !row.target
              ? "This discussion update is unavailable."
              : row.type === "APPROVAL"
                ? "Your comment was approved."
                : "Someone replied to your comment.",
            href: row.target?.article
              ? "/articles/" +
                row.target.article.slug +
                "?comment=" +
                row.target._id +
                "#discussion"
              : undefined,
            date: row.createdAt.toISOString(),
            read: !!row.readAt,
          };
        }),
      );
      return {
        items,
        unread: await notifications.countDocuments({
          ...filter,
          readAt: { $exists: false },
        }),
      };
    },
    async read(recipientId: Id, id: Id | undefined, session: Tx) {
      const filter = { recipientId, expiresAt: { $gt: new Date() } };
      if (
        id &&
        !(await notifications.findOne({ ...filter, _id: id }, { session }))
      )
        throw missing();
      await notifications.updateMany(
        { ...filter, ...(id ? { _id: id } : {}), readAt: { $exists: false } },
        { $currentDate: { readAt: true } },
        { session },
      );
    },
  };
}
