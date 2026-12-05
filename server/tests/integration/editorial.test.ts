import { randomBytes } from "node:crypto";
import { mongo } from "mongoose";
import { generate } from "otplib";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import { administrator } from "../../src/modules/auth/admin.ts";
import { digest } from "../../src/modules/auth/crypto.ts";
import { authRouter } from "../../src/modules/auth/http.ts";
import { provisionOwner } from "../../src/modules/auth/owner.ts";
import { createAuthService } from "../../src/modules/auth/service.ts";
import { loadAuthSettings } from "../../src/modules/auth/settings.ts";
import { authCollections, migrateAuth } from "../../src/modules/auth/store.ts";
import { editorial } from "../../src/modules/editorial/service.ts";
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
) {
  const csrf = await request(app)
    .get("/api/v1/auth/csrf")
    .set("Cookie", identity);
  const api = request(app);
  return api[method]("/api/v1" + path)
    .set({
      Origin: origin,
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
  owner = await provisionOwner(db, client, settings, { email, password });
  const admin = administrator(db, client, settings);
  const challenge = (await admin.password(email, password))!;
  const setup = await admin.enroll(challenge);
  const login = await admin.verify(challenge, "enroll", {
    code: await generate({ secret: setup.secret }),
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
