import type { mongo } from "mongoose";
import { authCollections } from "../auth/store.ts";
import { AccountError } from "../auth/account.ts";

type Id = mongo.ObjectId;
export type Purpose = "ARTICLE" | "AVATAR" | "BRAND";
export type OwnerType =
  "DRAFT" | "REVISION" | "PROFILE" | "SETTINGS" | "SERIES";
export type AssetStatus =
  "PROCESSING" | "READY" | "FAILED" | "DELETING" | "DELETED";
export type Asset = {
  _id: Id;
  uploaderId: Id;
  purpose: Purpose;
  originalName: string;
  status: AssetStatus;
  privateKey: string;
  derivatives: {
    variant: string;
    key: string;
    width?: number;
    height?: number;
    bytes?: number;
  }[];
  publicDerivatives: [];
  mime?: string;
  bytes: number;
  width?: number;
  height?: number;
  checksum?: string;
  defaultAlt: string;
  caption: string;
  lastError?: string;
  processingUntil?: Date;
  sealed?: boolean;
  orphanSince?: Date;
  referenceVersion: number;
  createdAt: Date;
  updatedAt: Date;
};
export const grace = 24 * 60 * 60 * 1000;

export function mediaCollections(db: mongo.Db) {
  return {
    assets: db.collection<Asset>("mediaAssets"),
    references: db.collection<{
      assetId: Id;
      ownerType: OwnerType;
      ownerId: Id;
      fieldKey: string;
    }>("mediaReferences"),
  };
}
export async function migrateMedia(db: mongo.Db) {
  const { assets, references } = mediaCollections(db);
  await Promise.all([
    assets.createIndexes([
      { key: { privateKey: 1 }, unique: true },
      { key: { uploaderId: 1, purpose: 1, status: 1, createdAt: -1 } },
      { key: { status: 1, orphanSince: 1 } },
    ]),
    references.createIndexes([
      {
        key: { assetId: 1, ownerType: 1, ownerId: 1, fieldKey: 1 },
        unique: true,
      },
      { key: { ownerType: 1, ownerId: 1 } },
    ]),
  ]);
}

export async function queueMedia(
  db: mongo.Db,
  assetId: Id,
  runAt: Date,
  session: mongo.ClientSession,
) {
  const now = new Date();
  await authCollections(db).jobs.updateOne(
    { businessKey: "media:" + assetId.toHexString() },
    {
      $set: {
        type: "MEDIA_CLEANUP",
        assetId,
        runAt,
        deliverBy: new Date(runAt.getTime() + 7 * grace),
        state: "READY",
        attempts: 0,
        maxAttempts: 8,
        updatedAt: now,
      },
      $inc: { generation: 1 },
      $setOnInsert: { createdAt: now },
      $unset: {
        claimToken: "",
        leaseUntil: "",
        expiresAt: "",
        completedAt: "",
        lastError: "",
      },
    },
    { session, upsert: true },
  );
}

export async function mediaReferences(
  db: mongo.Db,
  session: mongo.ClientSession,
  ownerType: OwnerType,
  ownerId: Id,
  uploaderId: Id,
  wanted: { assetId: Id; fieldKey: string }[],
  purpose: Purpose,
) {
  const { assets, references } = mediaCollections(db);
  const scope = { ownerType, ownerId };
  const previous = await references.find(scope, { session }).toArray();
  const included = new Set(
    wanted.map((item) => item.assetId.toHexString() + ":" + item.fieldKey),
  );
  const had = new Set(
    previous.map((item) => item.assetId.toHexString() + ":" + item.fieldKey),
  );
  for (const item of wanted) {
    const lock = await assets.updateOne(
      { _id: item.assetId, uploaderId, purpose, status: "READY" },
      { $inc: { referenceVersion: 1 }, $unset: { orphanSince: "" } },
      { session },
    );
    if (!lock.matchedCount)
      throw new AccountError(
        422,
        "MEDIA_UNAVAILABLE",
        "Choose an available image you own.",
      );
    if (!had.has(item.assetId.toHexString() + ":" + item.fieldKey))
      await references.insertOne({ ...scope, ...item }, { session });
  }
  for (const item of previous) {
    if (included.has(item.assetId.toHexString() + ":" + item.fieldKey))
      continue;
    await references.deleteOne({ _id: item._id }, { session });
    const locked = await assets.updateOne(
      { _id: item.assetId, status: "READY" },
      { $inc: { referenceVersion: 1 } },
      { session },
    );
    if (
      locked.matchedCount &&
      !(await references.findOne({ assetId: item.assetId }, { session }))
    ) {
      const now = new Date();
      await assets.updateOne(
        { _id: item.assetId },
        { $set: { orphanSince: now } },
        { session },
      );
      await queueMedia(
        db,
        item.assetId,
        new Date(now.getTime() + grace),
        session,
      );
    }
  }
}

export async function detachReaderMedia(
  db: mongo.Db,
  session: mongo.ClientSession,
  userId: Id,
) {
  await mediaReferences(db, session, "PROFILE", userId, userId, [], "AVATAR");
  // In-flight uploads keep their original processing reconciliation deadline.
  const { assets } = mediaCollections(db);
  for await (const asset of assets.find(
    { uploaderId: userId, purpose: "AVATAR", status: "READY" },
    { session, projection: { _id: 1 } },
  )) {
    if (
      await mediaCollections(db).references.findOne(
        { assetId: asset._id },
        { session },
      )
    )
      continue;
    await assets.updateOne(
      { _id: asset._id, status: "READY" },
      { $set: { status: "DELETING" }, $inc: { referenceVersion: 1 } },
      { session },
    );
    await queueMedia(db, asset._id, new Date(), session);
  }
}
