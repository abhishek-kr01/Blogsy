import type { Request } from "express";
import { mongo } from "mongoose";
import { z } from "zod";
import { AccountError } from "../auth/account.ts";
import type { Current } from "../auth/service.ts";
import type { User } from "../auth/store.ts";
import { objectId } from "../editorial/schema.ts";
import { discussions } from "./discussions.ts";
import { feedback } from "../communication/feedback.ts";
import {
  library,
  preferences,
  missing as communityMissing,
} from "./library.ts";

type Gate = "reader" | "member" | "owner";
export type Routes = {
  get: (
    path: string,
    gate: Gate | "public",
    handle: (
      db: mongo.Db,
      request: Request,
      actor: Current | null,
    ) => Promise<unknown>,
  ) => void;
  write: <T extends z.ZodType>(
    method: "put" | "post" | "delete" | "patch",
    path: string,
    schema: T,
    gate: Gate,
    run: (
      db: mongo.Db,
      input: z.output<T>,
      request: Request,
      user: User,
      session: mongo.ClientSession,
    ) => Promise<unknown>,
    status?: number,
    abuse?: { action: string; limit: number },
  ) => void;
  id: (request: Request) => mongo.ObjectId;
  query: <T extends z.ZodType>(schema: T, request: Request) => z.output<T>;
};

