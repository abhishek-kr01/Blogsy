import type {
  ArticleActivity,
  CommunityPreferences,
  LibraryEntry,
} from "@blogsy/shared";
import type { mongo } from "mongoose";
import { AccountError } from "../auth/account.ts";
import type { User } from "../auth/store.ts";
import { editorialCollections } from "../editorial/store.ts";
import { publicEditorial } from "../editorial/public.ts";
import { communityCollections } from "./store.ts";

export type Id = mongo.ObjectId;
export type Tx = mongo.ClientSession;
export type Page = { page: number; limit: number };
export const missing = () =>
  new AccountError(404, "NOT_FOUND", "This item is unavailable.");
export const conflict = () =>
  new AccountError(
    409,
    "COMMUNITY_CONFLICT",
    "This item changed. Refresh and try again.",
  );
export const windowed = ({ page, limit }: Page) => [
  { $skip: (page - 1) * limit },
  { $limit: limit },
];
export const preferences = (user: User): CommunityPreferences => ({
  historyEnabled: user.historyEnabled,
  historyGeneration: user.historyGeneration,
  replies: user.notificationPreferences.replies,
  publication: !!user.notificationPreferences.publication,
  replyEmail: !!user.notificationPreferences.replyEmail,
  feedbackEmail: !!user.notificationPreferences.feedbackEmail,
});
export const articleLookup = (
  db: mongo.Db,
  field: string,
  preserve = false,
) => [
  {
    $lookup: {
      from: "articles",
      localField: field,
      foreignField: "_id",
      pipeline: [
        ...publicEditorial(db).livePipeline(),
        {
          $project: {
            _id: 0,
            title: "$liveSummary.title",
            slug: "$liveSummary.slug",
            commentsEnabled: "$liveSummary.commentsEnabled",
          },
        },
      ],
      as: "article",
    },
  },
  { $unwind: { path: "$article", preserveNullAndEmptyArrays: preserve } },
];

