import { randomBytes, randomUUID } from "node:crypto";
import { mongo } from "mongoose";
import { generate } from "otplib";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import {
  migrateMetrics,
  recordView,
} from "../../src/modules/administration/metrics.ts";
import { administrator } from "../../src/modules/auth/admin.ts";
import { digest } from "../../src/modules/auth/crypto.ts";
import { authRouter } from "../../src/modules/auth/http.ts";
import { processAuthMail } from "../../src/modules/auth/mail.ts";
import { provisionOwner } from "../../src/modules/auth/owner.ts";
import { createAuthService } from "../../src/modules/auth/service.ts";
import { loadAuthSettings } from "../../src/modules/auth/settings.ts";
import { authCollections, migrateAuth } from "../../src/modules/auth/store.ts";
import { editorial } from "../../src/modules/editorial/service.ts";
import { purgeTrashedArticle } from "../../src/modules/editorial/lifecycle.ts";
import {
  failScheduledPublication,
  publishScheduled,
} from "../../src/modules/editorial/scheduling.ts";
import { publicEditorial } from "../../src/modules/editorial/public.ts";
import {
  mediaCollections,
  migrateMedia,
} from "../../src/modules/media/store.ts";
import {
  communityCollections,
  migrateCommunity,
} from "../../src/modules/community/store.ts";
import { migrateCommunication } from "../../src/modules/communication/store.ts";
import type { WritingProvider } from "../../src/modules/editorial/writing.ts";
import {
  editorialCollections,
  migrateEditorial,
} from "../../src/modules/editorial/store.ts";

const origin = "https://blogsy.example.test";
const dbName = "blogsy_v2_test_editorial_" + randomBytes(5).toString("hex");
const password = randomBytes(18).toString("base64url");
const email = "editorial-owner@example.test";
const settings = loadAuthSettings(
  { AUTH_TOTP_ENCRYPTION_KEY: randomBytes(32).toString("hex") },
  false,
);
let db: mongo.Db;
let client: mongo.MongoClient;
let owner: mongo.ObjectId;
let app: ReturnType<typeof createApp>;
let session: string;
let reader: string;
let restricted: string;
let ownerSecret: string;
let providerOutput = '{"items":["A useful title"]}';
let inputSent = "";
const writing: WritingProvider = {
  limit: 2,
  timeout: 1000,
  async generate({ prompt }) {
    inputSent = prompt;
    return providerOutput;
  },
};

function cookies(response: request.Response) {
  const value: unknown = response.headers["set-cookie"];
  return Array.isArray(value)
    ? (value as string[])
        .filter((item) => !item.includes("1970"))
        .map((item) => item.split(";")[0]!)
    : [];
}
const signed = (raw: string) => "__Host-blogsy_session=" + raw;
async function send(
  method: "post" | "patch" | "delete",
  path: string,
  body: object,
  identity = session,
  ifMatch?: number,
) {
  const csrf = await request(app)
    .get("/api/v1/auth/csrf")
    .set("Cookie", identity);
  const api = request(app);
  return api[method]("/api/v1" + path)
    .set({
      Origin: origin,
      ...(ifMatch !== undefined
        ? {
            "If-Match":
              String.fromCharCode(34) + ifMatch + String.fromCharCode(34),
          }
        : {}),
      "X-CSRF-Token": csrf.body.data.token,
      Cookie: [identity, ...cookies(csrf)].filter(Boolean).join("; "),
    })
    .send(body);
}

beforeAll(async () => {
  const uri = process.env.BLOGSY_TEST_MONGODB_URI;
  if (
    !uri ||
    !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/blogsy_v2_test\?replicaSet=[\w-]+$/.test(
      uri,
    )
  )
    throw new Error("Use an isolated loopback MongoDB replica set.");
  client = new mongo.MongoClient(uri, { serverSelectionTimeoutMS: 4000 });
  db = client.db(dbName);
  expect((await db.command({ hello: 1 })).setName).toEqual(expect.any(String));
  await migrateAuth(db);
  await migrateEditorial(db);
  await migrateEditorial(db);
  await migrateMedia(db);
  await migrateCommunity(db);
  await migrateCommunication(db);
  await migrateMetrics(db);
  owner = await provisionOwner(db, client, settings, { email, password });
  const admin = administrator(db, client, settings);
  const challenge = (await admin.password(email, password))!;
  const setup = await admin.enroll(challenge);
  ownerSecret = setup.secret;
  const login = await admin.verify(challenge, "enroll", {
    code: await generate({
      secret: setup.secret,
      epoch: Math.floor(Date.now() / 1000) - 30,
    }),
  });
  session = signed(login.raw);
  const pending = (await admin.password(email, password))!;
  restricted =
    "__Host-blogsy_mfa=" +
    pending.raw +
    "; __Host-blogsy_mfa_browser=" +
    pending.browser;
  const auth = createAuthService(db, client, settings);
  const address = "editorial-reader@example.test";
  await auth.register({ email: address, password, displayName: "Reader" });
  const verified = (await authCollections(db).users.findOneAndUpdate(
    { emailNormalized: address },
    { $set: { emailVerifiedAt: new Date() } },
    { returnDocument: "after" },
  ))!;
  reader = signed((await auth.establish(verified))!);
  app = createApp({
    logger: pino({ level: "silent" }),
    isReady: async () => true,
    auth: authRouter({
      database: async () => ({ db, client }),
      origin,
      settings,
      secure: true,
      writingProvider: writing,
    }),
    render: (_request, response) => {
      response.sendStatus(404);
    },
  });
}, 15_000);
afterAll(async () => {
  try {
    if (db?.databaseName === dbName) await db.dropDatabase();
  } finally {
    await client?.close();
  }
});
const api = "/admin/articles";
async function newDraft() {
  const created = await send("post", api, {});
  expect(created.status).toBe(201);
  return created.body.data as Awaited<
    ReturnType<ReturnType<typeof editorial>["create"]>
  >;
}
const update = (
  row: Awaited<ReturnType<typeof newDraft>>,
  patch: Partial<typeof row.draft>,
) =>
  send("patch", api + "/" + row.id, {
    expectedDraftVersion: row.draftVersion,
    draft: { ...row.draft, ...patch },
  });