export function registerCommunity({ get, write, id: readId, query }: Routes) {
  const empty = z.object({}).strict();
  const communityPage = z
    .object({
      page: z.coerce.number().int().min(1).max(250).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    })
    .strict();
  const communitySection = z.enum([
    "saved",
    "liked",
    "history",
    "discussions",
    "suggestions",
  ]);
  const communityReason = z.string().trim().min(1).max(300);
  const commentText = z.string().trim().min(1).max(3000);
  const commentVersion = z
    .number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER);
  get("/me/library/:section", "reader", async (db, request, actor) => {
    const section = communitySection.safeParse(request.params.section);
    if (!section.success) throw communityMissing();
    const page = query(communityPage, request);
    if (section.data === "suggestions")
      return {
        ...(await feedback(db).list(page, { userId: actor!.user._id })),
        available: true,
      };
    return {
      items: await library(db).list(actor!.user._id, section.data, page),
      available: true,
    };
  });
  get("/me/article-state/:id", "member", (db, request, actor) =>
    library(db).state(actor!.user, readId(request)),
  );
  get("/me/comment-state/:id", "member", (db, request, actor) =>
    library(db).commentState(actor!.user._id, readId(request)),
  );
  get("/me/preferences", "member", async (_db, _request, actor) =>
    preferences(actor!.user),
  );
  for (const method of ["put", "delete"] as const) {
    for (const [path, kind] of [
      ["/me/bookmarks/:id", "bookmarks"],
      ["/articles/:id/like", "ARTICLE"],
      ["/comments/:id/like", "COMMENT"],
    ] as const) {
      write(
        method,
        path,
        empty,
        "member",
        async (db, _input, request, user, session) => {
          const id = readId(request);
          const lib = library(db);
          if (method === "put") {
            const row =
              kind === "COMMENT"
                ? await discussions(db).visible(id, session)
                : null;
            await lib.liveArticle(row?.articleId ?? id, session, true);
          }
          await lib.toggle(user._id, id, kind, method === "put", session);
          return { active: method === "put" };
        },
        method === "put" ? 200 : 204,
        { action: "community-reaction", limit: 120 },
      );
    }
  }
  write(
    "put",
    "/me/history/:id",
    z
      .object({
        generation: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
        progress: z.number().int().min(0).max(100).optional(),
      })
      .strict(),
    "reader",
    (db, input, request, user, session) =>
      library(db).record(
        user,
        readId(request),
        input.generation,
        input.progress,
        session,
      ),
    204,
    { action: "history-write", limit: 120 },
  );
  for (const path of ["/me/history/:id", "/me/history"])
    write(
      "delete",
      path,
      empty,
      "reader",
      (db, _input, request, user, session) =>
        library(db).removeHistory(
          user._id,
          request.params.id ? readId(request) : undefined,
          session,
        ),
      204,
    );
  write(
    "patch",
    "/me/preferences",
    z
      .object({
        historyEnabled: z.boolean().optional(),
        replies: z.boolean().optional(),
        publication: z.boolean().optional(),
        replyEmail: z.boolean().optional(),
        feedbackEmail: z.boolean().optional(),
      })
      .strict()
      .refine((value) => Object.keys(value).length > 0),
    "member",
    (db, input, _request, user, session) => {
      if (input.historyEnabled !== undefined && user.role !== "READER")
        throw new AccountError(
          403,
          "FORBIDDEN",
          "Reading history is for reader accounts.",
        );
      return library(db).setPreferences(user, input, session);
    },
  );
  get("/articles/:id/comments", "public", (db, request) => {
    const q = query(
      communityPage.extend({
        sort: z.enum(["newest", "oldest"]).default("newest"),
        focus: objectId.optional(),
      }),
      request,
    );
    return discussions(db).roots(
      readId(request),
      q,
      q.sort,
      q.focus ? new mongo.ObjectId(q.focus) : undefined,
    );
  });
  get("/comments/:id/replies", "public", (db, request) =>
    discussions(db).replies(readId(request), query(communityPage, request)),
  );
  write(
    "post",
    "/articles/:id/comments",
    z.object({ text: commentText, replyToId: objectId.optional() }).strict(),
    "member",
    (db, input, request, user, session) =>
      discussions(db).create(
        user,
        readId(request),
        input.text,
        input.replyToId ? new mongo.ObjectId(input.replyToId) : undefined,
        session,
      ),
    201,
    { action: "community-post", limit: 12 },
  );
  write(
    "patch",
    "/comments/:id",
    z.object({ text: commentText, expectedVersion: commentVersion }).strict(),
    "member",
    (db, input, request, user, session) =>
      discussions(db).edit(
        user,
        readId(request),
        input.text,
        input.expectedVersion,
        session,
      ),
    200,
    { action: "community-post", limit: 12 },
  );
  write(
    "delete",
    "/comments/:id",
    empty,
    "member",
    (db, _input, request, user, session) =>
      discussions(db).removeOwn(user, readId(request), session),
    204,
  );
  write(
    "post",
    "/comments/:id/reports",
    z
      .object({
        reasonCode: z.enum(["SPAM", "ABUSE", "OFF_TOPIC", "OTHER"]),
        detail: communityReason.optional(),
      })
      .strict(),
    "member",
    async (db, input, request, user, session) =>
      (await discussions(db).report(user, readId(request), input, session))
        ? { status: "received" }
        : false,
    201,
    { action: "community-report", limit: 10 },
  );
  get("/me/notifications", "member", (db, request, actor) => {
    const q = query(
      communityPage.extend({
        unread: z.enum(["true", "false"]).default("false"),
      }),
      request,
    );
    return discussions(db).inbox(
      actor!.user._id,
      q,
      q.unread === "true",
      actor!.user.role === "ADMIN",
    );
  });
  write(
    "patch",
    "/me/notifications/:id",
    z.object({ read: z.literal(true) }).strict(),
    "member",
    async (db, _input, request, user, session) => {
      await discussions(db).read(user._id, readId(request), session);
      return { read: true };
    },
  );
  write(
    "post",
    "/me/notifications/read-all",
    empty,
    "member",
    (db, _input, _request, user, session) =>
      discussions(db).read(user._id, undefined, session),
    204,
  );
  get("/admin/comments", "owner", (db, request) => {
    const q = query(
      communityPage.extend({
        status: z
          .enum(["PENDING", "APPROVED", "REJECTED", "REMOVED", "DELETED"])
          .optional(),
        id: objectId.optional(),
      }),
      request,
    );
    return discussions(db).queue(
      q,
      q.status,
      q.id ? new mongo.ObjectId(q.id) : undefined,
    );
  });
  for (const action of ["approve", "reject", "remove", "pin", "unpin"] as const)
    write(
      "post",
      "/admin/comments/:id/" + action,
      z
        .object({ expectedVersion: commentVersion, reason: communityReason })
        .strict(),
      "owner",
      (db, input, request, user, session) =>
        discussions(db).moderate(
          user,
          readId(request),
          action,
          input.expectedVersion,
          input.reason,
          session,
        ),
      204,
    );
  for (const action of [
    "restrict-comments",
    "allow-comments",
    "revoke-trust",
  ] as const)
    write(
      "post",
      "/admin/readers/:id/" + action,
      z.object({ reason: communityReason }).strict(),
      "owner",
      (db, input, request, user, session) =>
        discussions(db).restrict(
          user,
          readId(request),
          action,
          input.reason,
          session,
        ),
      204,
    );
  get("/admin/readers", "owner", (db, request) => {
    const q = query(
      communityPage.extend({
        filter: z.enum(["active", "restricted", "trusted"]).default("active"),
      }),
      request,
    );
    return discussions(db).readers(q, q.filter);
  });
  get("/admin/reports", "owner", (db, request) => {
    const q = query(
      communityPage.extend({
        status: z.enum(["OPEN", "RESOLVED", "DISMISSED"]).default("OPEN"),
        id: objectId.optional(),
      }),
      request,
    );
    return discussions(db).reportQueue(
      q,
      q.status,
      q.id ? new mongo.ObjectId(q.id) : undefined,
    );
  });
  write(
    "patch",
    "/admin/reports/:id",
    z
      .object({
        status: z.enum(["RESOLVED", "DISMISSED"]),
        resolution: communityReason,
      })
      .strict(),
    "owner",
    (db, input, request, user, session) =>
      discussions(db).resolveReport(
        user,
        readId(request),
        input.status,
        input.resolution,
        session,
      ),
    204,
  );
}
