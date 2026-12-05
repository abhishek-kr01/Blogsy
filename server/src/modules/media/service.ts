import { createHash, randomBytes } from "node:crypto";
import { mongo } from "mongoose";
import { AccountError } from "../auth/account.ts";
import type { Current } from "../auth/service.ts";
import { authCollections } from "../auth/store.ts";
import { editorialCollections } from "../editorial/store.ts";
import { prepareImage, type Upload } from "./image.ts";
import {
  grace,
  mediaCollections,
  mediaReferences,
  queueMedia,
  type Asset,
  type AssetStatus,
  type Purpose,
} from "./store.ts";
import { storedLimit, type Storage } from "./storage.ts";

type Id = mongo.ObjectId;
type Tx = mongo.ClientSession;
export const unavailableMedia = () =>
  new AccountError(
    503,
    "MEDIA_UNAVAILABLE",
    "Image storage is not configured or is temporarily unavailable.",
  );
const missing = () =>
  new AccountError(404, "MEDIA_NOT_FOUND", "The image is unavailable.");
const unavailableSession = () =>
  new AccountError(
    401,
    "AUTH_REQUIRED",
    "Sign in again before changing your images.",
  );
const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export type MediaRuntime = {
  storage?: Storage;
  timeout: number;
  concurrency: number;
  shutdown?: AbortSignal;
};
export const providerSignal = (
  runtime: MediaRuntime,
  milliseconds = runtime.timeout,
) => {
  const timer = AbortSignal.timeout(milliseconds);
  return runtime.shutdown ? AbortSignal.any([timer, runtime.shutdown]) : timer;
};

export function mediaCapacity(runtime: MediaRuntime) {
  let active = 0;
  return async <T>(work: () => Promise<T>) => {
    if (!runtime.storage) throw unavailableMedia();
    if (active >= runtime.concurrency)
      throw new AccountError(
        429,
        "MEDIA_BUSY",
        "Image processing is busy. Try again shortly.",
      );
    active++;
    try {
      return await work();
    } finally {
      active--;
    }
  };
}
const summary = (asset: Asset) => ({
  id: asset._id.toHexString(),
  name: asset.originalName,
  purpose: asset.purpose,
  status: asset.status,
  mime: asset.mime,
  bytes: asset.bytes,
  width: asset.width,
  height: asset.height,
  defaultAlt: asset.defaultAlt,
  caption: asset.caption,
  error: asset.lastError,
  variants: asset.derivatives.map(({ variant, width, height }) => ({
    variant,
    width,
    height,
  })),
});

