import { mongo } from "mongoose";
import { z } from "zod";
import { AccountError } from "../auth/account.ts";
import { feedbackCollections } from "../communication/feedback.ts";
import { editorial } from "./service.ts";
import { draftVersion } from "./schema.ts";

type Id = mongo.ObjectId;
type Session = mongo.ClientSession;
const states = ["OPEN", "PLANNED", "ARCHIVED"] as const;
export const ideaInput = z
  .object({
    title: z.string().trim().min(1).max(160),
    notes: z.string().trim().max(6000),
    status: z.enum(states),
    priority: z.enum(["LOW", "NORMAL", "HIGH"]).nullable(),
  })
  .strict();
export const ideaUpdate = ideaInput.extend({ expectedVersion: draftVersion });
export const ideaQuery = z.object({
  status: z.enum(states).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
type Idea = z.output<typeof ideaInput> & {
  _id: Id;
  ownerId: Id;
  version: number;
  updatedAt: Date;
  suggestionId?: Id;
  draftId?: Id;
};
export const ideaCollection = (db: mongo.Db) =>
  db.collection<Idea>("editorialIdeas");
const missing = () =>
  new AccountError(404, "NOT_FOUND", "The idea or suggestion is unavailable.");
const stale = () =>
  new AccountError(
    409,
    "IDEA_CONFLICT",
    "This idea changed. Reload it before saving.",
  );
const view = ({ _id, suggestionId, draftId, ...idea }: Idea) => ({
  id: String(_id),
  title: idea.title,
  notes: idea.notes,
  status: idea.status,
  priority: idea.priority,
  version: idea.version,
  updatedAt: idea.updatedAt,
  suggestionId: suggestionId && String(suggestionId),
  draftId: draftId && String(draftId),
});

export function ideas(db: mongo.Db, client: mongo.MongoClient, ownerId: Id) {
  const collection = ideaCollection(db);
  const { suggestions } = feedbackCollections(db);
  return {
    async list({ status, page }: z.output<typeof ideaQuery>) {
      const filter = { ownerId, ...(status ? { status } : {}) };
      const [rows, total] = await Promise.all([
        collection
          .find(filter)
          .sort({ updatedAt: -1, _id: -1 })
          .skip((page - 1) * 20)
          .limit(20)
          .toArray(),
        collection.countDocuments(filter),
      ]);
      return { items: rows.map(view), total, page, limit: 20 };
    },
    async create(input: z.output<typeof ideaInput>, session: Session) {
      const idea = {
        ...input,
        _id: new mongo.ObjectId(),
        ownerId,
        updatedAt: new Date(),
        version: 1,
      };
      await collection.insertOne(idea, { session });
      return view(idea);
    },
    async edit(
      id: Id,
      { expectedVersion, ...input }: z.output<typeof ideaUpdate>,
      session: Session,
    ) {
      const saved = await collection.findOneAndUpdate(
        { _id: id, ownerId, version: expectedVersion },
        { $set: { ...input, updatedAt: new Date() }, $inc: { version: 1 } },
        { session, returnDocument: "after" },
      );
      if (!saved) throw stale();
      return view(saved);
    },
    async draft(id: Id, expectedVersion: number, session: Session) {
      const idea = await collection.findOne({ _id: id, ownerId }, { session });
      if (!idea) throw missing();
      if (idea.draftId) return { draftId: String(idea.draftId) };
      if (idea.version !== expectedVersion) throw stale();
      // Reader-submitted text stays in feedback. The owner writes the resulting draft.
      const draft = await editorial(db, client, ownerId).createFromIdea(
        idea.suggestionId ? "" : idea.title,
        session,
      );
      const draftId = new mongo.ObjectId(draft.id);
      await collection.updateOne(
        { _id: id },
        { $set: { draftId, updatedAt: new Date() }, $inc: { version: 1 } },
        { session },
      );
      return { draftId: draft.id };
    },
    async fromSuggestion(id: Id, session: Session) {
      const suggestion = await suggestions.findOne({ _id: id }, { session });
      if (!suggestion) throw missing();
      if (suggestion.ideaId) return { ideaId: String(suggestion.ideaId) };
      if (
        suggestion.status !== "ACCEPTED" ||
        suggestion.type !== "ARTICLE_REQUEST"
      )
        throw new AccountError(
          409,
          "SUGGESTION_NOT_ACCEPTED",
          "Accept an article request before creating an idea.",
        );
      const ideaId = new mongo.ObjectId();
      await collection.insertOne(
        {
          _id: ideaId,
          ownerId,
          title: "Accepted reader suggestion",
          notes: "",
          priority: null,
          status: "OPEN",
          version: 1,
          suggestionId: id,
          updatedAt: new Date(),
        },
        { session },
      );
      await suggestions.updateOne(
        { _id: id },
        { $set: { ideaId, updatedAt: new Date() }, $inc: { version: 1 } },
        { session },
      );
      return { ideaId: String(ideaId) };
    },
  };
}