const tax = (name: string, slug: string) => ({
  name,
  slug,
  description: "",
  active: true,
});

it("enforces owner MFA and CSRF and never exposes drafts through public routes", async () => {
  for (const identity of ["", reader, restricted]) {
    expect(
      (
        await request(app)
          .get("/api/v1" + api)
          .set("Cookie", identity)
      ).status,
    ).toBe(401);
    expect((await send("post", api, {}, identity)).status).toBe(401);
  }
  expect(
    (
      await request(app)
        .post("/api/v1" + api)
        .set({ Cookie: session, Origin: origin })
        .send({})
    ).status,
  ).toBe(403);
  expect(
    (
      await send("post", api, {
        authorId: owner.toHexString(),
        lifecycle: "ARCHIVED",
      })
    ).status,
  ).toBe(422);
  const row = await newDraft();
  const response = await request(app)
    .get("/api/v1" + api + "/" + row.id)
    .set("Cookie", session);
  expect(response.status).toBe(200);
  expect(response.headers["cache-control"]).toContain("no-store");
  expect((await request(app).get("/articles/" + row.draft.slug)).status).toBe(
    404,
  );
  const { sessions } = authCollections(db);
  const raw = await createAuthService(db, client, settings).transaction(
    async (tx) =>
      createAuthService(db, client, settings).issueSession(
        (await authCollections(db).users.findOne(
          { _id: owner },
          { session: tx },
        ))!,
        tx,
      ),
  );
  const fixtureSession = { tokenDigest: digest(raw) };
  for (const invalid of [
    { assurance: "PASSWORD" as const },
    { idleExpiresAt: new Date(0) },
    { enrollmentVersion: -1 },
    { authVersion: -1 },
  ]) {
    const original = (await sessions.findOne(fixtureSession))!;
    await sessions.updateOne(fixtureSession, { $set: invalid });
    expect(
      (
        await request(app)
          .get("/api/v1" + api)
          .set("Cookie", signed(raw))
      ).status,
    ).toBe(401);
    await sessions.replaceOne(fixtureSession, original);
  }
  await createAuthService(db, client, settings).revoke(raw);
  expect(
    (
      await request(app)
        .get("/api/v1" + api)
        .set("Cookie", signed(raw))
    ).status,
  ).toBe(401);
  expect(
    await sessions.countDocuments({
      userId: owner,
      revokedAt: { $exists: true },
    }),
  ).toBeGreaterThan(0);
});

it("persists safe metadata, fences concurrent updates and duplicates as private independent drafts", async () => {
  const row = await newDraft();
  const responses = await Promise.all([
    update(row, { title: "Draft A" }),
    update(row, { title: "Draft B" }),
  ]);
  expect(responses.map((x) => x.status).sort()).toEqual([200, 409]);
  const saved = responses.find((x) => x.status === 200)!.body
    .data as typeof row;
  const article = await update(saved, {
    subtitle: "Private subtitle",
    editorJson: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Private body" }],
        },
      ],
    },
  });
  expect(article.status).toBe(200);
  const copy = await send("post", api + "/" + row.id + "/duplicate", {});
  expect(copy.status).toBe(201);
  expect(copy.body.data.draftVersion).toBe(1);
  expect(copy.body.data.draft.subtitle).toBe("Private subtitle");
  expect(copy.body.data.draft.slug).not.toBe(row.draft.slug);
  const persisted = await editorialCollections(db).articles.findOne({
    _id: new mongo.ObjectId(copy.body.data.id),
  });
  expect(persisted?.liveRevisionId ?? null).toBeNull();
  expect(persisted?.draft.sanitizedHtml).toBe("<p>Private body</p>");
  const list = await request(app)
    .get("/api/v1" + api + "?q=Draft&status=draft&sort=title&limit=1")
    .set("Cookie", session);
  expect(list.status).toBe(200);
  expect(list.body.data.items).toHaveLength(1);
  expect(list.body.data.items[0].draft).toBeUndefined();
  expect((await update(saved, { title: "Stale" })).status).toBe(409);
  expect(
    (
      await send("patch", api + "/" + row.id, {
        expectedDraftVersion: 3,
        draft: { ...row.draft, coverAssetId: owner.toHexString() },
      })
    ).status,
  ).toBe(422);
});

