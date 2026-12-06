import { countGrowth } from "../administration/growth.ts";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mongo } from "mongoose";
import { z } from "zod";
import type { AuthSettings } from "../auth/settings.ts";
import { day } from "../auth/crypto.ts";
import { communications, type Delivery } from "./store.ts";
import { addressKey } from "./subscriptions.ts";
import { notifyOwner } from "./notifications.ts";

const outcomes: Record<
  string,
  { status: Delivery["status"]; rank: number; suppress?: boolean }
> = {
  "email.sent": { status: "ACCEPTED", rank: 1 },
  "email.failed": { status: "FAILED", rank: 2 },
  "email.delivered": { status: "DELIVERED", rank: 3 },
  "email.bounced": { status: "FAILED", rank: 4, suppress: true },
  "email.suppressed": { status: "FAILED", rank: 5, suppress: true },
  "email.complained": { status: "FAILED", rank: 6, suppress: true },
  "suppression.added": { status: "FAILED", rank: 5, suppress: true },
};

export function verifyWebhook(
  secret: string,
  raw: Buffer,
  id: string,
  timestamp: string,
  signatures: string,
  now = Date.now(),
) {
  if (
    !/^[A-Za-z0-9_-]{1,160}$/.test(id) ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(now / 1000 - Number(timestamp)) > 300 ||
    signatures.length > 4096
  )
    return false;
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  if (key.length < 16) return false;
  const expected = createHmac("sha256", key)
    .update(id + "." + timestamp + ".")
    .update(raw)
    .digest();
  return signatures.split(" ").some((entry) => {
    const [version, signature] = entry.split(",");
    if (
      version !== "v1" ||
      !signature ||
      !/^[A-Za-z0-9+/]{43}=$/.test(signature)
    )
      return false;
    return timingSafeEqual(expected, Buffer.from(signature, "base64"));
  });
}
const body = z.object({
  type: z.string().max(64),
  data: z
    .object({
      email_id: z
        .string()
        .regex(/^[\w-]{1,100}$/)
        .optional(),
      to: z.array(z.email().max(254)).max(50).optional(),
      email: z.email().max(254).optional(),
      source_id: z
        .string()
        .regex(/^[\w-]{1,100}$/)
        .nullish(),
      tags: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

export async function recordWebhook(
  db: mongo.Db,
  client: mongo.MongoClient,
  settings: AuthSettings,
  raw: Buffer,
  eventId: string,
) {
  let value: unknown;
  try {
    value = JSON.parse(raw.toString("utf8"));
  } catch {
    return false;
  }
  const parsed = body.safeParse(value);
  if (!parsed.success) return false;
  const { type, data } = parsed.data;
  const transition = Object.hasOwn(outcomes, type) ? outcomes[type] : undefined;
  if (!transition || !data) return true;
  const addressSuppression =
    type === "suppression.added" ? data.email : undefined;
  const providerId =
    data.email_id ??
    (addressSuppression
      ? (data.source_id ?? "suppression:" + eventId)
      : undefined);
  if (!providerId) return true;
  const tagged = data.tags?.blogsy_delivery;
  const deliveryId =
    typeof tagged === "string" && /^[a-f\d]{24}$/.test(tagged)
      ? new mongo.ObjectId(tagged)
      : undefined;
  const [recipient] = data.to ?? [];
  const address =
    addressSuppression ?? (data.to?.length === 1 ? recipient : undefined);
  const { events, subscribers } = communications(db);
  await client.withSession((session) =>
    session.withTransaction(async () => {
      const now = new Date();
      const recorded = await events.updateOne(
        { eventId },
        {
          $setOnInsert: {
            eventId,
            kind: type,
            providerId,
            ...(deliveryId ? { deliveryId } : {}),
            createdAt: now,
            expiresAt: new Date(now.getTime() + 90 * day),
          },
        },
        { upsert: true, session },
      );
      if (!recorded.upsertedCount || !transition.suppress || !address) return;
      const key = addressKey(settings, address);
      if (addressSuppression)
        await subscribers.updateOne(
          { addressKey: key },
          {
            $setOnInsert: {
              status: "SUPPRESSED",
              version: 1,
              source: "PUBLIC",
              requestedAt: now,
              stoppedAt: now,
            },
          },
          { upsert: true, session },
        );
      const previous = await subscribers.findOneAndUpdate(
        { addressKey: key, status: { $ne: "SUPPRESSED" } },
        {
          $set: { status: "SUPPRESSED", stoppedAt: now },
          $inc: { version: 1 },
          $unset: { tokenDigest: "", tokenExpiresAt: "" },
        },
        { session },
      );
      if (previous?.status === "ACTIVE")
        await countGrowth(db, "activeSubscriptionsEnded", now, session);
    }),
  );
  return true;
}

export async function reconcileEvents(db: mongo.Db, client: mongo.MongoClient) {
  const { events, subscribers, deliveries, campaigns, jobs } =
    communications(db);
  const candidates = await events
    .find({
      reconciled: { $ne: true },
      createdAt: { $gt: new Date(Date.now() - 7 * day) },
      $or: [
        { nextCheck: { $exists: false } },
        { nextCheck: { $lte: new Date() } },
      ],
    })
    .sort({ _id: 1 })
    .limit(25)
    .toArray();
  for (const event of candidates) {
    await client.withSession((session) =>
      session.withTransaction(async () => {
        if (
          !(await events.findOne(
            { _id: event._id, reconciled: { $ne: true } },
            { session },
          ))
        )
          return;
        const transition = outcomes[event.kind];
        const row =
          (await deliveries.findOne(
            { providerId: event.providerId },
            { session },
          )) ??
          (event.deliveryId
            ? await deliveries.findOne(
                {
                  _id: event.deliveryId,
                  attempted: true,
                  providerId: { $exists: false },
                },
                { session },
              )
            : null);
        if (!row) {
          if (
            event.kind === "suppression.added" &&
            event.providerId.startsWith("suppression:")
          ) {
            await events.updateOne(
              { _id: event._id },
              { $set: { reconciled: true } },
              { session },
            );
            return;
          }
          await events.updateOne(
            { _id: event._id },
            { $set: { nextCheck: new Date(Date.now() + 30_000) } },
            { session },
          );
          return;
        }
        if (transition && (row.eventRank ?? 0) < transition.rank) {
          // Multiple delivery events may settle the same campaign concurrently.
          // Serialize their decisions about the campaign's remaining failures.
          await campaigns.updateOne(
            { _id: row.campaignId },
            { $inc: { reconciliationVersion: 1 } },
            { session },
          );
          const rejected = transition.status === "FAILED";
          await deliveries.updateOne(
            { _id: row._id },
            {
              $set: {
                status: transition.status,
                providerId: event.providerId,
                eventRank: transition.rank,
                ...(rejected ? { lastError: event.kind } : {}),
              },
              $unset: {
                claimToken: "",
                leaseUntil: "",
                ...(rejected ? {} : { lastError: "" }),
              },
            },
            { session },
          );
          if (transition.suppress) {
            const previous = await subscribers.findOneAndUpdate(
              { _id: row.subscriptionId, status: { $ne: "SUPPRESSED" } },
              {
                $set: { status: "SUPPRESSED", stoppedAt: new Date() },
                $inc: { version: 1 },
                $unset: { tokenDigest: "", tokenExpiresAt: "" },
              },
              { session },
            );
            if (previous?.status === "ACTIVE")
              await countGrowth(
                db,
                "activeSubscriptionsEnded",
                new Date(),
                session,
              );
          }
          if (rejected) {
            await campaigns.updateOne(
              { _id: row.campaignId, status: "COMPLETED" },
              { $set: { status: "PARTIAL_FAILED", updatedAt: new Date() } },
              { session },
            );
            await notifyOwner(db, "CAMPAIGN_FAILURE", row.campaignId, session);
          } else if (row.status === "UNKNOWN" || row.status === "FAILED") {
            const remaining = await deliveries.findOne(
              {
                campaignId: row.campaignId,
                status: { $in: ["FAILED", "UNKNOWN"] },
              },
              { session },
            );
            const expansionFailed = await jobs.findOne(
              { target: row.campaignId, type: "M5_EXPAND", state: "DEAD" },
              { session },
            );
            if (!remaining && !expansionFailed)
              await campaigns.updateOne(
                {
                  _id: row.campaignId,
                  status: "PARTIAL_FAILED",
                  expanded: true,
                },
                { $set: { status: "COMPLETED", updatedAt: new Date() } },
                { session },
              );
          }
        }
        await events.updateOne(
          { _id: event._id },
          { $set: { reconciled: true }, $unset: { nextCheck: "" } },
          { session },
        );
      }),
    );
  }
}