export function mediaService(
  db: mongo.Db,
  client: mongo.MongoClient,
  actor: Current,
  runtime: MediaRuntime,
) {
  const { assets, references } = mediaCollections(db);
  const { users, sessions } = authCollections(db);
  const uploaderId = actor.user._id;
  const transaction = <T>(fn: (session: Tx) => Promise<T>) =>
    client.withSession((session) => session.withTransaction(() => fn(session)));
  async function fence(session: Tx) {
    const user = await users.findOneAndUpdate(
      {
        _id: uploaderId,
        role: actor.user.role,
        status: "ACTIVE",
        emailVerifiedAt: { $type: "date" },
        authVersion: actor.user.authVersion,
        deletedAt: { $exists: false },
        ...(actor.user.role === "ADMIN"
          ? { "mfa.version": actor.user.mfa?.version }
          : {}),
      },
      { $currentDate: { updatedAt: true } },
      { session, returnDocument: "after" },
    );
    if (!user) throw unavailableSession();
    const valid = await sessions.updateOne(
      {
        _id: actor.session._id,
        userId: uploaderId,
        authVersion: actor.user.authVersion,
        assurance: actor.session.assurance,
        revokedAt: { $exists: false },
        $expr: {
          $and: [
            { $gt: ["$idleExpiresAt", "$$NOW"] },
            { $gt: ["$absoluteExpiresAt", "$$NOW"] },
          ],
        },
      },
      { $currentDate: { updatedAt: true } },
      { session },
    );
    if (!valid.matchedCount) throw unavailableSession();
    return user;
  }

  return {
    async list(query: {
      q: string;
      status?: AssetStatus;
      purpose?: Purpose;
      page: number;
      limit: number;
    }) {
      const filter = {
        uploaderId,
        purpose: query.purpose ?? { $in: ["ARTICLE", "BRAND"] as Purpose[] },
        status: query.status ?? { $ne: "DELETED" as const },
        ...(query.q
          ? { originalName: new RegExp(escapeRegex(query.q), "i") }
          : {}),
      };
      const [total, rows] = await Promise.all([
        assets.countDocuments(filter),
        assets
          .find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .skip((query.page - 1) * query.limit)
          .limit(query.limit)
          .toArray(),
      ]);
      const usages = await references
        .aggregate<{ _id: Id; types: string[]; count: number }>([
          { $match: { assetId: { $in: rows.map((row) => row._id) } } },
          {
            $group: {
              _id: "$assetId",
              types: { $addToSet: "$ownerType" },
              count: { $sum: 1 },
            },
          },
        ])
        .toArray();
      const usage = new Map(
        usages.map((item) => [
          item._id.toHexString(),
          { types: item.types, count: item.count },
        ]),
      );
      return {
        total,
        page: query.page,
        limit: query.limit,
        available: !!runtime.storage,
        items: rows.map((row) => ({
          ...summary(row),
          usage: usage.get(row._id.toHexString()) ?? { types: [], count: 0 },
        })),
      };
    },
    async upload(input: Upload, purpose: Purpose) {
      const storage = runtime.storage;
      if (!storage) throw unavailableMedia();
      const avatar = purpose === "AVATAR";
      const image = await prepareImage(input, avatar);
      if (image.original.length > storedLimit)
        throw new AccountError(
          422,
          "IMAGE_TOO_LARGE",
          "The cleaned source image exceeds the storage limit.",
        );
      const _id = new mongo.ObjectId();
      const prefix = "private/" + randomBytes(24).toString("hex") + "/";
      const now = new Date();
      const processingUntil = new Date(now.getTime() + 180_000);
      const row: Asset = {
        _id,
        uploaderId,
        purpose,
        originalName: input.name,
        status: "PROCESSING",
        privateKey: prefix + "source",
        derivatives: image.widths.map((width) => ({
          variant: avatar ? "avatar" : String(width),
          key: prefix + "w" + width,
        })),
        publicDerivatives: [],
        bytes: input.bytes.length,
        mime: image.mime,
        width: image.width,
        height: image.height,
        checksum: createHash("sha256").update(image.original).digest("hex"),
        defaultAlt: "",
        caption: "",
        referenceVersion: 0,
        processingUntil,
        createdAt: now,
        updatedAt: now,
      };
      await transaction(async (session) => {
        await fence(session);
        await assets.insertOne(row, { session });
        await queueMedia(db, _id, processingUntil, session);
      });
      const signal = () => {
        const remaining = processingUntil.getTime() - Date.now();
        if (remaining <= 0) throw unavailableMedia();
        return providerSignal(runtime, Math.min(runtime.timeout, remaining));
      };
      try {
        await storage.put(
          row.privateKey,
          image.original,
          image.sourceMime,
          signal(),
        );
        for (const [index, variant] of row.derivatives.entries()) {
          const derivative = await image.derivative(image.widths[index]!);
          variant.width = derivative.width;
          variant.height = derivative.height;
          variant.bytes = derivative.data.length;
          await storage.put(
            variant.key,
            derivative.data,
            "image/webp",
            signal(),
          );
        }
        return await transaction(async (session) => {
          await fence(session);
          const saved = await assets.findOneAndUpdate(
            {
              _id,
              status: "PROCESSING",
              $expr: { $gt: ["$processingUntil", "$$NOW"] },
            },
            {
              $set: {
                status: "READY",
                derivatives: row.derivatives,
                orphanSince: new Date(),
              },
              $unset: { processingUntil: "" },
              $currentDate: { updatedAt: true },
            },
            { session, returnDocument: "after" },
          );
          if (!saved) throw unavailableMedia();
          if (avatar) {
            await mediaReferences(
              db,
              session,
              "PROFILE",
              uploaderId,
              uploaderId,
              [{ assetId: _id, fieldKey: "avatar" }],
              "AVATAR",
            );
            await users.updateOne(
              { _id: uploaderId },
              {
                $set: { avatarAssetId: _id },
                $currentDate: { updatedAt: true },
              },
              { session },
            );
          }
          await queueMedia(db, _id, new Date(Date.now() + grace), session);
          return summary(saved);
        });
      } catch (cause) {
        await assets.updateOne(
          { _id, status: "PROCESSING" },
          {
            $set: {
              status: "FAILED",
              lastError:
                "Image storage or processing could not be completed. Upload the image again.",
            },
            $currentDate: { updatedAt: true },
          },
        );
        if (cause instanceof AccountError) throw cause;
        throw unavailableMedia();
      }
    },
    async metadata(id: Id, input: { defaultAlt: string; caption: string }) {
      const updated = await assets.findOneAndUpdate(
        {
          _id: id,
          uploaderId,
          purpose: { $in: ["ARTICLE", "BRAND"] },
          status: "READY",
        },
        { $set: input, $currentDate: { updatedAt: true } },
        { returnDocument: "after" },
      );
      if (!updated) throw missing();
      return summary(updated);
    },
    async remove(id: Id) {
      if (!runtime.storage) throw unavailableMedia();
      await transaction(async (session) => {
        const picked = await assets.findOneAndUpdate(
          {
            _id: id,
            uploaderId,
            purpose: { $in: ["ARTICLE", "BRAND"] },
            status: { $in: ["READY", "FAILED"] },
          },
          {
            $set: { status: "DELETING" },
            $inc: { referenceVersion: 1 },
            $currentDate: { updatedAt: true },
          },
          { session, returnDocument: "before" },
        );
        if (!picked) throw missing();
        const use = await references
          .find({ assetId: id }, { session })
          .limit(12)
          .toArray();
        if (use.length) {
          const draftIds = use
            .filter((ref) => ref.ownerType === "DRAFT")
            .map((ref) => ref.ownerId);
          const revisionIds = use
            .filter((ref) => ref.ownerType === "REVISION")
            .map((ref) => ref.ownerId);
          const { articles, revisions } = editorialCollections(db);
          const linked = await revisions
            .find(
              { _id: { $in: revisionIds } },
              { session, projection: { articleId: 1 } },
            )
            .toArray();
          const owned = await articles
            .find(
              {
                _id: {
                  $in: [
                    ...draftIds,
                    ...linked.map((revision) => revision.articleId),
                  ],
                },
                authorId: uploaderId,
              },
              { session, projection: { _id: 1 } },
            )
            .toArray();
          const locations = [
            ...new Set(use.map((ref) => ref.ownerType.toLowerCase())),
          ];
          throw new AccountError(
            409,
            "MEDIA_REFERENCED",
            "This image is in use by: " +
              locations.join(", ") +
              (owned.length
                ? ". Referencing article IDs: " +
                  owned.map((article) => article._id.toHexString()).join(", ")
                : "") +
              ".",
          );
        }
        // Failed PUTs can finish after a response timeout. Respect the original reconciliation deadline.
        await queueMedia(
          db,
          id,
          new Date(
            Math.max(Date.now(), picked.processingUntil?.getTime() ?? 0),
          ),
          session,
        );
      });
    },
    async removeAvatar() {
      await transaction(async (session) => {
        await fence(session);
        await mediaReferences(
          db,
          session,
          "PROFILE",
          uploaderId,
          uploaderId,
          [],
          "AVATAR",
        );
        await users.updateOne(
          { _id: uploaderId },
          { $unset: { avatarAssetId: "" }, $currentDate: { updatedAt: true } },
          { session },
        );
      });
    },
    async bytes(id: Id, variant: string, avatar: boolean) {
      if (!runtime.storage) throw unavailableMedia();
      const asset = await assets.findOne({
        _id: id,
        uploaderId,
        status: "READY",
        purpose: avatar ? "AVATAR" : { $in: ["ARTICLE", "BRAND"] },
      });
      if (
        !asset ||
        (avatar &&
          !(await users.findOne(
            {
              _id: uploaderId,
              avatarAssetId: id,
              status: "ACTIVE",
              role: "READER",
              deletedAt: { $exists: false },
            },
            { projection: { _id: 1 } },
          )))
      )
        throw missing();
      const selected =
        variant === "default"
          ? asset.derivatives.at(-1)
          : asset.derivatives.find((item) => item.variant === variant);
      if (!selected) throw missing();
      try {
        return await runtime.storage.get(
          selected.key,
          providerSignal(runtime),
          selected.bytes,
        );
      } catch {
        throw unavailableMedia();
      }
    },
  };
}