it("rejects malformed and oversized documents and conflicting reservations", async () => {
  const rows = await Promise.all([newDraft(), newDraft()]);
  const dupe = await Promise.all(
    rows.map((row) => update(row, { slug: "unique-editorial-slug" })),
  );
  expect(dupe.map((x) => x.status).sort()).toEqual([200, 409]);
  const row = await newDraft();
  const invalid = await update(row, {
    editorJson: {
      type: "doc",
      content: [{ type: "image", attrs: { src: "https://example.test" } }],
    },
  });
  expect(invalid.status).toBe(422);
  const large = await update(row, {
    editorJson: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "x".repeat(660_000) }],
        },
      ],
    },
  });
  expect(large.status).toBe(413);
});

it("locks taxonomy by reference, prevents duplicates and fences deletion against association writes", async () => {
  for (const kind of ["categories", "tags", "series"]) {
    const path = "/admin/" + kind;
    const entry = await send(
      "post",
      path,
      tax(kind + " original", "editorial-taxonomy"),
    );
    expect(entry.status).toBe(201);
    expect(
      (await send("post", path, tax(kind + " other", "editorial-taxonomy")))
        .status,
    ).toBe(409);
    if (kind !== "series")
      expect(
        (
          await send(
            "post",
            path,
            tax(kind.toUpperCase() + " ORIGINAL", "alternate"),
          )
        ).status,
      ).toBe(409);
    const list = await request(app)
      .get("/api/v1" + path + "?q=original")
      .set("Cookie", session);
    expect(list.body.data.total).toBe(1);
    expect(
      (
        await send(
          "patch",
          path + "/" + entry.body.data.id,
          tax(kind + " revised", "editorial-taxonomy"),
        )
      ).status,
    ).toBe(200);
  }
  const id = (
    await send(
      "post",
      "/admin/categories",
      tax("Race category", "race-category"),
    )
  ).body.data.id as string;
  const row = await newDraft();
  const [written, deleted] = await Promise.all([
    update(row, { categoryId: id }),
    send("delete", "/admin/categories/" + id, {}),
  ]);
  expect(
    (written.status === 200 && deleted.status === 409) ||
      (written.status === 422 && deleted.status === 204),
  ).toBe(true);
  const tag = (
    await send("post", "/admin/tags", tax("Protected topic", "protected-topic"))
  ).body.data.id as string;
  const tagged = await newDraft();
  expect((await update(tagged, { tagIds: [tag, tag] })).status).toBe(422);
  const saved = await update(tagged, { tagIds: [tag] });
  expect(saved.status).toBe(200);
  expect(
    (
      await send("post", api + "/" + tagged.id + "/checkpoint", {
        expectedDraftVersion: 2,
      })
    ).status,
  ).toBe(201);
  expect((await update(saved.body.data, { tagIds: [] })).status).toBe(200);
  expect((await send("delete", "/admin/tags/" + tag, {})).status).toBe(409);
  expect(
    (
      await send("patch", api + "/" + row.id, {
        expectedDraftVersion: 1,
        draft: { ...row.draft, seriesId: [id, id] },
      })
    ).status,
  ).toBe(422);
});

it("creates immutable material checkpoints once and protects referenced revisions during retention", async () => {
  const service = editorial(db, client, owner);
  let row = await service.create();
  row = await service.update(new mongo.ObjectId(row.id), 1, {
    ...row.draft,
    title: "First version",
  });
  const id = new mongo.ObjectId(row.id);
  const calls = await Promise.all([
    send("post", api + "/" + row.id + "/checkpoint", {
      expectedDraftVersion: 2,
    }),
    send("post", api + "/" + row.id + "/checkpoint", {
      expectedDraftVersion: 2,
    }),
  ]);
  expect(calls.map((call) => call.status).sort()).toEqual([200, 201]);
  const store = editorialCollections(db);
  const first = (await store.revisions.findOne({
    articleId: id,
    revisionNo: 1,
  }))!;
  row = await service.update(id, row.draftVersion, {
    ...row.draft,
    title: "Second version",
  });
  await service.checkpoint(id, row.draftVersion);
  const second = (await store.revisions.findOne({
    articleId: id,
    revisionNo: 2,
  }))!;
  row = await service.update(id, row.draftVersion, {
    ...row.draft,
    title: "Protected operation",
  });
  await service.checkpoint(id, row.draftVersion);
  await store.revisions.updateOne(
    { articleId: id, revisionNo: 3 },
    { $set: { retained: true } },
  );
  await store.articles.updateOne(
    { _id: id },
    {
      $set: {
        liveRevisionId: first._id,
        schedule: { revisionId: second._id, generation: 1 },
      },
    },
  );
  for (let index = 0; index < 52; index++) {
    row = await service.update(id, row.draftVersion, {
      ...row.draft,
      title: "Version " + index,
    });
    await service.checkpoint(id, row.draftVersion);
  }
  expect(await store.revisions.countDocuments({ articleId: id })).toBe(53);
  expect(
    (await store.revisions.findOne({ _id: first._id }))?.snapshot.title,
  ).toBe("First version");
  expect(
    (await store.revisions.findOne({ _id: second._id }))?.snapshot.title,
  ).toBe("Second version");
  expect(
    (await store.revisions.findOne({ articleId: id, revisionNo: 3 }))?.snapshot
      .title,
  ).toBe("Protected operation");
  expect(
    await store.revisions.countDocuments({ articleId: id, revisionNo: 4 }),
  ).toBe(0);
}, 20_000);

