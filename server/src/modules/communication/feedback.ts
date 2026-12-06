import type { mongo } from "mongoose";
import { AccountError } from "../auth/account.ts";
import { ownerAudit } from "../auth/owner.ts";
import { authCollections } from "../auth/store.ts";
import { library } from "../community/library.ts";
import { notify, notifyOwner } from "./notifications.ts";

type Id = mongo.ObjectId;
export const feedbackKinds = [
  "ARTICLE_REQUEST",
  "CORRECTION",
  "CONTENT_IMPROVEMENT",
  "FEATURE_REQUEST",
  "BUG",
  "GENERAL",
] as const;
export const feedbackStates = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "ACCEPTED",
  "IN_PROGRESS",
  "RESOLVED",
  "DECLINED",
] as const;
export const contactStates = ["NEW", "READ", "RESOLVED"] as const;
type Suggestion = {
  userId: Id;
  type: (typeof feedbackKinds)[number];
  title: string;
  message: string;
  articleId?: Id;
  status: (typeof feedbackStates)[number];
  version: number;
  responses: { message: string; date: Date }[];
  createdAt: Date;
  updatedAt: Date;
  ideaId?: Id;
  reopenReason?: string;
};
type Contact = {
  userId?: Id;
  email: string;
  name?: string;
  subject: string;
  message: string;
  kind: "GENERAL" | "BUG" | "SUPPORT";
  status: (typeof contactStates)[number];
  createdAt: Date;
  handledAt?: Date;
};
export const feedbackCollections = (db: mongo.Db) => ({
  suggestions: db.collection<Suggestion>("suggestions"),
  contacts: db.collection<Contact>("contactMessages"),
});
const missing = () =>
  new AccountError(404, "NOT_FOUND", "This item is unavailable.");
const stale = () =>
  new AccountError(
    409,
    "VERSION_CONFLICT",
    "This item changed. Reload it before submitting.",
  );
type Page = { page: number; limit: number };
function suggestionView({
  _id,
  type,
  title,
  message,
  version,
  status,
  createdAt,
  updatedAt,
  responses,
  articleId,
}: mongo.WithId<Suggestion>) {
  return {
    type,
    title,
    message,
    version,
    status,
    createdAt,
    updatedAt,
    responses,
    id: String(_id),
    articleId: articleId?.toHexString(),
  };
}
function contactView({
  _id,
  email,
  name,
  subject,
  message,
  kind,
  status,
  createdAt,
  handledAt,
}: mongo.WithId<Contact>) {
  return {
    id: String(_id),
    email,
    name,
    subject,
    message,
    kind,
    status,
    createdAt,
    handledAt,
  };
}

