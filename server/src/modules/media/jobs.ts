import type { mongo } from "mongoose";
import { authCollections, type MailJob } from "../auth/store.ts";
import { grace, mediaCollections, queueMedia } from "./store.ts";
import { providerSignal, type MediaRuntime } from "./service.ts";

export async function cleanupMedia(
  db: mongo.Db,
  client: mongo.MongoClient,
  job: mongo.WithId<MailJob>,
  runtime: MediaRuntime,
) {
  if (!job.assetId || !runtime.storage) return;
  const { jobs } = authCollections(db);
  const { assets, references } = mediaCollections(db);
  const _id = job.assetId;
  const held = {
    _id: job._id,
    state: "RUNNING" as const,
    claimToken: job.claimToken,
    generation: job.generation,
    $expr: { $gt: ["$leaseUntil", "$$NOW"] },
  };
  const storage = runtime.storage;
  const transaction = <T>(fn: (session: mongo.ClientSession) => Promise<T>) =>
    client.withSession((session) => session.withTransaction(() => fn(session)));
  try {
    const selected = await transaction(async (session) => {
      const lease = await jobs.updateOne(
        held,
        { $currentDate: { updatedAt: true } },
        { session },
      );
      if (!lease.matchedCount) return null;
      const asset = await assets.findOne({ _id }, { session });
      if (!asset || asset.status === "DELETED") return null;
      if (asset.status === "READY") {
        const since = asset.orphanSince?.getTime();
        if (!since || (await references.findOne({ assetId: _id }, { session })))
          return null;
        if (since + grace > Date.now()) {
          await queueMedia(db, _id, new Date(since + grace), session);
          return null;
        }
      }
      const status: "FAILED" | "DELETING" =
        asset.status === "PROCESSING" || asset.status === "FAILED"
          ? "FAILED"
          : "DELETING";
      await assets.updateOne(
        { _id, status: asset.status },
        {
          $set: {
            status,
            ...(status === "FAILED"
              ? {
                  lastError:
                    "Processing was interrupted. Upload the image again.",
                }
              : {}),
          },
          $inc: { referenceVersion: 1 },
          $currentDate: { updatedAt: true },
        },
        { session },
      );
      return { asset, status };
    });
    if (selected) {
      const signal = providerSignal(
        runtime,
        Math.min(runtime.timeout * 4, 45_000),
      );
      for (const key of [
        selected.asset.privateKey,
        ...selected.asset.derivatives.map((item) => item.key),
      ]) {
        if (!(await jobs.findOne(held, { projection: { _id: 1 } }))) return;
        if (selected.asset.processingUntil || selected.asset.sealed)
          await storage.seal(key, signal);
        else await storage.remove(key, signal);
      }
    }
    await transaction(async (session) => {
      const finished = await jobs.updateOne(
        held,
        {
          $set: {
            state: "SUCCEEDED",
            completedAt: new Date(),
            expiresAt: new Date(Date.now() + 30 * grace),
          },
          $unset: {
            claimToken: "",
            leaseUntil: "",
            assetId: "",
            lastError: "",
          },
        },
        { session },
      );
      if (finished.matchedCount && selected)
        await assets.updateOne(
          { _id, status: selected.status },
          {
            $set: {
              status: selected.status === "DELETING" ? "DELETED" : "FAILED",
              ...(selected.asset.purpose === "AVATAR"
                ? { originalName: "Avatar", defaultAlt: "", caption: "" }
                : {}),
              ...(selected.asset.processingUntil || selected.asset.sealed
                ? { sealed: true }
                : {}),
            },
            $unset: {
              orphanSince: "",
              processingUntil: "",
              ...(selected.asset.purpose === "AVATAR" ? { checksum: "" } : {}),
            },
            $currentDate: { updatedAt: true },
          },
          { session },
        );
    });
  } catch {
    await jobs.updateOne(held, {
      $set: {
        state: "RETRY",
        runAt: new Date(Date.now() + 30_000 * 2 ** (job.attempts - 1)),
        lastError: "MEDIA_CLEANUP_RETRY",
      },
      $unset: { claimToken: "", leaseUntil: "" },
    });
  }
}
