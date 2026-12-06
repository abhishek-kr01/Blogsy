import { readSettings } from "../administration/settings.ts";
import { createElement as h } from "react";
import { render } from "@react-email/render";
import { mongo } from "mongoose";
import { AccountError } from "../auth/account.ts";
import { day, decryptToken, opaqueToken } from "../auth/crypto.ts";
import type { MailTransport } from "../auth/mail.ts";
import type { AuthSettings } from "../auth/settings.ts";
import { authCollections, type User } from "../auth/store.ts";
import { communityCollections } from "../community/store.ts";
import { library } from "../community/library.ts";
import { notify, notifyOwner } from "./notifications.ts";
import {
  communications,
  type CommunicationJob,
  type FrozenContent,
} from "./store.ts";
import { unsubscribeToken } from "./subscriptions.ts";
import { reconcileEvents } from "./webhook.ts";

const leaseMs = 60_000;
const maxDeliveryAttempts = 5;
const types: CommunicationJob["type"][] = [
  "M5_CONFIRM",
  "M5_NOTICE",
  "M5_TEST",
  "M5_PUBLICATION",
  "M5_EXPAND",
];
const backoff = (attempt: number, retryAfter?: number) =>
  new Date(
    Date.now() +
      Math.max(
        (retryAfter ?? 0) * 1000,
        30_000 * 2 ** Math.max(0, attempt - 1),
      ),
  );

async function visibleArticle(
  db: mongo.Db,
  id: mongo.ObjectId,
  session?: mongo.ClientSession,
) {
  try {
    return await library(db).liveArticle(id, session);
  } catch (error) {
    if (error instanceof AccountError && error.status === 404) return null;
    throw error;
  }
}

async function email(
  content: FrozenContent,
  action?: { href: string; label: string },
) {
  const text = [
    content.message,
    content.article?.title,
    content.article?.excerpt,
    content.article?.href,
    action && action.label + ": " + action.href,
  ]
    .filter(Boolean)
    .join("\n\n");
  const html = await render(
    h(
      "html",
      { lang: "en" },
      h(
        "body",
        {
          style: {
            fontFamily: "Arial, sans-serif",
            lineHeight: 1.6,
            padding: 20,
          },
        },
        h("p", null, "blogsy."),
        h("h1", null, content.subject),
        ...content.message
          .split(/\n\s*\n/)
          .filter(Boolean)
          .map((paragraph, index) =>
            h(
              "p",
              { key: index, style: { whiteSpace: "pre-line" } },
              paragraph,
            ),
          ),
        content.article &&
          h(
            "section",
            null,
            h("h2", null, content.article.title),
            h("p", null, content.article.excerpt),
            h("a", { href: content.article.href }, "Read the article"),
          ),
        action && h("p", null, h("a", { href: action.href }, action.label)),
      ),
    ),
  );
  return { subject: content.subject, text, html };
}

