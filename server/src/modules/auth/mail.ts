import {
  failScheduledPublication,
  publishScheduled,
} from "../editorial/scheduling.ts";
import { purgeTrashedArticle } from "../editorial/lifecycle.ts";
import { render } from "@react-email/render";
import { createElement as h } from "react";
import type { Logger } from "pino";
import type { mongo } from "mongoose";
import { day, decryptToken, opaqueToken } from "./crypto.ts";
import type { AuthSettings } from "./settings.ts";
import { authCollections } from "./store.ts";
import { createAuthService } from "./service.ts";
import type { MailJob } from "./store.ts";
import { cleanupMedia } from "../media/jobs.ts";
import { detachReaderMedia } from "../media/store.ts";
import { detachCommunity } from "../community/store.ts";
import type { MediaRuntime } from "../media/service.ts";
import { processCommunication } from "../communication/jobs.ts";
import { detachCommunication } from "../communication/subscriptions.ts";

type Message = {
  to: string;
  subject: string;
  html: string;
  text: string;
  key: string;
  headers?: Record<string, string>;
  tags?: { name: string; value: string }[];
};
export type MailOutcome =
  | { state: "SUCCEEDED"; providerId?: string }
  | {
      state: "RETRY" | "DEAD" | "NEEDS_REVIEW";
      lastError: string;
      retryAfter?: number;
    };
export type MailTransport = (message: Message) => Promise<MailOutcome>;
const lease = 60_000;
const sendTimeout = 5_000;

export function createMailTransport(
  settings: AuthSettings,
  production: boolean,
): MailTransport {
  return async (message) => {
    if (settings.transport === "sink") return { state: "SUCCEEDED" };
    if (
      settings.transport === "resend" &&
      !production &&
      !settings.allowlist.includes(message.to.toLowerCase())
    ) {
      return { state: "DEAD", lastError: "RECIPIENT_NOT_ALLOWLISTED" };
    }

    const local = settings.transport === "local";
    const from = settings.from ?? "blogsy@example.test";
    try {
      const result = await fetch(
        local
          ? "http://127.0.0.1:8025/api/v1/send"
          : "https://api.resend.com/emails",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(sendTimeout),
          headers: {
            "Content-Type": "application/json",
            ...(local
              ? {}
              : {
                  Authorization: "Bearer " + settings.resendKey,
                  "Idempotency-Key": message.key,
                }),
          },
          body: JSON.stringify(
            local
              ? {
                  From: { Email: from },
                  To: [{ Email: message.to }],
                  Subject: message.subject,
                  HTML: message.html,
                  Text: message.text,
                }
              : {
                  from,
                  to: [message.to],
                  subject: message.subject,
                  html: message.html,
                  text: message.text,
                  headers: message.headers,
                  tags: message.tags,
                },
          ),
        },
      );
      if (result.ok) {
        if (local) {
          await result.body?.cancel();
          return { state: "SUCCEEDED" };
        }
        const payload: unknown = await result.json();
        const candidate =
          payload && typeof payload === "object" && "id" in payload
            ? payload.id
            : undefined;
        const providerId =
          typeof candidate === "string" && /^[\w-]{1,100}$/.test(candidate)
            ? candidate
            : undefined;
        return providerId
          ? { state: "SUCCEEDED", providerId }
          : { state: "NEEDS_REVIEW", lastError: "PROVIDER_UNCERTAIN" };
      }
      await result.body?.cancel();
      if (result.status === 429)
        return {
          state: "RETRY",
          lastError: "PROVIDER_THROTTLED",
          retryAfter: Math.min(
            86_400,
            Math.max(0, Number(result.headers.get("Retry-After")) || 0),
          ),
        };
      if (
        result.status >= 500 ||
        result.status === 409 ||
        result.status === 408
      )
        return { state: "NEEDS_REVIEW", lastError: "PROVIDER_UNCERTAIN" };
      return { state: "DEAD", lastError: "PROVIDER_REJECTED" };
    } catch {
      return { state: "NEEDS_REVIEW", lastError: "PROVIDER_UNCERTAIN" };
    }
  };
}

