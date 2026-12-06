import { emailAddress, verificationToken } from "@blogsy/shared";
import { mongo } from "mongoose";
import { z } from "zod";
import type { AuthSettings } from "../auth/settings.ts";
import { AccountError } from "../auth/account.ts";
import type { User } from "../auth/store.ts";
import type { Routes } from "../community/http.ts";
import { objectId } from "../editorial/schema.ts";
import {
  feedback,
  contactStates,
  feedbackKinds,
  feedbackStates,
} from "./feedback.ts";
import { newsletter } from "./newsletter.ts";
import { campaignStates, deliveryStates, subscriberStates } from "./store.ts";
import { subscriptions } from "./subscriptions.ts";

const text = (max: number) => z.string().trim().min(1).max(max);
const version = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const requestKey = z.uuid();
const page = z
  .object({
    page: z.coerce.number().int().min(1).max(250).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
const withArticle = <T extends { articleId?: string }>(input: T) => ({
  ...input,
  articleId: input.articleId ? new mongo.ObjectId(input.articleId) : undefined,
});
const verified = (user: User) => {
  if (!user.emailVerifiedAt)
    throw new AccountError(
      403,
      "VERIFICATION_REQUIRED",
      "Verify your email first.",
    );
};
export const unsubscribeInput = z
  .string()
  .max(100)
  .regex(/^[a-f\d]{24}\.\d{1,15}\.[\w-]{43}$/);
type Anonymous = <T extends z.ZodType>(
  path: string,
  schema: T,
  status: number,
  run: (
    db: mongo.Db,
    input: z.output<T>,
    user: User | undefined,
    session: mongo.ClientSession,
  ) => Promise<unknown>,
  body?: "text",
) => void;

export function registerCommunication(
  { get, write, id, query }: Routes,
  anonymous: Anonymous,
  settings: AuthSettings,
  origin: string,
) {
  const subscription = (db: mongo.Db) => subscriptions(db, settings);
  const campaign = (db: mongo.Db) => newsletter(db, settings, origin);
  write(
    "post",
    "/feedback",
    z
      .object({
        type: z.enum(feedbackKinds),
        title: text(160),
        message: text(4000),
        articleId: objectId.optional(),
      })
      .strict(),
    "reader",
    (db, input, _req, user, session) => {
      verified(user);
      return feedback(db).submit(user._id, withArticle(input), session);
    },
    201,
    { action: "feedback-submit", limit: 8 },
    "text",
  );
  get("/me/suggestions/:id", "reader", (db, req, actor) =>
    feedback(db).detail(id(req), actor!.user._id),
  );
  get("/admin/feedback", "owner", (db, req) => {
    const { status, type, ...pagination } = query(
      page.extend({
        status: z.enum(feedbackStates).optional(),
        type: z.enum(feedbackKinds).optional(),
      }),
      req,
    );
    return feedback(db).list(pagination, {
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
    });
  });
  get("/admin/feedback/:id", "owner", (db, req) =>
    feedback(db).detail(id(req)),
  );
  write(
    "patch",
    "/admin/feedback/:id",
    z
      .object({
        expectedVersion: version,
        status: z.enum(feedbackStates).optional(),
        authorResponse: text(3000).optional(),
        reason: text(300).optional(),
      })
      .strict(),
    "owner",
    (db, input, req, actor, session) =>
      feedback(db).update(actor._id, id(req), input, session),
    200,
    undefined,
    "text",
  );

  anonymous(
    "/contact",
    z
      .object({
        name: text(100).optional(),
        email: emailAddress,
        subject: text(160),
        message: text(4000),
        kind: z.enum(["GENERAL", "BUG", "SUPPORT"]),
      })
      .strict(),
    202,
    (db, input, user, session) =>
      feedback(db).contact(
        {
          ...input,
          ...(user?.emailVerifiedAt && user.emailNormalized === input.email
            ? { userId: user._id }
            : {}),
        },
        session,
      ),
    "text",
  );
  get("/admin/contact", "owner", (db, req) => {
    const { status, item, ...pagination } = query(
      page.extend({
        status: z.enum(contactStates).optional(),
        item: objectId.optional(),
      }),
      req,
    );
    return feedback(db).inbox(
      pagination,
      status,
      item ? new mongo.ObjectId(item) : undefined,
    );
  });
  write(
    "patch",
    "/admin/contact/:id",
    z.object({ status: z.enum(["READ", "RESOLVED"]) }).strict(),
    "owner",
    (db, input, req, actor, session) =>
      feedback(db).handle(actor._id, id(req), input.status, session),
  );

  anonymous(
    "/newsletter/subscribe",
    z.object({ email: emailAddress, consent: z.literal(true) }).strict(),
    202,
    async (db, input, _user, session) => {
      await subscription(db).subscribe(input.email, "PUBLIC", session);
      return { status: "received" };
    },
  );
  anonymous(
    "/newsletter/confirm",
    z.object({ token: verificationToken }).strict(),
    200,
    async (db, input, _user, session) => {
      await subscription(db).confirm(input.token, session);
      return { status: "confirmed" };
    },
  );
  anonymous(
    "/newsletter/unsubscribe",
    z.object({ token: unsubscribeInput }).strict(),
    200,
    async (db, input, _user, session) => {
      await subscription(db).unsubscribe(input.token, session);
      return { status: "unsubscribed" };
    },
  );
  get("/me/newsletter", "reader", (db, _req, actor) =>
    subscription(db).mine(actor!.user),
  );
  write(
    "patch",
    "/me/newsletter",
    z.discriminatedUnion("action", [
      z
        .object({ action: z.literal("subscribe"), consent: z.literal(true) })
        .strict(),
      z.object({ action: z.literal("unsubscribe") }).strict(),
    ]),
    "reader",
    async (db, input, _req, user, session) => {
      verified(user);
      if (input.action === "subscribe")
        await subscription(db).subscribe(
          user.emailNormalized,
          "ACCOUNT",
          session,
        );
      else await subscription(db).stopAddress(user.emailNormalized, session);
      return { status: "received" };
    },
    200,
    { action: "account-newsletter", limit: 5 },
  );
  get("/admin/subscribers", "owner", (db, req) => {
    const { status, search, ...pagination } = query(
      page.extend({
        status: z.enum(subscriberStates).optional(),
        search: emailAddress.optional(),
      }),
      req,
    );
    return subscription(db).list(pagination, status, search);
  });
  const draft = z
    .object({
      subject: z
        .string()
        .trim()
        .max(160)
        .refine((value) => !/[\r\n]/.test(value)),
      message: z.string().trim().max(12_000),
      articleId: objectId.optional(),
    })
    .strict();
  const base = "/admin/newsletter/campaigns";
  get(base, "owner", (db, req) => {
    const { status, ...pagination } = query(
      page.extend({ status: z.enum(campaignStates).optional() }),
      req,
    );
    return campaign(db).list(pagination, status);
  });
  get(base + "/:id", "owner", (db, req) => campaign(db).detail(id(req)));
  write(
    "post",
    base,
    draft,
    "owner",
    (db, input, _req, actor, session) =>
      campaign(db).create(actor._id, withArticle(input), session),
    201,
    undefined,
    "text",
  );
  write(
    "patch",
    base + "/:id",
    draft.extend({ expectedVersion: version }),
    "owner",
    (db, { expectedVersion, ...input }, req, _actor, session) =>
      campaign(db).edit(id(req), withArticle(input), expectedVersion, session),
    200,
    undefined,
    "text",
  );
  write(
    "post",
    base + "/:id/test",
    z
      .object({ expectedVersion: version, recipient: emailAddress, requestKey })
      .strict(),
    "owner",
    (db, input, req, _actor, session) =>
      campaign(db).test(
        id(req),
        input.expectedVersion,
        input.recipient,
        input.requestKey,
        session,
      ),
    202,
    { action: "newsletter-test", limit: 6 },
  );
  write(
    "post",
    base + "/:id/dispatch",
    z
      .object({
        expectedVersion: version,
        confirm: z.literal(true),
        requestKey,
      })
      .strict(),
    "owner",
    (db, input, req, actor, session) =>
      campaign(db).dispatch(
        actor._id,
        id(req),
        input.expectedVersion,
        input.requestKey,
        session,
      ),
    202,
  );
  write(
    "post",
    base + "/:id/cancel",
    z.object({ confirm: z.literal(true) }).strict(),
    "owner",
    (db, _input, req, actor, session) =>
      campaign(db).cancel(actor._id, id(req), session),
  );
  get(base + "/:id/deliveries", "owner", (db, req) => {
    const { status, ...pagination } = query(
      page.extend({ status: z.enum(deliveryStates).optional() }),
      req,
    );
    return campaign(db).results(id(req), pagination, status);
  });
}
