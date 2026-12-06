import { scheduleInstants } from "@blogsy/shared";
import { mongo } from "mongoose";
import { z } from "zod";
import { AccountError } from "../auth/account.ts";
import { authCollections, type MailJob } from "../auth/store.ts";
import { day } from "../auth/crypto.ts";
import { notify } from "../communication/notifications.ts";
import type { MediaRuntime } from "../media/service.ts";
import { mediaReferences } from "../media/store.ts";
import {
  cancelPublicationJob,
  publication,
  publicationJobKey,
  validatePublication,
} from "./publication.ts";
import { editorialCollections } from "./store.ts";
import { draftVersion, objectId } from "./schema.ts";
import { draftImages, editorial, fingerprint } from "./service.ts";

const generation = z.number().int().nonnegative();
export const scheduleInput = z
  .object({
    expectedDraftVersion: draftVersion,
    expectedScheduleGeneration: generation,
    revisionId: objectId.optional(),
    local: z.string().max(16).optional(),
    timezone: z.string().min(1).max(80),
    runAt: z.iso.datetime().optional(),
    confirm: z.literal(true),
  })
  .strict();
export const scheduleAction = z
  .object({
    expectedGeneration: generation,
    action: z.enum(["RETRY", "PUBLISH_NOW"]),
    confirm: z.literal(true),
  })
  .strict();
const changed = () =>
  new AccountError(
    409,
    "SCHEDULE_CONFLICT",
    "The schedule or draft changed. Reload its saved state.",
  );

export function scheduling(db: mongo.Db, client: mongo.MongoClient) {
  const { articles, revisions, slugs, taxonomy } = editorialCollections(db);
  const { jobs, activity } = authCollections(db);
  return {
    async set(
      id: mongo.ObjectId,
      owner: mongo.ObjectId,
      input: z.output<typeof scheduleInput>,
      session: mongo.ClientSession,
    ) {
      const now = new Date();
      const instants = input.local
        ? scheduleInstants(input.local, input.timezone)
        : [];
      const choice = input.runAt
        ? new Date(input.runAt).toISOString()
        : instants.length === 1
          ? instants[0]
          : undefined;
      let timezoneValid = false;
      try {
        timezoneValid =
          !/^[+-]/.test(input.timezone) &&
          Boolean(
            new Intl.DateTimeFormat("en", {
              timeZone: input.timezone,
            }).resolvedOptions().timeZone,
          );
      } catch {
        // The form uses a single validation message for invalid zones and times.
      }
      if (
        !choice ||
        !timezoneValid ||
        (input.local && !instants.includes(choice)) ||
        new Date(choice) <= now
      )
        throw new AccountError(
          422,
          "INVALID_SCHEDULE_TIME",
          "Choose a future local time and a valid timezone. If the time occurs twice, select an occurrence.",
        );
      const row = await articles.findOne(
        {
          _id: id,
          authorId: owner,
          lifecycle: "ACTIVE",
          draftVersion: input.expectedDraftVersion,
          scheduleGeneration: input.expectedScheduleGeneration,
        },
        { session },
      );
      if (!row) throw changed();
      const saved = input.revisionId
        ? await revisions.findOne(
            { articleId: id, _id: new mongo.ObjectId(input.revisionId) },
            { session },
          )
        : null;
      if (input.revisionId && !saved) throw changed();
      const snapshot = saved?.snapshot ?? row.draft;
      validatePublication(snapshot);
      for (const [kind, ids] of [
        ["categories", [snapshot.categoryId!]],
        ["tags", snapshot.tagIds],
        ["series", snapshot.seriesId ? [snapshot.seriesId] : []],
      ] as const) {
        if (
          ids.length &&
          (await taxonomy(kind).countDocuments(
            { _id: { $in: ids }, active: true },
            { session },
          )) !== ids.length
        )
          throw new AccountError(
            422,
            "PUBLICATION_VALIDATION",
            "Choose active taxonomy entries.",
          );
      }
      const slug = await slugs.findOne({ slug: snapshot.slug }, { session });
      if (!slug?.articleId.equals(id) || slug.kind === "RETIRED")
        throw changed();
      const revisionId = saved?._id ?? new mongo.ObjectId();
      if (!saved) {
        await mediaReferences(
          db,
          session,
          "REVISION",
          revisionId,
          owner,
          draftImages(snapshot),
          "ARTICLE",
        );
        await revisions.insertOne(
          {
            _id: revisionId,
            articleId: id,
            revisionNo: row.nextRevisionNo,
            snapshot,
            fingerprint: fingerprint(snapshot),
            source: "SCHEDULE",
            createdBy: owner,
            createdAt: now,
          },
          { session },
        );
      }
      if (row.schedule) await cancelPublicationJob(db, row, session);
      const runAt = new Date(choice);
      const next = row.scheduleGeneration + 1;
      await jobs.insertOne(
        {
          type: "ARTICLE_PUBLISH",
          articleId: id,
          revisionId,
          businessKey: publicationJobKey(id, next),
          generation: next,
          state: "READY",
          attempts: 0,
          maxAttempts: 5,
          runAt,
          deliverBy: new Date(runAt.getTime() + 7 * day),
          createdAt: now,
          updatedAt: now,
        },
        { session },
      );
      await articles.updateOne(
        { _id: id },
        {
          $set: {
            schedule: {
              revisionId,
              generation: next,
              runAt,
              timezone: input.timezone,
            },
          },
          $inc: { nextRevisionNo: saved ? 0 : 1, scheduleGeneration: 1 },
          $currentDate: { updatedAt: true },
        },
        { session },
      );
      await editorial(db, client, owner).pruneRevisions(id, session);
      await activity.insertOne(
        {
          actorId: owner,
          entityType: "ARTICLE",
          entityId: id,
          action: "ARTICLE_SCHEDULED",
          safeMetadata: {},
          createdAt: now,
        },
        { session },
      );
      return { generation: next, runAt, revisionId: String(revisionId) };
    },
    async control(
      id: mongo.ObjectId,
      owner: mongo.ObjectId,
      input:
        | z.output<typeof scheduleAction>
        | { expectedGeneration: number; action: "CANCEL"; confirm: true },
      session: mongo.ClientSession,
    ) {
      const row = await articles.findOne(
        {
          _id: id,
          authorId: owner,
          lifecycle: "ACTIVE",
          scheduleGeneration: input.expectedGeneration,
        },
        { session },
      );
      if (!row?.schedule) throw changed();
      const now = new Date();
      if (input.action === "CANCEL") {
        await cancelPublicationJob(db, row, session);
        await articles.updateOne(
          { _id: id },
          {
            $unset: { schedule: "" },
            $inc: { scheduleGeneration: 1 },
            $currentDate: { updatedAt: true },
          },
          { session },
        );
      } else {
        const key = publicationJobKey(id, row.scheduleGeneration);
        const updated = await jobs.updateOne(
          {
            businessKey: key,
            state:
              input.action === "RETRY"
                ? "DEAD"
                : { $in: ["READY", "RETRY", "DEAD"] },
          },
          {
            $set: {
              state: "READY",
              runAt: now,
              deliverBy: new Date(now.getTime() + 7 * day),
              updatedAt: now,
              attempts: 0,
            },
            $unset: { lastError: "", completedAt: "", expiresAt: "" },
          },
          { session },
        );
        if (!updated.matchedCount) throw changed();
        await articles.updateOne(
          { _id: id },
          {
            $set: { "schedule.runAt": now },
            $unset: { "schedule.failure": "", "schedule.retryAt": "" },
            $currentDate: { updatedAt: true },
          },
          { session },
        );
      }
      await activity.insertOne(
        {
          actorId: owner,
          entityType: "ARTICLE",
          entityId: id,
          action: "ARTICLE_SCHEDULE_" + input.action,
          safeMetadata: {},
          createdAt: now,
        },
        { session },
      );
      return { changed: true };
    },
  };
}