async function messageFor(
  kind: NonNullable<MailJob["payload"]>["kind"],
  origin: string,
  token?: string,
) {
  const verify = kind === "VERIFY_EMAIL";
  const change = kind === "CHANGE_EMAIL";
  const subject = verify
    ? "Verify your Blogsy email"
    : kind === "RESET_PASSWORD"
      ? "Reset your Blogsy password"
      : change
        ? "Confirm your new Blogsy email"
        : kind === "EMAIL_CHANGED"
          ? "Your Blogsy email changed"
          : "Your Blogsy password changed";
  const copy = verify
    ? "Open the verification page and enter the password you chose at registration on Blogsy. The link expires in 24 hours."
    : kind === "RESET_PASSWORD"
      ? "Use the link to choose a new password. It expires in 30 minutes."
      : change
        ? "Confirm your new address within 24 hours. Until then your existing address is unchanged."
        : kind === "EMAIL_CHANGED"
          ? "Your Blogsy email address changed and existing sessions were signed out. If you did not request this change, contact Blogsy."
          : "Your password was changed and your existing sessions were signed out. If you did not make this change, request a password reset.";
  const link = token
    ? new URL(
        verify
          ? "/verify-email"
          : change
            ? "/verify-email-change"
            : "/reset-password",
        origin,
      )
    : null;
  if (link && token) link.hash = "token=" + token;
  const action = verify
    ? "Open verification page"
    : change
      ? "Verify email address"
      : "Reset password";
  const html = await render(
    h(
      "html",
      { lang: "en" },
      h(
        "body",
        {
          style: {
            backgroundColor: "#f6f5f1",
            color: "#252526",
            padding: "24px",
            fontFamily: "Arial, sans-serif",
          },
        },
        h(
          "main",
          {
            style: {
              backgroundColor: "#ffffff",
              padding: "24px",
              maxWidth: "480px",
              margin: "0 auto",
            },
          },
          h(
            "p",
            { style: { fontFamily: "Georgia, serif", fontSize: "24px" } },
            "Blogsy",
          ),
          h("h1", { style: { fontSize: "24px" } }, subject),
          h("p", null, copy),
          link
            ? h(
                "a",
                {
                  href: link.href,
                  style: {
                    color: "#ffffff",
                    backgroundColor: "#232323",
                    padding: "12px 16px",
                    display: "inline-block",
                  },
                },
                action,
              )
            : null,
          link
            ? h(
                "p",
                null,
                "If you did not request this message, you can ignore it.",
              )
            : null,
        ),
      ),
    ),
  );
  return {
    subject,
    html,
    text: [subject, copy, link?.href].filter(Boolean).join("\n\n"),
  };
}