export function feedback(db: mongo.Db) {
  const { suggestions, contacts } = feedbackCollections(db);
  return {
    async submit(
      userId: Id,
      input: Pick<Suggestion, "type" | "title" | "message" | "articleId">,
      session: mongo.ClientSession,
    ) {
      if (input.articleId)
        await library(db).liveArticle(input.articleId, session, true);
      const now = new Date();
      const row: Suggestion = {
        ...input,
        userId,
        status: "SUBMITTED",
        version: 1,
        responses: [],
        createdAt: now,
        updatedAt: now,
      };
      const result = await suggestions.insertOne(row, { session });
      await notifyOwner(db, "FEEDBACK_NEW", result.insertedId, session);
      return suggestionView({ ...row, _id: result.insertedId });
    },
    async list(page: Page, filter: mongo.Filter<Suggestion>) {
      const items = await suggestions
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page.page - 1) * page.limit)
        .limit(page.limit)
        .toArray();
      return {
        items: items.map(suggestionView),
        total: await suggestions.countDocuments(filter),
        ...page,
      };
    },
    async detail(id: Id, userId?: Id) {
      const row = await suggestions.findOne({
        _id: id,
        ...(userId ? { userId } : {}),
      });
      if (!row) throw missing();
      let articleUnavailable = false;
      if (row.articleId) {
        try {
          await library(db).liveArticle(row.articleId);
        } catch (error) {
          if (!(error instanceof AccountError) || error.status !== 404)
            throw error;
          articleUnavailable = true;
        }
      }
      return {
        ...suggestionView(row),
        ...(articleUnavailable ? { articleUnavailable: true } : {}),
        ...(!userId && row.ideaId ? { ideaId: String(row.ideaId) } : {}),
      };
    },
    async update(
      actor: Id,
      id: Id,
      input: {
        expectedVersion: number;
        status?: Suggestion["status"];
        authorResponse?: string;
        reason?: string;
      },
      session: mongo.ClientSession,
    ) {
      const row = await suggestions.findOne(
        { _id: id, version: input.expectedVersion },
        { session },
      );
      if (!row) throw stale();
      const next = input.status ?? row.status;
      const transitions: Record<Suggestion["status"], Suggestion["status"][]> =
        {
          SUBMITTED: ["UNDER_REVIEW"],
          UNDER_REVIEW: ["ACCEPTED", "DECLINED"],
          ACCEPTED: ["IN_PROGRESS"],
          IN_PROGRESS: ["RESOLVED"],
          RESOLVED: [],
          DECLINED: [],
        };
      const reopening =
        (row.status === "RESOLVED" || row.status === "DECLINED") &&
        next === "UNDER_REVIEW" &&
        input.reason;
      const correction =
        row.type === "CORRECTION" &&
        ["SUBMITTED", "UNDER_REVIEW"].includes(row.status) &&
        next === "RESOLVED" &&
        input.authorResponse;
      if (
        next !== row.status &&
        !transitions[row.status].includes(next) &&
        !reopening &&
        !correction
      )
        throw new AccountError(
          422,
          "INVALID_TRANSITION",
          "Choose an allowed status transition.",
        );
      if (!input.authorResponse && next === row.status)
        throw new AccountError(
          422,
          "VALIDATION_ERROR",
          "Choose a new status or write a response.",
        );
      if (input.authorResponse && row.responses.length >= 50)
        throw new AccountError(
          422,
          "RESPONSE_LIMIT",
          "This suggestion has reached the response limit.",
        );
      const now = new Date();
      const updated = await suggestions.findOneAndUpdate(
        { _id: id, version: row.version },
        {
          $set: {
            status: next,
            updatedAt: now,
            ...(reopening ? { reopenReason: input.reason } : {}),
          },
          $inc: { version: 1 },
          ...(input.authorResponse
            ? {
                $push: {
                  responses: { message: input.authorResponse, date: now },
                },
              }
            : {}),
        },
        { session, returnDocument: "after" },
      );
      if (!updated) throw stale();
      const eligible = await authCollections(db).users.updateOne(
        { _id: row.userId, status: "ACTIVE" },
        { $inc: { communityVersion: 1 } },
        { session },
      );
      if (eligible.matchedCount)
        await notify(
          db,
          row.userId,
          input.authorResponse ? "FEEDBACK_RESPONSE" : "FEEDBACK_STATUS",
          id,
          session,
          String(updated.version),
        );
      await ownerAudit(
        db,
        actor,
        reopening ? "FEEDBACK_REOPENED" : "FEEDBACK_UPDATED",
        session,
        { targetId: String(id), status: next },
      );
      return suggestionView(updated);
    },
    async contact(
      input: Pick<
        Contact,
        "email" | "name" | "subject" | "message" | "kind"
      > & { userId?: Id },
      session: mongo.ClientSession,
    ) {
      const row = await contacts.insertOne(
        { ...input, status: "NEW", createdAt: new Date() },
        { session },
      );
      await notifyOwner(db, "CONTACT_NEW", row.insertedId, session);
      return { status: "received" };
    },
    async inbox(page: Page, status?: Contact["status"], item?: Id) {
      const filter = {
        ...(status ? { status } : {}),
        ...(item ? { _id: item } : {}),
      };
      const items = await contacts
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page.page - 1) * page.limit)
        .limit(page.limit)
        .toArray();
      return {
        items: items.map(contactView),
        total: await contacts.countDocuments(filter),
        ...page,
      };
    },
    async handle(
      actor: Id,
      id: Id,
      status: "READ" | "RESOLVED",
      session: mongo.ClientSession,
    ) {
      const row = await contacts.findOne({ _id: id }, { session });
      if (!row) throw missing();
      if (row.status === "RESOLVED" || row.status === status)
        return contactView(row);
      const updated = await contacts.findOneAndUpdate(
        { _id: id, status: row.status },
        { $set: { status, handledAt: new Date() } },
        { session, returnDocument: "after" },
      );
      if (!updated) throw stale();
      await ownerAudit(db, actor, "CONTACT_UPDATED", session, {
        targetId: String(id),
        status,
      });
      return contactView(updated);
    },
  };
}