export async function failScheduledPublication(
  db: mongo.Db,
  client: mongo.MongoClient,
  job: mongo.WithId<MailJob>,
  error: string,
  retry: boolean,
) {
  const { jobs } = authCollections(db);
  const { articles } = editorialCollections(db);
  return client.withSession((session) =>
    session.withTransaction(async () => {
      const now = new Date();
      const pending =
        retry && job.attempts < job.maxAttempts && job.deliverBy > now;
      const retryAt = new Date(
        now.getTime() + 30_000 * 2 ** Math.max(0, job.attempts - 1),
      );
      const held = await jobs.updateOne(
        {
          _id: job._id,
          state: job.state,
          attempts: job.attempts,
          ...(job.claimToken
            ? { claimToken: job.claimToken }
            : {
                claimToken: { $exists: false },
                runAt: job.runAt,
                deliverBy: job.deliverBy,
              }),
        },
        {
          $set: pending
            ? {
                state: "RETRY",
                runAt: retryAt,
                lastError: error,
                updatedAt: now,
              }
            : {
                state: "DEAD",
                lastError: error,
                updatedAt: now,
                completedAt: now,
              },
          $unset: { claimToken: "", leaseUntil: "" },
        },
        { session },
      );
      if (!held.matchedCount) return;
      const row = await articles.findOneAndUpdate(
        {
          _id: job.articleId,
          lifecycle: "ACTIVE",
          scheduleGeneration: job.generation,
          "schedule.revisionId": job.revisionId,
        },
        pending
          ? {
              $set: { "schedule.retryAt": retryAt },
              $currentDate: { updatedAt: true },
            }
          : {
              $set: { "schedule.failure": error },
              $unset: { "schedule.retryAt": "" },
              $currentDate: { updatedAt: true },
            },
        { session },
      );
      if (row && !pending)
        await notify(
          db,
          row.authorId,
          "PUBLICATION_FAILURE",
          row._id,
          session,
          String(job.generation),
        );
    }),
  );
}

export async function publishScheduled(
  db: mongo.Db,
  client: mongo.MongoClient,
  job: mongo.WithId<MailJob>,
  runtime: MediaRuntime,
) {
  if (!job.articleId || !job.revisionId || !job.claimToken) return;
  const row = await editorialCollections(db).articles.findOne({
    _id: job.articleId,
    lifecycle: "ACTIVE",
    scheduleGeneration: job.generation,
    "schedule.revisionId": job.revisionId,
  });
  if (!row) {
    await authCollections(db).jobs.updateOne(
      { _id: job._id, claimToken: job.claimToken },
      {
        $set: {
          state: "CANCELLED",
          expiresAt: new Date(Date.now() + 30 * day),
        },
        $unset: { claimToken: "", leaseUntil: "" },
      },
    );
    return;
  }
  try {
    await publication(
      db,
      client,
      {
        ownerId: row.authorId,
        jobId: job._id,
        generation: job.generation,
        claimToken: job.claimToken,
        revisionId: job.revisionId,
      },
      runtime,
    ).publish(row._id, {
      expectedDraftVersion: 0,
      revisionId: String(job.revisionId),
      requestKey: job.businessKey,
      confirm: true,
    });
  } catch (error) {
    const code =
      error instanceof AccountError ? error.code : "PUBLICATION_TEMPORARY";
    await failScheduledPublication(
      db,
      client,
      job,
      code,
      !(error instanceof AccountError) ||
        error.status >= 500 ||
        code === "PUBLICATION_CONFLICT",
    );
  }
}