it("publishes only the current scheduled snapshot, keeps live content during retry, and restores revisions privately", async () => {
  const created = await newDraft();
  const category = await send(
    "post",
    "/admin/categories",
    tax("Scheduling", "scheduling"),
  );
  expect(category.status).toBe(201);
  const path = api + "/" + created.id;
  const id = new mongo.ObjectId(created.id);
  const { articles, revisions } = editorialCollections(db);
  const { jobs } = authCollections(db);
  const live = await update(created, {
    categoryId: category.body.data.id,
    title: "Current live article",
    editorJson: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "The initial live copy." }],
        },
      ],
    },
  });
  expect(live.status).toBe(200);
  const saved = live.body.data as typeof created;
  const published = await send("post", path + "/publish", {
    expectedDraftVersion: saved.draftVersion,
    requestKey: randomUUID(),
    confirm: true,
  });
  expect(published.status).toBe(200);
  const oldRevision = published.body.data.revisionId as string;
  const nextDraft = (await update(saved, { title: "Scheduled copy" })).body
    .data as typeof created;
  const local = new Date(Date.now() + 3_600_000).toISOString().slice(0, 16);
  const input = {
    local,
    timezone: "UTC",
    expectedScheduleGeneration: published.body.data.generation,
    expectedDraftVersion: nextDraft.draftVersion,
    confirm: true,
  };
  const attempts = await Promise.all([
    send("post", path + "/schedule", input),
    send("post", path + "/schedule", input),
  ]);
  expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409]);
  const first = attempts.find(({ status }) => status === 200)!.body.data;
  const rescheduled = await send("post", path + "/schedule", {
    ...input,
    expectedScheduleGeneration: first.generation,
    revisionId: first.revisionId,
  });
  expect(rescheduled.status).toBe(200);
  expect(
    (
      await jobs.findOne({
        businessKey: "publish:" + id + ":" + first.generation,
      })
    )?.state,
  ).toBe("CANCELLED");
  const scheduled = rescheduled.body.data;
  const edited = (
    await update(nextDraft, { title: "Unscheduled working copy" })
  ).body.data as typeof created;
  await articles.updateOne({ _id: id }, { $unset: { draftFingerprint: "" } });
  const filtered = await request(app)
    .get("/api/v1" + api + "?status=scheduled")
    .set("Cookie", session);
  expect(
    filtered.body.data.items.find(
      (row: typeof created) => row.id === created.id,
    ),
  ).toMatchObject({
    live: { slug: saved.draft.slug, hasUnpublishedChanges: true },
    schedule: { revisionId: scheduled.revisionId },
  });
  const cancel = await send(
    "delete",
    path + "/schedule",
    {},
    session,
    first.generation,
  );
  expect(cancel.status).toBe(409);
  expect(
    (
      await send("post", path + "/schedule/action", {
        action: "PUBLISH_NOW",
        expectedGeneration: scheduled.generation,
        confirm: true,
      })
    ).status,
  ).toBe(200);
  const currentJob = {
    businessKey: "publish:" + id + ":" + scheduled.generation,
  };
  const held = await jobs.findOneAndUpdate(
    currentJob,
    {
      $set: {
        claimToken: "fixture-worker",
        state: "RUNNING",
        attempts: 1,
        leaseUntil: new Date(0),
      },
    },
    { returnDocument: "after" },
  );
  await failScheduledPublication(db, client, held!, "PUBLICATION_MEDIA", true);
  expect((await jobs.findOne(currentJob))?.state).toBe("RETRY");
  expect(
    (await publicEditorial(db).resolve(saved.draft.slug))?.row.liveSummary
      ?.title,
  ).toBe("Current live article");
  const tick = () =>
    processAuthMail(
      db,
      settings,
      origin,
      async () => ({ state: "SUCCEEDED" }),
      client,
    );
  await jobs.updateOne(currentJob, {
    $set: {
      state: "RUNNING",
      attempts: 5,
      leaseUntil: new Date(0),
      claimToken: "last-expired-claim",
    },
  });
  await tick();
  expect((await jobs.findOne(currentJob))?.state).toBe("DEAD");
  expect((await articles.findOne({ _id: id }))?.schedule?.failure).toBe(
    "PUBLICATION_ATTEMPTS_EXHAUSTED",
  );
  expect(
    (
      await send("post", path + "/schedule/action", {
        action: "RETRY",
        expectedGeneration: scheduled.generation,
        confirm: true,
      })
    ).status,
  ).toBe(200);
  for (let index = 0; index < 5; index++) await Promise.all([tick(), tick()]);
  expect((await jobs.findOne(currentJob))?.state).toBe("SUCCEEDED");
  // A stale lease holder can no longer finalize or republish.
  await publishScheduled(db, client, held!, { timeout: 1000, concurrency: 1 });
  expect(
    (await publicEditorial(db).resolve(saved.draft.slug))?.row.liveSummary
      ?.title,
  ).toBe("Scheduled copy");
  expect(await revisions.countDocuments({ articleId: id })).toBe(2);
  expect((await articles.findOne({ _id: id }))?.draft.title).toBe(
    "Unscheduled working copy",
  );
  const listed = await request(app)
    .get("/api/v1" + path + "/revisions")
    .set("Cookie", session);
  expect(listed.body.data.items[0]).toMatchObject({
    id: scheduled.revisionId,
    live: true,
  });
  const revisionUrl = "/api/v1" + path + "/revisions/" + oldRevision;
  expect(
    (await request(app).get(revisionUrl).set("Cookie", reader)).status,
  ).toBe(401);
  expect(
    (await request(app).get(revisionUrl).set("Cookie", session)).body.data
      .title,
  ).toBe("Current live article");
  const restore = await send(
    "post",
    path + "/revisions/" + oldRevision + "/restore",
    {
      expectedDraftVersion: edited.draftVersion,
      confirm: true,
    },
  );
  expect(restore.status).toBe(200);
  expect(restore.body.data.draft.title).toBe("Current live article");
  expect(
    await revisions.findOne({
      articleId: id,
      "snapshot.title": "Unscheduled working copy",
    }),
  ).toBeTruthy();
  expect(
    (await publicEditorial(db).resolve(saved.draft.slug))?.row.liveSummary
      ?.title,
  ).toBe("Scheduled copy");
  const newSchedule = await send("post", path + "/schedule", {
    ...input,
    expectedDraftVersion: restore.body.data.draftVersion,
    expectedScheduleGeneration: restore.body.data.generation,
  });
  expect(newSchedule.status).toBe(200);
  expect(
    (
      await send(
        "delete",
        path + "/schedule",
        {},
        session,
        newSchedule.body.data.generation,
      )
    ).status,
  ).toBe(204);
  expect((await articles.findOne({ _id: id }))?.schedule).toBeUndefined();
}, 20_000);

