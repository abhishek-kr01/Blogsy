import { countGrowth } from "../administration/growth.ts";
import { mongo } from "mongoose";
import { AccountError } from "../auth/account.ts";
import {
  day,
  digest,
  encryptToken,
  equal,
  mac,
  opaqueToken,
} from "../auth/crypto.ts";
import type { AuthSettings } from "../auth/settings.ts";
import type { User } from "../auth/store.ts";
import {
  communications,
  queueCommunication,
  type Subscriber,
} from "./store.ts";

const invalid = () =>
  new AccountError(
    422,
    "INVALID_LINK",
    "This newsletter link is invalid, expired, or already used.",
  );
export const addressKey = (settings: AuthSettings, email: string) =>
  mac(settings.rateKey, "newsletter:" + email.trim().toLowerCase());
export const unsubscribeToken = (
  settings: AuthSettings,
  id: mongo.ObjectId,
  version: number,
) => {
  const data = id.toHexString() + "." + version;
  return data + "." + mac(settings.csrfKey, "newsletter-unsubscribe:" + data);
};

export function subscriptions(db: mongo.Db, settings: AuthSettings) {
  const { subscribers } = communications(db);
  return {
    async subscribe(
      email: string,
      source: Subscriber["source"],
      session: mongo.ClientSession,
    ) {
      const normalized = email.trim().toLowerCase();
      const key = addressKey(settings, normalized);
      const current = await subscribers.findOne(
        { addressKey: key },
        { session },
      );
      if (current?.status === "ACTIVE" || current?.status === "SUPPRESSED")
        return;
      if (
        current?.status === "PENDING" &&
        Date.now() - current.requestedAt.getTime() < 300_000
      )
        return;
      const id = current?._id ?? new mongo.ObjectId();
      const version = (current?.version ?? 0) + 1;
      const raw = opaqueToken();
      const now = new Date();
      const businessKey = "subscription-confirm:" + id + ":" + version;
      await subscribers.updateOne(
        { addressKey: key },
        {
          $setOnInsert: { _id: id },
          $set: {
            email: normalized,
            status: "PENDING",
            version,
            source,
            requestedAt: now,
            tokenDigest: digest(raw),
            tokenExpiresAt: new Date(now.getTime() + day),
          },
          $unset: { confirmedAt: "", stoppedAt: "" },
        },
        { session, upsert: true },
      );
      await queueCommunication(db, "CONFIRM", businessKey, id, session, {
        encryptedToken: encryptToken(
          settings.encryptionKey,
          settings.keyId,
          businessKey,
          raw,
        ),
        version,
      });
    },
    async confirm(raw: string, session: mongo.ClientSession) {
      const result = await subscribers.updateOne(
        {
          status: "PENDING",
          tokenDigest: digest(raw),
          tokenExpiresAt: { $gt: new Date() },
        },
        {
          $set: { status: "ACTIVE", confirmedAt: new Date() },
          $inc: { version: 1 },
          $unset: { tokenDigest: "", tokenExpiresAt: "" },
        },
        { session },
      );
      if (!result.modifiedCount) throw invalid();
      await countGrowth(db, "subscribersConfirmed", new Date(), session);
    },
    async unsubscribe(raw: string, session: mongo.ClientSession) {
      const match = /^([a-f0-9]{24})\.(\d{1,15})\.([\w-]{43})$/.exec(raw);
      if (
        !match ||
        !equal(
          raw,
          unsubscribeToken(
            settings,
            new mongo.ObjectId(match[1]),
            Number(match[2]),
          ),
        )
      )
        throw invalid();
      const stopped = await subscribers.updateOne(
        {
          _id: new mongo.ObjectId(match[1]),
          version: Number(match[2]),
          status: "ACTIVE",
        },
        {
          $set: { status: "UNSUBSCRIBED", stoppedAt: new Date() },
          $inc: { version: 1 },
        },
        { session },
      );
      if (stopped.modifiedCount)
        await countGrowth(db, "activeSubscriptionsEnded", new Date(), session);
    },
    async mine(user: User) {
      if (!user.emailVerifiedAt) return { status: "UNVERIFIED" };
      const row = await subscribers.findOne({
        addressKey: addressKey(settings, user.emailNormalized),
      });
      return { status: row?.status ?? "NONE" };
    },
    async stopAddress(
      email: string,
      session: mongo.ClientSession,
      scrub = false,
    ) {
      const previous = await subscribers.findOneAndUpdate(
        {
          addressKey: addressKey(settings, email),
          ...(scrub ? {} : { status: { $in: ["PENDING", "ACTIVE"] } }),
        },
        [
          {
            $set: {
              status: {
                $cond: [
                  { $eq: ["$status", "SUPPRESSED"] },
                  "SUPPRESSED",
                  "UNSUBSCRIBED",
                ],
              },
              stoppedAt: "$$NOW",
              version: { $add: ["$version", 1] },
            },
          },
          {
            $unset: [
              "tokenDigest",
              "tokenExpiresAt",
              ...(scrub ? ["email"] : []),
            ],
          },
        ],
        { session },
      );
      if (previous?.status === "ACTIVE")
        await countGrowth(db, "activeSubscriptionsEnded", new Date(), session);
    },
    async list(
      page: { page: number; limit: number },
      status?: Subscriber["status"],
      search?: string,
    ) {
      const filter = {
        ...(status ? { status } : {}),
        ...(search ? { addressKey: addressKey(settings, search) } : {}),
      };
      const rows = await subscribers
        .find(filter)
        .sort({ _id: -1 })
        .skip((page.page - 1) * page.limit)
        .limit(page.limit)
        .toArray();
      return {
        items: rows.map(
          ({
            _id,
            email,
            status,
            source,
            requestedAt,
            confirmedAt,
            stoppedAt,
          }) => ({
            id: String(_id),
            email,
            status,
            source,
            requestedAt,
            confirmedAt,
            stoppedAt,
          }),
        ),
        total: await subscribers.countDocuments(filter),
        ...page,
      };
    },
  };
}

export async function detachCommunication(
  db: mongo.Db,
  session: mongo.ClientSession,
  userId: mongo.ObjectId,
) {
  let pending = false;
  for (const collection of ["suggestions", "contactMessages"]) {
    const items = db.collection(collection);
    const ids = await items
      .find({ userId }, { session, projection: { _id: 1 } })
      .limit(101)
      .toArray();
    pending ||= ids.length > 100;
    const batch = ids.slice(0, 100).map(({ _id }) => _id);
    if (collection === "suggestions" && batch.length)
      await db.collection("editorialIdeas").updateMany(
        { suggestionId: { $in: batch } },
        {
          $unset: { suggestionId: "" },
          $inc: { version: 1 },
          $currentDate: { updatedAt: true },
        },
        { session },
      );
    await items.deleteMany({ _id: { $in: batch } }, { session });
  }
  return pending;
}