export async function processCommunication(
  db: mongo.Db,
  client: mongo.MongoClient,
  settings: AuthSettings,
  origin: string,
  transport: MailTransport,
) {
  const { jobs, campaigns, deliveries, subscribers } = communications(db);
  const { users } = authCollections(db);
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + leaseMs);
  const claimToken = opaqueToken();
  const terminal = {
    updatedAt: now,
    expiresAt: new Date(now.getTime() + 30 * day),
  };
  const purge = {
    claimToken: "",
    leaseUntil: "",
    encryptedToken: "",
    recipient: "",
    content: "",
  } as const;

  await jobs.updateMany(
    {
      type: { $in: types },
      state: "RUNNING",
      attempted: true,
      leaseUntil: { $lte: now },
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
      type: { $in: types },
      $or: [
        { state: { $in: ["READY", "RETRY"] } },
        { state: "RUNNING", leaseUntil: { $lte: now } },
      ],
      $and: [
        {
          $or: [
            { deliverBy: { $lte: now } },
            { $expr: { $gte: ["$attempts", "$maxAttempts"] } },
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
  await deliveries.updateMany(
    { status: "SENDING", attempted: true, leaseUntil: { $lte: now } },
    {
      $set: { status: "UNKNOWN", lastError: "INTERRUPTED_PROVIDER_ATTEMPT" },
      $unset: { claimToken: "", leaseUntil: "" },
    },
  );
  await deliveries.updateMany(
    {
      status: "SENDING",
      attempted: { $ne: true },
      leaseUntil: { $lte: now },
      attempts: { $gte: maxDeliveryAttempts },
    },
    {
      $set: { status: "FAILED", lastError: "DELIVERY_ATTEMPTS_EXHAUSTED" },
      $unset: { claimToken: "", leaseUntil: "" },
    },
  );
  await reconcileEvents(db, client);

  const job = await jobs.findOneAndUpdate(
    {
      type: { $in: types },
      deliverBy: { $gt: now },
      $expr: { $lt: ["$attempts", "$maxAttempts"] },
      $or: [
        { state: { $in: ["READY", "RETRY"] }, runAt: { $lte: now } },
        {
          state: "RUNNING",
          attempted: { $ne: true },
          leaseUntil: { $lte: now },
        },
      ],
    },
    {
      $set: { state: "RUNNING", claimToken, leaseUntil },
      $inc: { attempts: 1 },
    },
    { sort: { runAt: 1, _id: 1 }, returnDocument: "after" },
  );
  if (job) {
    const fence = { _id: job._id, claimToken, leaseUntil: { $gt: new Date() } };
    const retry = () =>
      jobs.updateOne(fence, {
        $set: {
          state: "RETRY",
          runAt: backoff(job.attempts),
          lastError: "PROCESSING_RETRY",
        },
        $unset: { claimToken: "", leaseUntil: "" },
      });
    if (job.type === "M5_EXPAND" || job.type === "M5_PUBLICATION") {
      try {
        await client.withSession((session) =>
          session.withTransaction(async () => {
            // A fenced write makes cursor advancement and the page's inserts atomic.
            const locked = await jobs.updateOne(
              fence,
              { $currentDate: { updatedAt: true } },
              { session },
            );
            if (!locked.matchedCount) return;
            let cursor: mongo.ObjectId | undefined;
            let more = false;
            if (job.type === "M5_EXPAND") {
              const campaign = await campaigns.findOne(
                { _id: job.target, status: { $in: ["QUEUED", "SENDING"] } },
                { session },
              );
              if (campaign?.cutoff) {
                const rows = await subscribers
                  .find(
                    {
                      status: "ACTIVE",
                      confirmedAt: { $lte: campaign.cutoff },
                      ...(campaign.cursor
                        ? { _id: { $gt: campaign.cursor } }
                        : {}),
                    },
                    { session },
                  )
                  .sort({ _id: 1 })
                  .limit(101)
                  .toArray();
                const page = rows.slice(0, 100);
                if (page.length)
                  await deliveries.bulkWrite(
                    page.map((sub) => ({
                      updateOne: {
                        filter: {
                          campaignId: campaign._id,
                          subscriptionId: sub._id,
                        },
                        update: {
                          $setOnInsert: {
                            campaignId: campaign._id,
                            subscriptionId: sub._id,
                            consentVersion: sub.version,
                            status: "QUEUED" as const,
                            attempts: 0,
                            runAt: now,
                          },
                        },
                        upsert: true,
                      },
                    })),
                    { session },
                  );
                more = rows.length > 100;
                const tail = page.at(-1)?._id;
                await campaigns.updateOne(
                  { _id: campaign._id },
                  {
                    $set: {
                      status: "SENDING",
                      expanded: !more,
                      ...(tail ? { cursor: tail } : {}),
                      updatedAt: now,
                    },
                  },
                  { session },
                );
              }
            } else {
              const article = await visibleArticle(db, job.target, session);
              if (article) {
                const rows = await users
                  .find(
                    {
                      role: "READER",
                      status: "ACTIVE",
                      emailVerifiedAt: { $exists: true },
                      "notificationPreferences.publication": true,
                      createdAt: { $lte: job.createdAt },
                      ...(job.cursor ? { _id: { $gt: job.cursor } } : {}),
                    },
                    { session, projection: { _id: 1 } },
                  )
                  .sort({ _id: 1 })
                  .limit(101)
                  .toArray();
                const page = rows.slice(0, 100);
                for (const user of page) {
                  const guard = await users.updateOne(
                    {
                      _id: user._id,
                      status: "ACTIVE",
                      "notificationPreferences.publication": true,
                    },
                    { $inc: { communityVersion: 1 } },
                    { session },
                  );
                  if (guard.matchedCount)
                    await notify(
                      db,
                      user._id,
                      "PUBLICATION",
                      job.target,
                      session,
                    );
                }
                more = rows.length > 100;
                cursor = page.at(-1)?._id;
              }
            }
            await jobs.updateOne(
              { ...fence },
              more
                ? {
                    $set: {
                      state: "READY",
                      attempts: 0,
                      runAt: new Date(),
                      ...(cursor ? { cursor } : {}),
                    },
                    $unset: { claimToken: "", leaseUntil: "" },
                  }
                : { $set: { ...terminal, state: "SUCCEEDED" }, $unset: purge },
              { session },
            );
          }),
        );
      } catch {
        await retry();
      }
    } else {
      let to: string | undefined;
      let content: FrozenContent | undefined;
      let action: { href: string; label: string } | undefined;
      let recipientCheck: mongo.Filter<User> | undefined;
      if (job.type === "M5_CONFIRM" && job.encryptedToken) {
        const sub = await subscribers.findOne({
          _id: job.target,
          version: job.version,
          status: "PENDING",
          tokenExpiresAt: { $gt: new Date() },
        });
        if (sub?.email) {
          to = sub.email;
          const raw = decryptToken(
            settings.encryptionKey,
            settings.keyId,
            job.businessKey,
            job.encryptedToken,
          );
          content = {
            subject: "Confirm your Blogsy newsletter subscription",
            message:
              "You requested the Blogsy newsletter. Confirm within 24 hours to subscribe. If you did not request this, you can ignore this email.",
          };
          action = {
            href: origin + "/newsletter/confirm#token=" + raw,
            label: "Open newsletter confirmation",
          };
        }
      } else if (
        job.type === "M5_TEST" &&
        job.recipient &&
        job.content &&
        settings.allowlist.includes(job.recipient)
      ) {
        to = job.recipient;
        content = { ...job.content, subject: "[Test] " + job.content.subject };
        action = {
          href: origin + "/newsletter",
          label: "Open newsletter page (test email)",
        };
      } else if (job.type === "M5_NOTICE") {
        const notice = await communityCollections(db).notifications.findOne({
          _id: job.target,
          expiresAt: { $gt: new Date() },
        });
        if (notice) {
          const reply = notice.type === "REPLY";
          recipientCheck = {
            _id: notice.recipientId,
            role: "READER",
            status: "ACTIVE",
            emailVerifiedAt: { $exists: true },
            [reply
              ? "notificationPreferences.replyEmail"
              : "notificationPreferences.feedbackEmail"]: true,
            ...(reply ? { "notificationPreferences.replies": true } : {}),
          };
          const recipient = await users.findOne(recipientCheck);
          const target = reply
            ? await communityCollections(db).comments.findOne({
                _id: notice.targetId,
                status: "APPROVED",
              })
            : await db
                .collection("suggestions")
                .findOne({ _id: notice.targetId, userId: notice.recipientId });
          let visible = !reply && Boolean(target);
          if (reply && target && "articleId" in target) {
            try {
              visible = Boolean(await visibleArticle(db, target.articleId));
            } catch {
              await retry();
              return;
            }
          }
          if (recipient && visible) {
            to = recipient.email;
            content = {
              subject: reply
                ? "A reply on Blogsy"
                : "An update on your Blogsy suggestion",
              message: "Sign in to Blogsy to read your update.",
            };
            action = {
              href: origin + "/my-library/notifications",
              label: "Open notifications",
            };
          }
        }
      }
      if (to && content) {
        const message = await email(content, action);
        const revoked =
          (job.type === "M5_NOTICE" &&
            !(await readSettings(db)).value.optionalCommunityEmail) ||
          (recipientCheck &&
            !(await users.findOne(
              { ...recipientCheck, email: to },
              { projection: { _id: 1 } },
            ))) ||
          (job.type === "M5_CONFIRM" &&
            !(await subscribers.findOne(
              {
                _id: job.target,
                email: to,
                version: job.version,
                status: "PENDING",
                tokenExpiresAt: { $gt: new Date() },
              },
              { projection: { _id: 1 } },
            )));
        if (revoked)
          await jobs.updateOne(fence, {
            $set: { ...terminal, state: "CANCELLED" },
            $unset: purge,
          });
        const started =
          !revoked &&
          (await jobs.updateOne(fence, {
            $set: { attempted: true },
          }));
        if (started && started.matchedCount) {
          const outcome = await transport({
            ...message,
            to,
            key: job.businessKey,
          });
          if (outcome.state === "RETRY" && job.attempts < job.maxAttempts) {
            await jobs.updateOne(fence, {
              $set: {
                state: "RETRY",
                lastError: outcome.lastError,
                attempted: false,
                runAt: backoff(job.attempts, outcome.retryAfter),
              },
              $unset: { leaseUntil: "", claimToken: "" },
            });
          } else {
            await jobs.updateOne(fence, {
              $set: {
                ...terminal,
                state: outcome.state === "RETRY" ? "DEAD" : outcome.state,
                ...(outcome.state === "SUCCEEDED"
                  ? outcome.providerId
                    ? { providerId: outcome.providerId }
                    : {}
                  : { lastError: outcome.lastError }),
              },
              $unset: purge,
            });
          }
        }
      } else
        await jobs.updateOne(fence, {
          $set: { ...terminal, state: "CANCELLED" },
          $unset: purge,
        });
    }
  }

  const row = await deliveries.findOneAndUpdate(
    {
      $or: [
        { status: "QUEUED", runAt: { $lte: now } },
        {
          status: "SENDING",
          attempted: { $ne: true },
          leaseUntil: { $lte: now },
          attempts: { $lt: maxDeliveryAttempts },
        },
      ],
    },
    {
      $set: { status: "SENDING", claimToken, leaseUntil },
      $inc: { attempts: 1 },
    },
    { sort: { runAt: 1, _id: 1 }, returnDocument: "after" },
  );
  if (row) {
    const fence = {
      _id: row._id,
      claimToken,
      status: "SENDING" as const,
      leaseUntil: { $gt: new Date() },
    };
    const clear = { claimToken: "", leaseUntil: "" } as const;
    const [campaign, subscriber] = await Promise.all([
      campaigns.findOne({ _id: row.campaignId, status: "SENDING" }),
      subscribers.findOne({
        _id: row.subscriptionId,
        status: "ACTIVE",
        version: row.consentVersion,
      }),
    ]);
    if (!campaign?.frozen || !subscriber?.email) {
      await deliveries.updateOne(fence, {
        $set: { status: "SKIPPED" },
        $unset: clear,
      });
    } else {
      const token = unsubscribeToken(
        settings,
        subscriber._id,
        subscriber.version,
      );
      const message = await email(campaign.frozen, {
        href: origin + "/newsletter/unsubscribe#token=" + token,
        label: "Unsubscribe from Blogsy",
      });
      const armed = await client.withSession((session) =>
        session.withTransaction(async () => {
          const open = await campaigns.updateOne(
            { _id: row.campaignId, status: "SENDING" },
            { $currentDate: { updatedAt: true } },
            { session },
          );
          const active = await subscribers.updateOne(
            {
              _id: subscriber._id,
              status: "ACTIVE",
              version: subscriber.version,
            },
            { $currentDate: { lastClaimAt: true } },
            { session },
          );
          if (!open.matchedCount || !active.matchedCount) {
            await deliveries.updateOne(
              fence,
              { $set: { status: "SKIPPED" }, $unset: clear },
              { session },
            );
            return false;
          }
          return (
            (
              await deliveries.updateOne(
                fence,
                { $set: { attempted: true } },
                { session },
              )
            ).matchedCount > 0
          );
        }),
      );
      if (armed) {
        const outcome = await transport({
          ...message,
          to: subscriber.email,
          key: "campaign-delivery:" + row._id,
          tags: [{ name: "blogsy_delivery", value: String(row._id) }],
          headers: {
            "List-Unsubscribe":
              "<" +
              origin +
              "/api/v1/newsletter/unsubscribe?token=" +
              token +
              ">",
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        });
        if (outcome.state === "SUCCEEDED") {
          await deliveries.updateOne(fence, {
            $set: {
              status: "ACCEPTED",
              ...(outcome.providerId ? { providerId: outcome.providerId } : {}),
            },
            $unset: { ...clear, lastError: "" },
          });
        } else if (
          outcome.state === "RETRY" &&
          row.attempts < maxDeliveryAttempts
        ) {
          await deliveries.updateOne(fence, {
            $set: {
              status: "QUEUED",
              attempted: false,
              runAt: backoff(row.attempts, outcome.retryAfter),
              lastError: outcome.lastError,
            },
            $unset: clear,
          });
        } else {
          await deliveries.updateOne(fence, {
            $set: {
              status: outcome.state === "NEEDS_REVIEW" ? "UNKNOWN" : "FAILED",
              lastError: outcome.lastError,
            },
            $unset: clear,
          });
        }
      }
    }
  }
  const candidates = await campaigns
    .find({ status: { $in: ["QUEUED", "SENDING"] } })
    .sort({ updatedAt: 1 })
    .limit(20)
    .toArray();
  for (const campaign of candidates) {
    await client.withSession((session) =>
      session.withTransaction(async () => {
        const current = await campaigns.findOne(
          { _id: campaign._id, status: { $in: ["QUEUED", "SENDING"] } },
          { session },
        );
        if (!current) return;
        const expansionFailed =
          !current.expanded &&
          (await jobs.findOne(
            { type: "M5_EXPAND", target: current._id, state: "DEAD" },
            { session },
          ));
        if (!current.expanded && !expansionFailed) return;
        if (
          await deliveries.findOne(
            { campaignId: current._id, status: { $in: ["QUEUED", "SENDING"] } },
            { session },
          )
        )
          return;
        const failures =
          !!expansionFailed ||
          !!(await deliveries.findOne(
            { campaignId: current._id, status: { $in: ["FAILED", "UNKNOWN"] } },
            { session },
          ));
        const closed = await campaigns.updateOne(
          { _id: campaign._id, status: { $in: ["QUEUED", "SENDING"] } },
          {
            $set: {
              status: failures ? "PARTIAL_FAILED" : "COMPLETED",
              updatedAt: new Date(),
            },
          },
          { session },
        );
        if (failures && closed.modifiedCount)
          await notifyOwner(db, "CAMPAIGN_FAILURE", campaign._id, session);
      }),
    );
  }
}