it("archives, restores privately, retains trash for 30 days and purges dependencies only after a valid request or expiry", async () => {
  const created = await newDraft();
  const id = new mongo.ObjectId(created.id);
  const path = api + "/" + created.id;
  const { articles, revisions, slugs } = editorialCollections(db);
  const { comments, reactions, bookmarks, history } = communityCollections(db);
  await send("post", path + "/checkpoint", { expectedDraftVersion: 1 });
  const { assets, references } = mediaCollections(db);
  const snapshot = (await revisions.findOne({ articleId: id }))!;
  const otherOwner = new mongo.ObjectId();
  const fixtureAsset = (key: string) => ({
    _id: new mongo.ObjectId(),
    uploaderId: owner,
    purpose: "ARTICLE" as const,
    originalName: key + ".webp",
    status: "READY" as const,
    privateKey: key,
    derivatives: [],
    publicDerivatives: [] as [],
    bytes: 10,
    defaultAlt: "",
    caption: "",
    referenceVersion: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const privateAsset = (
    await assets.insertOne(fixtureAsset("purge-private-fixture"))
  ).insertedId;
  const sharedAsset = (
    await assets.insertOne(fixtureAsset("purge-shared-fixture"))
  ).insertedId;
  await references.insertMany([
    {
      ownerType: "DRAFT",
      ownerId: id,
      fieldKey: "cover",
      assetId: sharedAsset,
    },
    {
      ownerType: "DRAFT",
      ownerId: otherOwner,
      fieldKey: "cover",
      assetId: sharedAsset,
    },
    {
      ownerType: "REVISION",
      ownerId: snapshot._id,
      fieldKey: "cover",
      assetId: privateAsset,
    },
  ]);
  const command = (action: string, expectedGeneration: number) =>
    send("post", path + "/" + action.toLowerCase(), {
      expectedDraftVersion: 1,
      expectedGeneration,
      confirm: true,
    });
  expect((await command("ARCHIVE", 0)).status).toBe(200);
  expect((await command("TRASH", 1)).status).toBe(200);
  const trashed = (await articles.findOne({ _id: id }))!;
  expect(trashed.purgeAfter!.getTime()).toBeGreaterThan(
    Date.now() + 29 * 24 * 3_600_000,
  );
  expect(await purgeTrashedArticle(db, client)).toBe(false);
  expect(
    await references.countDocuments({ ownerId: { $in: [id, snapshot._id] } }),
  ).toBe(2);
  expect(
    (
      await send("post", path + "/restore", {
        expectedGeneration: 2,
        confirm: true,
      })
    ).status,
  ).toBe(200);
  expect(await publicEditorial(db).resolve(created.draft.slug)).toBeNull();
  expect((await command("TRASH", 3)).status).toBe(200);
  const commented = (
    await comments.insertOne({
      articleId: id,
      rootId: null,
      authorRoleSnapshot: "READER",
      status: "PENDING",
      createdAt: new Date(),
      version: 1,
    })
  ).insertedId;
  const account = new mongo.ObjectId();
  await reactions.insertOne({
    userId: account,
    targetType: "COMMENT",
    targetId: commented,
    createdAt: new Date(),
    kind: "LIKE",
  });
  await bookmarks.insertOne({
    userId: account,
    articleId: id,
    createdAt: new Date(),
  });
  await history.insertOne({
    userId: account,
    articleId: id,
    lastReadAt: new Date(),
    expiresAt: new Date(Date.now() + 60_000),
    generation: 1,
  });
  const reauth = await send("post", "/admin/reauth", {
    operation: "article-purge",
    password,
    code: await generate({
      secret: ownerSecret,
      epoch: Math.floor(Date.now() / 1000),
    }),
  });
  expect(reauth.status).toBe(200);
  expect(
    (
      await send(
        "delete",
        path,
        {
          expectedGeneration: 4,
          confirm: "DELETE",
          proof: reauth.body.data.proof,
        },
        reader,
      )
    ).status,
  ).toBe(401);
  expect(
    (
      await send("delete", path, {
        expectedGeneration: 4,
        confirm: "DELETE",
        proof: reauth.body.data.proof,
      })
    ).status,
  ).toBe(202);
  expect(
    (
      await send("post", path + "/restore", {
        expectedGeneration: 4,
        confirm: true,
      })
    ).status,
  ).toBe(409);
  expect(await purgeTrashedArticle(db, client)).toBe(true);
  expect(await articles.countDocuments({ _id: id })).toBe(0);
  expect(await revisions.countDocuments({ articleId: id })).toBe(0);
  expect(await slugs.countDocuments({ articleId: id, kind: "RESERVED" })).toBe(
    0,
  );
  expect(await reactions.countDocuments({ targetId: commented })).toBe(0);
  expect(await comments.countDocuments({ articleId: id })).toBe(0);
  expect(await bookmarks.countDocuments({ articleId: id })).toBe(0);
  expect(await history.countDocuments({ articleId: id })).toBe(0);
  expect(
    await references.countDocuments({ ownerId: { $in: [id, snapshot._id] } }),
  ).toBe(0);
  expect(
    await references.countDocuments({
      assetId: sharedAsset,
      ownerId: otherOwner,
    }),
  ).toBe(1);
  expect(
    (await assets.findOne({ _id: sharedAsset }))?.orphanSince,
  ).toBeUndefined();
  expect(
    (await assets.findOne({ _id: privateAsset }))?.orphanSince,
  ).toBeInstanceOf(Date);
  expect(
    await authCollections(db).jobs.findOne({
      type: "MEDIA_CLEANUP",
      assetId: privateAsset,
    }),
  ).toBeTruthy();
  const expires = await newDraft();
  expect(
    (
      await send("post", api + "/" + expires.id + "/trash", {
        expectedDraftVersion: 1,
        expectedGeneration: 0,
        confirm: true,
      })
    ).status,
  ).toBe(200);
  await articles.updateOne(
    { _id: new mongo.ObjectId(expires.id) },
    { $set: { purgeAfter: new Date(0) } },
  );
  expect(await purgeTrashedArticle(db, client)).toBe(true);
}, 20_000);

it("converts an accepted reader suggestion and its idea once under concurrency without copying reader text", async () => {
  const suggestion = await send(
    "post",
    "/feedback",
    {
      type: "ARTICLE_REQUEST",
      title: "Private reader phrase",
      message: "Private reader context",
    },
    reader,
  );
  expect(suggestion.status).toBe(201);
  const path = "/admin/feedback/" + suggestion.body.data.id;
  expect((await send("post", path + "/convert", {})).status).toBe(409);
  expect(
    (await send("patch", path, { expectedVersion: 1, status: "UNDER_REVIEW" }))
      .status,
  ).toBe(200);
  expect(
    (await send("patch", path, { expectedVersion: 2, status: "ACCEPTED" }))
      .status,
  ).toBe(200);
  const responses = await Promise.all([
    send("post", path + "/convert", {}),
    send("post", path + "/convert", {}),
  ]);
  expect(responses.map(({ status }) => status)).toEqual([200, 200]);
  const id = responses[0]!.body.data.ideaId;
  expect(responses[1]!.body.data.ideaId).toBe(id);
  const readerView = await request(app)
    .get("/api/v1/me/suggestions/" + suggestion.body.data.id)
    .set("Cookie", reader);
  expect(readerView.status).toBe(200);
  expect(readerView.body.data.ideaId).toBeUndefined();
  const ideaPath = "/admin/ideas/" + id + "/convert";
  const drafts = await Promise.all([
    send("post", ideaPath, { expectedVersion: 1 }),
    send("post", ideaPath, { expectedVersion: 1 }),
  ]);
  expect(drafts.map(({ status }) => status)).toEqual([200, 200]);
  expect(drafts[1]!.body.data.draftId).toBe(drafts[0]!.body.data.draftId);
  const draft = await request(app)
    .get("/api/v1" + api + "/" + drafts[0]!.body.data.draftId)
    .set("Cookie", session);
  expect(draft.body.data.draft.title).toBe("");
  const listed = await request(app)
    .get("/api/v1/admin/ideas")
    .set("Cookie", session);
  expect(
    listed.body.data.items.find((item: { id: string }) => item.id === id),
  ).toMatchObject({ notes: "", title: "Accepted reader suggestion" });
  expect(
    (await request(app).get("/api/v1/admin/ideas").set("Cookie", reader))
      .status,
  ).toBe(401);
});

it("authorizes and bounds AI requests and returns validated results without editing the draft", async () => {
  const row = await newDraft();
  const body = {
    task: "TITLES",
    context: "An author-written prompt",
    instruction: "",
    articleId: row.id,
    draftVersion: row.draftVersion,
  };
  for (const identity of [reader, restricted])
    expect(
      (await send("post", "/admin/ai/writing", body, identity)).status,
    ).toBe(401);
  expect(
    (await send("post", "/admin/ai/writing", { ...body, draftVersion: 2 }))
      .status,
  ).toBe(409);
  expect(
    (
      await send("post", "/admin/ai/writing", {
        ...body,
        context: "a".repeat(14_001),
      })
    ).status,
  ).toBe(422);
  expect(
    (await send("post", "/admin/ai/writing", { ...body, feedbackId: row.id }))
      .status,
  ).toBe(422);
  const reply = await send("post", "/admin/ai/writing", {
    ...body,
    context: body.context + " " + "a".repeat(10_000),
  });
  expect(reply.status).toBe(200);
  expect(reply.body.data.items).toEqual(["A useful title"]);
  expect(inputSent).toContain("An author-written prompt");
  expect(inputSent).not.toContain(row.id);
  expect(
    (await editorial(db, client, owner).get(new mongo.ObjectId(row.id))).draft
      .title,
  ).toBe("");
  providerOutput = '{"items":[]}';
  expect((await send("post", "/admin/ai/writing", body)).status).toBe(502);
  expect((await send("post", "/admin/ai/writing", body)).status).toBe(429);
});

const getStudio = (path: string, identity = session) =>
  request(app)
    .get("/api/v1" + path)
    .set("Cookie", identity);

it("deduplicates eligible article views and keeps analytics aggregate and live-only where required", async () => {
  for (const identity of [reader, restricted, ""])
    expect((await getStudio("/admin/analytics", identity)).status).toBe(401);
  expect((await getStudio("/admin/analytics?from=2020-01-01")).status).toBe(
    422,
  );
  const row = await newDraft();
  const id = new mongo.ObjectId(row.id);
  const endpoint = "/api/v1/articles/" + id + "/view";
  const view = (agent: string, website = origin) =>
    request(app).post(endpoint).set({
      Origin: website,
      "User-Agent": agent,
      "Sec-Fetch-Site": "same-origin",
    });
  expect((await view("Mozilla/5.0", "https://other.example.test")).status).toBe(
    403,
  );
  expect((await view("Mozilla/5.0")).status).toBe(204);
  const category = await send(
    "post",
    "/admin/categories",
    tax("Metrics topic", "metrics-topic"),
  );
  const saved = await update(row, {
    title: "Measured article",
    categoryId: category.body.data.id,
    editorJson: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Measured content." }],
        },
      ],
    },
  });
  expect(saved.status).toBe(200);
  const published = await send("post", api + "/" + id + "/publish", {
    expectedDraftVersion: saved.body.data.draftVersion,
    requestKey: randomUUID(),
    confirm: true,
  });
  expect(published.status).toBe(200);
  const results = await Promise.all([
    view("Mozilla/5.0"),
    view("Mozilla/5.0"),
    view("ExampleCrawler/1.0"),
  ]);
  expect(results.map(({ status }) => status)).toEqual([204, 204, 204]);
  const now = new Date();
  await recordView(
    db,
    client,
    settings.rateKey,
    id,
    "192.0.2.10",
    "Mozilla/5.0",
    now,
  );
  await recordView(
    db,
    client,
    settings.rateKey,
    id,
    "192.0.2.20",
    "Mozilla/5.0",
    now,
  );
  const readerId = (await authCollections(db).users.findOne({
    role: "READER",
  }))!._id;
  const community = communityCollections(db);
  await community.reactions.insertOne({
    userId: readerId,
    targetType: "ARTICLE",
    targetId: id,
    kind: "LIKE",
    createdAt: now,
  });
  await community.bookmarks.insertOne({
    userId: readerId,
    articleId: id,
    createdAt: now,
  });
  await community.comments.insertOne({
    authorId: readerId,
    authorRoleSnapshot: "READER",
    articleId: id,
    rootId: null,
    status: "APPROVED",
    visibleText: "Fixture comment",
    version: 1,
    createdAt: now,
    approvedAt: now,
  });
  const report = await getStudio("/admin/analytics");
  expect(report.status).toBe(200);
  expect(report.body.data).toMatchObject({
    views: 2,
    likes: 1,
    bookmarks: 1,
    comments: 1,
  });
  expect(report.body.data.topArticles).toEqual([
    expect.objectContaining({ title: "Measured article", views: 2 }),
  ]);
  expect(report.body.data.categoryTopics).toEqual([
    expect.objectContaining({ name: "Metrics topic", views: 2 }),
  ]);
  expect(JSON.stringify(report.body.data)).not.toContain(String(readerId));
  expect(
    JSON.stringify(await db.collection("viewDedupe").find().toArray()),
  ).not.toContain("192.0.2.");
  const withdrawn = await send("post", api + "/" + id + "/archive", {
    expectedDraftVersion: saved.body.data.draftVersion,
    expectedGeneration: published.body.data.generation,
    confirm: true,
  });
  expect(withdrawn.status).toBe(200);
  expect((await getStudio("/admin/analytics")).body.data).toMatchObject({
    views: 2,
    topArticles: [],
    likes: 0,
    bookmarks: 0,
    comments: 0,
  });
  expect((await getStudio("/publication/popular", "")).body.data.items).toEqual(
    [],
  );
});