export async function processAuthMail(
  db: mongo.Db,
  settings: AuthSettings,
  origin: string,
  transport: MailTransport,
  client?: mongo.MongoClient,
  media?: MediaRuntime,
) {
  const {
    jobs,
    users,
    tokens,
    sessions,
    identities,
    oidc,
    oidcDeletionGuards,
  } = authCollections(db);
  const jobTypes: MailJob["type"][] = client
    ? ["MAIL_AUTH", "ACCOUNT_DELETE", "ARTICLE_PUBLISH"]
    : ["MAIL_AUTH"];
  if (client && media?.storage) jobTypes.push("MEDIA_CLEANUP");
  const now = new Date();
  const expired = {
    $or: [
      { deliverBy: { $lte: now } },
      { $expr: { $gte: ["$attempts", "$maxAttempts"] } },
    ],
  };
  const terminal = {
    completedAt: now,
    updatedAt: now,
    expiresAt: new Date(now.getTime() + 30 * day),
  };
  const purge = { payload: "", claimToken: "", leaseUntil: "" } as const;
  // If the previous worker may have contacted the provider, retain a review
  // record and never automatically repeat the send.
  await jobs.updateMany(
    {
      type: "MAIL_AUTH",
      state: "RUNNING",
      leaseUntil: { $lte: now },
      providerAttempted: true,
    },
    {
      $set: {
        ...terminal,
        state: "NEEDS_REVIEW",
        lastError: "INTERRUPTED_PROVIDER_ATTEMPT",
      },
      $unset: purge,
    },
  );
  await jobs.updateMany(
    {
      type: "MAIL_AUTH",
      $and: [
        expired,
        {
          $or: [
            { state: { $in: ["READY", "RETRY"] } },
            { state: "RUNNING", leaseUntil: { $lte: now } },
          ],
        },
      ],
    },
    {
      $set: {
        ...terminal,
        state: "DEAD",
        lastError: "JOB_EXPIRED_OR_EXHAUSTED",
      },
      $unset: purge,
    },
  );

  if (client) {
    await jobs.updateMany(
      {
        type: {
          $in: [
            "ACCOUNT_DELETE",
            ...(media?.storage ? (["MEDIA_CLEANUP"] as const) : []),
          ],
        },
        $and: [
          expired,
          {
            $or: [
              { state: { $in: ["READY", "RETRY"] } },
              { state: "RUNNING", leaseUntil: { $lte: now } },
            ],
          },
        ],
      },
      [
        {
          $set: {
            state: "NEEDS_REVIEW",
            lastError: {
              $cond: [
                { $eq: ["$type", "ACCOUNT_DELETE"] },
                "ACCOUNT_CLEANUP_EXHAUSTED",
                "MEDIA_CLEANUP_EXHAUSTED",
              ],
            },
            completedAt: now,
            updatedAt: now,
          },
        },
        { $unset: [...Object.keys(purge), "expiresAt"] },
      ],
    );
  }

  if (client) {
    const abandoned = await jobs.findOne({
      type: "ARTICLE_PUBLISH",
      $and: [
        expired,
        {
          $or: [
            { state: { $in: ["READY", "RETRY"] } },
            { state: "RUNNING", leaseUntil: { $lte: now } },
          ],
        },
      ],
    });
    if (abandoned)
      await failScheduledPublication(
        db,
        client,
        abandoned,
        "PUBLICATION_ATTEMPTS_EXHAUSTED",
        false,
      );
  }

  const claimToken = opaqueToken();
  const job = await jobs.findOneAndUpdate(
    {
      type: { $in: jobTypes },
      deliverBy: { $gt: now },
      $expr: { $lt: ["$attempts", "$maxAttempts"] },
      $or: [
        { state: { $in: ["READY", "RETRY"] }, runAt: { $lte: now } },
        {
          state: "RUNNING",
          leaseUntil: { $lte: now },
          providerAttempted: { $ne: true },
        },
      ],
    },
    {
      $set: {
        state: "RUNNING",
        claimToken,
        leaseUntil: new Date(now.getTime() + lease),
        providerAttempted: false,
        updatedAt: now,
      },
      $inc: { attempts: 1 },
    },
    { sort: { runAt: 1, _id: 1 }, returnDocument: "after" },
  );
  if (!job) return false;

  const fence = { _id: job._id, state: "RUNNING" as const, claimToken };
  if (job.type === "ARTICLE_PUBLISH" && client) {
    await publishScheduled(
      db,
      client,
      job,
      media ?? { timeout: 8_000, concurrency: 1 },
    );
    return true;
  }
  if (job.type === "MEDIA_CLEANUP" && client && media?.storage) {
    await cleanupMedia(db, client, job, media);
    return true;
  }
  if (job.type === "ACCOUNT_DELETE" && client && job.deletionUserId) {
    const userId = job.deletionUserId;
    try {
      await createAuthService(db, client, settings).transaction(
        async (session) => {
          const held = await jobs.updateOne(
            { ...fence, $expr: { $gt: ["$leaseUntil", "$$NOW"] } },
            { $currentDate: { updatedAt: true } },
            { session },
          );
          if (!held.matchedCount) return;
          const user = await users.findOne(
            { _id: userId, role: "READER", status: "DELETING" },
            { session },
          );
          const moreCommunity =
            user && (await detachCommunity(db, session, userId));
          const moreCommunication =
            user && (await detachCommunication(db, session, userId));
          if (moreCommunity || moreCommunication) {
            await jobs.updateOne(
              fence,
              {
                $set: { state: "READY", runAt: new Date() },
                $inc: { attempts: -1 },
                $unset: { claimToken: "", leaseUntil: "" },
              },
              { session },
            );
            return;
          }
          await jobs.updateOne(
            fence,
            {
              $set: { ...terminal, state: "SUCCEEDED" },
              $unset: { ...purge, deletionUserId: "", deletionGuardIds: "" },
            },
            { session },
          );
          if (!user) return;
          await detachReaderMedia(db, session, userId);
          for (const id of job.deletionGuardIds ?? []) {
            await oidcDeletionGuards.updateOne(
              { _id: id },
              [
                {
                  $set: {
                    deletedAt: "$$NOW",
                    expiresAt: { $add: ["$$NOW", 11 * 60_000] },
                  },
                },
              ],
              { session, upsert: true },
            );
          }
          await sessions.deleteMany({ userId }, { session });
          await tokens.deleteMany({ userId }, { session });
          await identities.deleteMany({ userId }, { session });
          await oidc.deleteMany({ userId }, { session });
          await jobs.updateMany(
            { "payload.userId": userId },
            { $set: { ...terminal, state: "CANCELLED" }, $unset: purge },
            { session },
          );
          await users.deleteOne(
            { _id: userId, status: "DELETING", role: "READER" },
            { session },
          );
        },
      );
    } catch {
      await jobs.updateOne(fence, {
        $set: {
          state: "RETRY",
          runAt: new Date(Date.now() + 30_000 * 2 ** (job.attempts - 1)),
          lastError: "ACCOUNT_CLEANUP_RETRY",
        },
        $unset: { claimToken: "", leaseUntil: "" },
      });
    }
    return true;
  }
  const payload = job.payload;
  const user =
    payload &&
    (await users.findOne({
      _id: payload.userId,
      status: "ACTIVE",
      role: "READER",
      deletedAt: { $exists: false },
    }));
  const token =
    payload?.tokenId &&
    (await tokens.findOne({
      _id: payload.tokenId,
      userId: payload.userId,
      purpose: payload.kind as
        "VERIFY_EMAIL" | "RESET_PASSWORD" | "CHANGE_EMAIL",
      authVersion: user ? user.authVersion : -1,
      consumedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    }));
  if (
    !user ||
    !payload ||
    (payload.kind !== "PASSWORD_CHANGED" &&
      payload.kind !== "EMAIL_CHANGED" &&
      (!token ||
        !payload.encryptedToken ||
        (payload.kind === "CHANGE_EMAIL" &&
          (!token.targetEmail || token.targetEmail !== payload.targetEmail)) ||
        (payload.kind === "VERIFY_EMAIL" && user.emailVerifiedAt)))
  ) {
    await jobs.updateOne(fence, {
      $set: { ...terminal, state: "CANCELLED" },
      $unset: purge,
    });
    return true;
  }

  let email: Omit<Message, "to" | "key">;
  try {
    const raw =
      payload.encryptedToken &&
      decryptToken(
        settings.encryptionKey,
        settings.keyId,
        job.businessKey,
        payload.encryptedToken,
      );
    email = await messageFor(payload.kind, origin, raw);
  } catch {
    await jobs.updateOne(fence, {
      $set: { ...terminal, state: "DEAD", lastError: "INVALID_MAIL_PAYLOAD" },
      $unset: purge,
    });
    return true;
  }
  const marked = await jobs.updateOne(
    {
      ...fence,
      leaseUntil: { $gt: new Date(Date.now() + sendTimeout) },
      deliverBy: { $gt: new Date() },
    },
    { $set: { providerAttempted: true } },
  );
  if (!marked.modifiedCount) return true;

  const outcome = await transport({
    ...email,
    to: payload.targetEmail ?? user.email,
    key: job.businessKey,
  });
  const finished = new Date();
  const completionFence = { ...fence, leaseUntil: { $gt: finished } };
  if (outcome.state === "RETRY" && job.attempts < job.maxAttempts) {
    await jobs.updateOne(completionFence, {
      $set: {
        ...outcome,
        runAt: new Date(finished.getTime() + 30_000 * 2 ** (job.attempts - 1)),
        providerAttempted: false,
        updatedAt: finished,
      },
      $unset: { claimToken: "", leaseUntil: "" },
    });
  } else {
    await jobs.updateOne(completionFence, {
      $set: {
        ...terminal,
        ...outcome,
        state: outcome.state === "RETRY" ? "DEAD" : outcome.state,
        completedAt: finished,
        updatedAt: finished,
      },
      $unset: purge,
    });
  }
  return true;
}

export function startAuthMail(
  getDatabase: () => Promise<
    { db: mongo.Db; client: mongo.MongoClient } | undefined
  >,
  settings: AuthSettings,
  origin: string,
  production: boolean,
  logger: Logger,
  media?: MediaRuntime,
) {
  const transport = createMailTransport(settings, production);
  let pending: Promise<void> | undefined;
  const timer = setInterval(() => {
    pending ??= (async () => {
      const db = await getDatabase();
      if (db) {
        await processAuthMail(
          db.db,
          settings,
          origin,
          transport,
          db.client,
          media,
        );
        await processCommunication(
          db.db,
          db.client,
          settings,
          origin,
          transport,
        );
        await purgeTrashedArticle(db.db, db.client);
      }
    })()
      .catch(() => logger.warn("Background communication processing deferred"))
      .finally(() => {
        pending = undefined;
      });
  }, 2_000);
  timer.unref();
  return () => {
    clearInterval(timer);
    return pending;
  };
}