export function library(db: mongo.Db) {
  const { bookmarks, reactions, history, comments } = communityCollections(db);
  const { articles } = editorialCollections(db);
  const users = db.collection<User>("users");
  async function liveArticle(id: Id, session?: Tx, write = false) {
    const [row] = await articles
      .aggregate<{
        liveRevisionId: Id;
        liveSummary: {
          commentsEnabled: boolean;
          slug: string;
          title: string;
          excerpt?: string;
        };
      }>(publicEditorial(db).livePipeline({ _id: id }), {
        session,
        maxTimeMS: 4000,
      })
      .toArray();
    if (!row) throw missing();
    if (write) {
      const locked = await db
        .collection("articles")
        .updateOne(
          { _id: id, liveRevisionId: row.liveRevisionId },
          { $inc: { communityVersion: 1 } },
          { session },
        );
      if (!locked.matchedCount) throw conflict();
    }
    return row.liveSummary;
  }
  const reaction = (
    userId: Id,
    targetType: "ARTICLE" | "COMMENT",
    targetId: Id,
  ) => ({ userId, targetType, targetId, kind: "LIKE" as const });

  return {
    liveArticle,
    async likes(targetType: "ARTICLE" | "COMMENT", targetId: Id) {
      return reactions.countDocuments({ targetType, targetId, kind: "LIKE" });
    },
    async commentState(userId: Id, id: Id) {
      const [like, own] = await Promise.all([
        reactions.findOne(reaction(userId, "COMMENT", id)),
        comments.findOne({ _id: id, authorId: userId, status: "APPROVED" }),
      ]);
      return {
        liked: !!like,
        owned: !!own,
        pendingText: own?.pendingText,
        version: own?.version,
      };
    },
    async state(user: User, id: Id): Promise<ArticleActivity> {
      await liveArticle(id);
      const [saved, liked, likes] = await Promise.all([
        bookmarks.findOne({ userId: user._id, articleId: id }),
        reactions.findOne(reaction(user._id, "ARTICLE", id)),
        reactions.countDocuments({
          targetType: "ARTICLE",
          targetId: id,
          kind: "LIKE",
        }),
      ]);
      return {
        saved: !!saved,
        liked: !!liked,
        likes,
        historyEnabled: user.historyEnabled,
        historyGeneration: user.historyGeneration,
      };
    },
    async toggle(
      userId: Id,
      id: Id,
      kind: "bookmarks" | "ARTICLE" | "COMMENT",
      enabled: boolean,
      session: Tx,
    ) {
      if (kind === "bookmarks") {
        const filter = { userId, articleId: id };
        if (enabled)
          await bookmarks.updateOne(
            filter,
            { $setOnInsert: { createdAt: new Date() } },
            { session, upsert: true },
          );
        else await bookmarks.deleteOne(filter, { session });
      } else {
        const filter = reaction(userId, kind, id);
        if (enabled)
          await reactions.updateOne(
            filter,
            { $setOnInsert: { createdAt: new Date() } },
            { session, upsert: true },
          );
        else await reactions.deleteOne(filter, { session });
      }
    },
    async list(
      userId: Id,
      section: "saved" | "liked" | "history" | "discussions",
      page: Page,
    ) {
      const source =
        section === "saved"
          ? bookmarks
          : section === "liked"
            ? reactions
            : section === "history"
              ? history
              : comments;
      const match =
        section === "liked"
          ? { userId, targetType: "ARTICLE" }
          : section === "history"
            ? { userId, expiresAt: { $gt: new Date() } }
            : section === "discussions"
              ? { authorId: userId, status: { $ne: "DELETED" } }
              : { userId };
      const date = section === "history" ? "lastReadAt" : "createdAt";
      const discussion = section === "discussions";
      const result = await source
        .aggregate<
          mongo.WithId<{
            article?: LibraryEntry["article"];
            date: Date;
            progress?: number;
            visibleText?: string;
            pendingText?: string;
            status?: NonNullable<LibraryEntry["comment"]>["status"];
            version?: number;
          }>
        >(
          [
            { $match: match },
            { $sort: { [date]: -1, _id: -1 } },
            ...articleLookup(
              db,
              section === "liked" ? "targetId" : "articleId",
              discussion,
            ),
            ...windowed(page),
            {
              $project: {
                _id: discussion
                  ? "$_id"
                  : section === "liked"
                    ? "$targetId"
                    : "$articleId",
                article: 1,
                date: "$" + date,
                progress: 1,
                visibleText: 1,
                pendingText: 1,
                status: 1,
                version: 1,
              },
            },
          ],
          { maxTimeMS: 4000 },
        )
        .toArray();
      return result.map((row): LibraryEntry => ({
        id: row._id.toHexString(),
        article: row.article && {
          title: row.article.title,
          slug: row.article.slug,
        },
        date: row.date.toISOString(),
        progress: row.progress,
        ...(discussion
          ? {
              comment: {
                id: row._id.toHexString(),
                name: "You",
                author: false,
                status: row.status!,
                version: row.version!,
                text: row.visibleText ?? row.pendingText ?? "",
                pendingText: row.pendingText,
                date: row.date.toISOString(),
                pinned: false,
                likes: 0,
              },
            }
          : {}),
      }));
    },
    async record(
      user: User,
      id: Id,
      generation: number,
      progress: number | undefined,
      session: Tx,
    ) {
      if (!user.historyEnabled || generation !== user.historyGeneration) return;
      await liveArticle(id, session, true);
      const now = new Date();
      await history.updateOne(
        { userId: user._id, articleId: id },
        {
          $set: {
            generation,
            lastReadAt: now,
            expiresAt: new Date(now.getTime() + 180 * 86_400_000),
            ...(progress === undefined ? {} : { progress }),
          },
        },
        { session, upsert: true },
      );
    },
    async removeHistory(userId: Id, id: Id | undefined, session: Tx) {
      await users.updateOne(
        { _id: userId },
        { $inc: { historyGeneration: 1 } },
        { session },
      );
      await history.deleteMany(
        { userId, ...(id ? { articleId: id } : {}) },
        { session },
      );
    },
    async setPreferences(
      user: User,
      input: {
        historyEnabled?: boolean;
        replies?: boolean;
        publication?: boolean;
        replyEmail?: boolean;
        feedbackEmail?: boolean;
      },
      session: Tx,
    ) {
      const updated = await users.findOneAndUpdate(
        { _id: user._id },
        {
          $set: {
            ...(input.historyEnabled === undefined
              ? {}
              : { historyEnabled: input.historyEnabled }),
            ...Object.fromEntries(
              (
                [
                  "replies",
                  "publication",
                  "replyEmail",
                  "feedbackEmail",
                ] as const
              )
                .filter((key) => input[key] !== undefined)
                .map((key) => ["notificationPreferences." + key, input[key]]),
            ),
          },
          ...(input.historyEnabled !== undefined &&
          input.historyEnabled !== user.historyEnabled
            ? { $inc: { historyGeneration: 1 } }
            : {}),
        },
        { session, returnDocument: "after" },
      );
      return preferences(updated!);
    },
  };
}