async function studioProof(operation: "reader-status" | "retry-job") {
  const { sessions, users, tokens } = authCollections(db);
  const [ownerSession, user] = await Promise.all([
    sessions.findOne({ tokenDigest: digest(session.split("=")[1]!) }),
    users.findOne({ _id: owner }),
  ]);
  const proof = randomBytes(32).toString("base64url");
  await tokens.insertOne({
    _id: new mongo.ObjectId(),
    userId: owner,
    sessionId: ownerSession!._id,
    tokenDigest: digest(proof),
    purpose: "REAUTH",
    operation,
    enrollmentVersion: user!.mfa!.version,
    authVersion: user!.authVersion,
    attemptCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    expiresAt: new Date(Date.now() + 60_000),
  });
  return proof;
}

it("protects reader management and invalidates old sessions across suspension and restoration", async () => {
  const listing = await getStudio(
    "/admin/readers?q=editorial-reader@example.test",
  );
  expect(listing.status).toBe(200);
  expect(listing.body.data.total).toBe(1);
  const account = listing.body.data.items[0];
  const path = "/admin/readers/" + account.id;
  expect((await getStudio(path, reader)).status).toBe(401);
  const reason = "POLICY_REVIEW";
  expect(
    (await send("post", path + "/suspend", { reason, confirm: true })).status,
  ).toBe(422);
  const proof = await studioProof("reader-status");
  expect(
    (await send("post", path + "/suspend", { reason, confirm: true, proof }))
      .status,
  ).toBe(200);
  expect((await getStudio("/me", reader)).status).toBe(401);
  expect(
    (await getStudio("/admin/readers?filter=suspended")).body.data.items[0]
      .status,
  ).toBe("SUSPENDED");
  expect(
    (await send("post", path + "/restore", { reason, confirm: true, proof }))
      .status,
  ).toBe(403);
  expect(
    (
      await send("post", path + "/restore", {
        reason,
        confirm: true,
        proof: await studioProof("reader-status"),
      })
    ).status,
  ).toBe(200);
  expect((await getStudio("/me", reader)).status).toBe(401);
  const activity = await getStudio("/admin/activity?entity=READER");
  expect(
    activity.body.data.items.map((item: { action: string }) => item.action),
  ).toEqual(expect.arrayContaining(["READER_RESTORED", "READER_SUSPENDED"]));
  expect(JSON.stringify(activity.body.data)).not.toContain(account.email);
  expect(JSON.stringify(activity.body.data)).not.toContain(proof);
});

