import { readSettings } from "../administration/settings.ts";
import type { mongo } from "mongoose";
import { day } from "../auth/crypto.ts";
import { authCollections } from "../auth/store.ts";
import {
  communityCollections,
  type NotificationType,
} from "../community/store.ts";
import { queueCommunication } from "./store.ts";

export async function notify(
  db: mongo.Db,
  recipientId: mongo.ObjectId,
  type: NotificationType,
  targetId: mongo.ObjectId,
  session: mongo.ClientSession,
  suffix = "",
) {
  const now = new Date();
  const key = type + ":" + targetId + (suffix ? ":" + suffix : "");
  const result = await communityCollections(db).notifications.updateOne(
    { recipientId, dedupeKey: key },
    {
      $setOnInsert: {
        targetId,
        type,
        createdAt: now,
        expiresAt: new Date(now.getTime() + 90 * day),
      },
    },
    { upsert: true, session },
  );
  if (
    result.upsertedId &&
    ["REPLY", "FEEDBACK_RESPONSE", "FEEDBACK_STATUS"].includes(type)
  ) {
    const preference = type === "REPLY" ? "replyEmail" : "feedbackEmail";
    const user = await authCollections(db).users.findOne(
      {
        _id: recipientId,
        status: "ACTIVE",
        emailVerifiedAt: { $exists: true },
        ["notificationPreferences." + preference]: true,
      },
      { session },
    );
    if (user && (await readSettings(db, session)).value.optionalCommunityEmail)
      await queueCommunication(
        db,
        "NOTICE",
        "notice:" + result.upsertedId,
        result.upsertedId,
        session,
      );
  }
}
export async function notifyOwner(
  db: mongo.Db,
  type: NotificationType,
  targetId: mongo.ObjectId,
  session: mongo.ClientSession,
) {
  const { value } = await readSettings(db, session);
  if (
    ["MODERATION_PENDING", "REPORT_NEW"].includes(type) &&
    !value.moderationNotices
  )
    return;
  if (type === "CAMPAIGN_FAILURE" && !value.deliveryNotices) return;
  const owner = await authCollections(db).users.findOne(
    { role: "ADMIN", status: "ACTIVE" },
    { projection: { _id: 1 }, session },
  );
  if (owner) await notify(db, owner._id, type, targetId, session);
}