it("applies versioned publication settings and exposes only approved public fields", async () => {
  const response = await getStudio("/admin/settings");
  const { value, version } = response.body.data;
  expect((await getStudio("/admin/settings", restricted)).status).toBe(401);
  const update = (settings: object, expectedVersion = version) =>
    send("patch", "/admin/settings", { settings, expectedVersion });
  expect(
    (
      await update({
        ...value,
        supportUrl: "https://reader:password@example.test",
      })
    ).status,
  ).toBe(422);
  expect(
    (await update({ ...value, providerKey: "forbidden-fixture" })).status,
  ).toBe(422);
  const saved = await update({
    ...value,
    name: "Measured Blog",
    authorBio: "Approved public profile",
    aiDailyLimit: 1,
    commentsEnabled: false,
    pages: { ...value.pages, about: "Approved about text" },
  });
  expect(saved.status).toBe(200);
  expect((await update(value)).status).toBe(409);
  const publicView = await getStudio("/publication/settings", "");
  expect(publicView.body.data).toMatchObject({
    name: "Measured Blog",
    authorBio: "Approved public profile",
    pages: { about: "Approved about text" },
  });
  expect(publicView.body.data.aiDailyLimit).toBeUndefined();
  expect(publicView.body.data.optionalCommunityEmail).toBeUndefined();
  expect((await newDraft()).draft.commentsEnabled).toBe(false);
});

it("redacts job payloads and allows only proven safe retries", async () => {
  const jobs = authCollections(db).jobs;
  const now = new Date(),
    assetId = new mongo.ObjectId();
  const base = {
    state: "NEEDS_REVIEW" as const,
    attempts: 5,
    maxAttempts: 5,
    generation: 1,
    runAt: now,
    createdAt: now,
    updatedAt: now,
    deliverBy: now,
  };
  const uncertain = await jobs.insertOne({
    ...base,
    type: "MAIL_AUTH",
    businessKey: "private-business-key-for-test",
    lastError: "private-email-address@example.test",
  });
  const media = await jobs.insertOne({
    ...base,
    type: "MEDIA_CLEANUP",
    assetId,
    businessKey: "media:" + assetId,
  });
  await mediaCollections(db).assets.insertOne({
    _id: assetId,
    uploaderId: owner,
    purpose: "ARTICLE",
    originalName: "cleanup.webp",
    status: "DELETING",
    privateKey: "fixture/storage/key",
    derivatives: [],
    publicDerivatives: [],
    bytes: 1,
    defaultAlt: "",
    caption: "",
    referenceVersion: 1,
    createdAt: now,
    updatedAt: now,
  });
  const listed = await getStudio("/admin/jobs?state=NEEDS_REVIEW");
  expect(listed.status).toBe(200);
  expect(JSON.stringify(listed.body.data)).not.toMatch(
    /private-business-key-for-test|private-email-address/,
  );
  const retry = (id: mongo.ObjectId, proof: string) =>
    send("post", "/admin/jobs/" + id + "/retry", {
      reason: "RECOVERY",
      expectedUpdatedAt: now.toISOString(),
      confirm: true,
      proof,
    });
  const proof = await studioProof("retry-job");
  expect((await retry(uncertain.insertedId, proof)).status).toBe(409);
  expect((await jobs.findOne({ _id: uncertain.insertedId }))?.state).toBe(
    "NEEDS_REVIEW",
  );
  expect((await retry(media.insertedId, proof)).status).toBe(200);
  expect((await jobs.findOne({ _id: media.insertedId }))?.state).toBe("READY");
  expect(
    (await send("post", "/admin/jobs/reconcile", { confirm: true }, restricted))
      .status,
  ).toBe(401);
  expect(
    (await send("post", "/admin/jobs/reconcile", { confirm: true })).status,
  ).toBe(200);
});
