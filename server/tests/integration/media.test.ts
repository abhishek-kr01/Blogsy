import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { mongo } from "mongoose";
import { generate } from "otplib";
import pino from "pino";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import { administrator } from "../../src/modules/auth/admin.ts";
import { digest } from "../../src/modules/auth/crypto.ts";
import { authRouter } from "../../src/modules/auth/http.ts";
import { processAuthMail } from "../../src/modules/auth/mail.ts";
import { provisionOwner } from "../../src/modules/auth/owner.ts";
import { createAuthService } from "../../src/modules/auth/service.ts";
import { loadAuthSettings } from "../../src/modules/auth/settings.ts";
import { authCollections, migrateAuth } from "../../src/modules/auth/store.ts";
import { editorial } from "../../src/modules/editorial/service.ts";
import { publicHttp } from "../../src/modules/editorial/public-http.ts";
import {
  migrateEditorial,
  editorialCollections,
} from "../../src/modules/editorial/store.ts";
import {
  mediaCollections,
  migrateMedia,
} from "../../src/modules/media/store.ts";
import { testStorage } from "../../src/modules/media/test-storage.ts";
import {
  migrateCommunity,
  communityCollections,
} from "../../src/modules/community/store.ts";

const name = "blogsy_v2_test_media_" + randomBytes(5).toString("hex");
const origin = "https://blogsy.example.test";
const password = randomBytes(18).toString("base64url");
const email = "media-owner@example.test";
const settings = loadAuthSettings(
  { AUTH_TOTP_ENCRYPTION_KEY: randomBytes(32).toString("hex") },
  false,
);
const fixture = testStorage();
const media = { timeout: 2000, concurrency: 1, storage: fixture };
const recordedKeys = new Set<string>();
let failPut = false;
let delayedPut: (() => Promise<void>) | undefined;
let beforePut: (() => Promise<void>) | undefined;
let failDelete = false;
media.storage = {
  ...fixture,
  async put(key, bytes, type, signal) {
    if (failPut && !key.endsWith("/source")) {
      delayedPut = () => fixture.put(key, bytes, type, signal);
      throw Error("Provider response lost before derivative commit");
    }
    await fixture.put(key, bytes, type, signal);
    recordedKeys.add(key);
    if (beforePut) await beforePut();
  },
  async remove(key, signal) {
    if (failDelete) throw Error("Temporary storage deletion error");
    await fixture.remove(key, signal);
    recordedKeys.delete(key);
  },
  async seal(key, signal) {
    if (failDelete) throw Error("Temporary storage error");
    await fixture.seal(key, signal);
    recordedKeys.delete(key);
  },
};
let client: mongo.MongoClient;
let db: mongo.Db;
let app: ReturnType<typeof createApp>;
let image: Buffer;
let adminCookie: string;
let partial: string;
let readerCookie: string;
let secondReader: string;
const signed = (raw: string) => "__Host-blogsy_session=" + raw;
const auth = () => createAuthService(db, client, settings);

async function newReader(label: string) {
  const address = label.toLowerCase() + "@example.test";
  await auth().register({ email: address, password, displayName: label });
  const user = (await authCollections(db).users.findOneAndUpdate(
    { email: address },
    { $set: { emailVerifiedAt: new Date() } },
    { returnDocument: "after" },
  ))!;
  return signed((await auth().establish(user))!);
}
beforeAll(async () => {
  const uri = process.env.BLOGSY_TEST_MONGODB_URI;
  if (
    !uri ||
    !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/blogsy_v2_test\?replicaSet=[\w-]+$/.test(
      uri,
    )
  )
    throw Error("Use isolated loopback MongoDB.");
  client = new mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  db = client.db(name);
  expect((await db.command({ hello: 1 })).setName).toBeTruthy();
  await migrateAuth(db);
  await migrateEditorial(db);
  await migrateMedia(db);
  await migrateMedia(db);
  await migrateCommunity(db);
  await provisionOwner(db, client, settings, { email, password });
  const owner = administrator(db, client, settings);
  const challenge = (await owner.password(email, password))!;
  const enrolled = await owner.enroll(challenge);
  adminCookie = signed(
    (
      await owner.verify(challenge, "enroll", {
        code: await generate({ secret: enrolled.secret }),
      })
    ).raw,
  );
  const pending = (await owner.password(email, password))!;
  partial =
    "__Host-blogsy_mfa=" +
    pending.raw +
    "; __Host-blogsy_mfa_browser=" +
    pending.browser;
  readerCookie = await newReader("Reader");
  secondReader = await newReader("Second");
  app = createApp({
    logger: pino({ level: "silent" }),
    isReady: async () => true,
    auth: authRouter({
      database: async () => ({ db, client }),
      origin,
      settings,
      secure: true,
      media,
    }),
    publication: publicHttp({
      database: async () => ({ db }),
      origin,
      configured: true,
      media,
    }),
    render: (_req, res) => {
      res.sendStatus(404);
    },
  });
  image = await sharp({
    create: { width: 1000, height: 520, channels: 3, background: "#456789" },
  })
    .jpeg()
    .toBuffer();
}, 15_000);
afterAll(async () => {
  try {
    if (db?.databaseName === name) await db.dropDatabase();
  } finally {
    await client?.close();
  }
});

async function mutation(
  method: "post" | "patch" | "delete" | "put",
  path: string,
  identity: string,
) {
  const csrf = await request(app)
    .get("/api/v1/auth/csrf")
    .set("Cookie", identity);
  const raw: unknown = csrf.headers["set-cookie"];
  const more = Array.isArray(raw)
    ? raw.map((value) => String(value).split(";")[0]).join("; ")
    : "";
  const agent = request(app);
  return {
    send: agent[method]("/api/v1" + path).set({
      Origin: origin,
      Cookie: [identity, more].filter(Boolean).join("; "),
      "X-CSRF-Token": csrf.body.data.token,
    }),
  };
}
async function upload(
  identity: string,
  path = "/admin/media",
  bytes = image,
  mime = "image/jpeg",
) {
  const { send } = await mutation("post", path, identity);
  return send.attach("file", bytes, {
    filename: "synthetic.jpg",
    contentType: mime,
  });
}
const get = (path: string, cookie = adminCookie) =>
  request(app)
    .get("/api/v1" + path)
    .set("Cookie", cookie);
async function json(
  method: "post" | "patch" | "delete" | "put",
  path: string,
  body = {},
  cookie = adminCookie,
) {
  const { send } = await mutation(method, path, cookie);
  return send.send(body);
}
const worker = () =>
  processAuthMail(
    db,
    settings,
    origin,
    async () => ({ state: "SUCCEEDED", providerId: "test-mail" }),
    client,
    media,
  );

it("authorizes before reading multipart and keeps bytes private", async () => {
  const before = recordedKeys.size;
  for (const identity of ["", partial, readerCookie])
    expect((await upload(identity)).status).toBe(401);
  expect(recordedKeys.size).toBe(before);
  expect(
    (
      await request(app)
        .post("/api/v1/admin/media")
        .set({ Origin: origin, Cookie: adminCookie })
        .attach("file", image, "file.jpg")
    ).status,
  ).toBe(403);
  expect(
    (await upload(adminCookie, "/admin/media", image, "image/png")).status,
  ).toBe(422);
  expect(
    (
      await upload(
        adminCookie,
        "/admin/media",
        Buffer.alloc(10 * 1024 * 1024 + 1),
      )
    ).status,
  ).toBe(413);
  const stored = await upload(adminCookie);
  expect(stored.status).toBe(201);
  const item = stored.body.data;
  expect(item).toMatchObject({
    status: "READY",
    mime: "image/jpeg",
    width: 1000,
    height: 520,
  });
  expect(item.variants.map((entry: { width: number }) => entry.width)).toEqual([
    480, 960, 1000,
  ]);
  expect(item.privateKey).toBeUndefined();
  const bytes = await get("/admin/media/" + item.id + "/private?variant=480");
  expect(bytes.status).toBe(200);
  expect(bytes.headers["content-type"]).toBe("image/webp");
  expect(bytes.headers["cache-control"]).toContain("no-store");
  expect(await sharp(bytes.body as Buffer).metadata()).toMatchObject({
    width: 480,
  });
  expect(
    (await get("/admin/media/" + item.id + "/private", readerCookie)).status,
  ).toBe(401);
  expect((await get("/media/" + item.id + "/480", "")).status).toBe(404);
});

it("releases upload admission after malformed or interrupted multipart requests", async () => {
  const before = recordedKeys.size;
  const { send } = await mutation("post", "/admin/media", adminCookie);
  expect(
    (
      await send
        .field("unexpected", "ignored")
        .attach("file", image, "image.jpg")
    ).status,
  ).toBe(422);
  const duplicate = await mutation("post", "/admin/media", adminCookie);
  expect(
    (
      await duplicate.send
        .attach("file", image, "one.jpg")
        .attach("file", image, "two.jpg")
    ).status,
  ).toBe(422);

  const csrf = await get("/auth/csrf");
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw Error("Expected a local HTTP listener.");
    const received = once(server, "request");
    const outgoing = httpRequest({
      host: "127.0.0.1",
      port: address.port,
      method: "POST",
      path: "/api/v1/admin/media",
      headers: {
        Origin: origin,
        Cookie: adminCookie,
        "X-CSRF-Token": csrf.body.data.token,
        "Content-Type": "multipart/form-data; boundary=fixture",
        "Content-Length": 512,
      },
    });
    outgoing.on("error", () => {});
    outgoing.write(
      '--fixture\r\nContent-Disposition: form-data; name="file"; filename="image.jpg"\r\nContent-Type: image/jpeg\r\n\r\n',
    );
    await received;
    const closed = once(outgoing, "close").catch(() => {});
    outgoing.destroy();
    await closed;
    expect(recordedKeys.size).toBe(before);
    expect((await upload(adminCookie)).status).toBe(201);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((cause) => (cause ? reject(cause) : resolve())),
    );
  }
});

it("tracks inline, cover, social, duplicate, checkpoint and series references", async () => {
  const asset = (await upload(adminCookie)).body.data;
  const article = (await json("post", "/admin/articles")).body.data;
  const path = "/admin/articles/" + article.id;
  const draft = {
    ...article.draft,
    title: "Private image article",
    coverAssetId: asset.id,
    coverAlt: "Private cover",
    seo: { ...article.draft.seo, socialAssetId: asset.id },
    editorJson: {
      type: "doc",
      content: [
        {
          type: "assetImage",
          attrs: {
            assetId: asset.id,
            alt: "Sample",
            caption: "Private caption",
          },
        },
      ],
    },
  };
  const saved = await json("patch", path, { expectedDraftVersion: 1, draft });
  expect(saved.status).toBe(200);
  expect(
    (await json("post", path + "/checkpoint", { expectedDraftVersion: 2 }))
      .status,
  ).toBe(201);
  expect((await json("post", path + "/duplicate")).status).toBe(201);
  expect(
    (
      await json("post", "/admin/series", {
        name: "Media series",
        slug: "media-series",
        coverAssetId: asset.id,
      })
    ).status,
  ).toBe(201);
  const { references } = mediaCollections(db);
  expect(
    await references.countDocuments({ assetId: new mongo.ObjectId(asset.id) }),
  ).toBe(10);
  expect((await json("delete", "/admin/media/" + asset.id)).status).toBe(409);
  const preview = await get(path + "/preview");
  expect(preview.status).toBe(200);
  expect(preview.body.data.html).toContain("Private caption");
  expect(preview.body.data.html).toContain("/api/v1/admin/media/" + asset.id);
  expect(preview.headers["cache-control"]).toContain("no-store");
  for (const identity of ["", partial, readerCookie])
    expect((await get(path + "/preview", identity)).status).toBe(401);
  const stored = await editorialCollections(db).articles.findOne({
    _id: new mongo.ObjectId(article.id),
  });
  expect(stored?.draft.sanitizedHtml).not.toContain("/api/v1/admin");
  expect(
    (
      await json("patch", path, {
        expectedDraftVersion: 2,
        draft: { ...draft, coverAssetId: new mongo.ObjectId().toHexString() },
      })
    ).status,
  ).toBe(422);
  const before = await authCollections(db).activity.countDocuments();
  await get(path + "/preview");
  expect(await authCollections(db).activity.countDocuments()).toBe(before);

  const { articles, revisions } = editorialCollections(db);
  const id = new mongo.ObjectId(article.id);
  const editor = editorial(db, client, stored!.authorId);
  let current = await editor.get(id);
  for (let i = 0; i < 50; i++) {
    current = await editor.update(id, current.draftVersion, {
      ...article.draft,
      title: "Checkpoint without image " + i,
    });
    await editor.checkpoint(id, current.draftVersion);
  }
  expect(await articles.countDocuments({ _id: id })).toBe(1);
  expect(await revisions.countDocuments({ articleId: id, revisionNo: 1 })).toBe(
    0,
  );
  expect(
    await references.countDocuments({ assetId: new mongo.ObjectId(asset.id) }),
  ).toBe(4);
}, 20_000);

it("fences concurrent deletion and attachment", async () => {
  const asset = (await upload(adminCookie)).body.data;
  const article = (await json("post", "/admin/articles")).body.data;
  const [attach, drop] = await Promise.all([
    json("patch", "/admin/articles/" + article.id, {
      expectedDraftVersion: 1,
      draft: { ...article.draft, coverAssetId: asset.id },
    }),
    json("delete", "/admin/media/" + asset.id),
  ]);
  expect([
    [200, 409],
    [422, 202],
  ]).toContainEqual([attach.status, drop.status]);
});

it("reclaims an expired cleanup lease without removing referenced or fresh assets", async () => {
  const fresh = (await upload(adminCookie)).body.data;
  const stale = (await upload(adminCookie)).body.data;
  const protectedAsset = (await upload(adminCookie)).body.data;
  const article = (await json("post", "/admin/articles")).body.data;
  expect(
    (
      await json("patch", "/admin/articles/" + article.id, {
        expectedDraftVersion: 1,
        draft: { ...article.draft, coverAssetId: protectedAsset.id },
      })
    ).status,
  ).toBe(200);
  const { jobs } = authCollections(db);
  const { assets } = mediaCollections(db);
  const ids = [fresh, stale, protectedAsset].map(
    ({ id }) => new mongo.ObjectId(id),
  );
  await assets.updateOne(
    { _id: ids[1] },
    { $set: { orphanSince: new Date(Date.now() - 90_000_000) } },
  );
  await jobs.updateMany(
    { assetId: { $in: ids } },
    { $set: { runAt: new Date(0) } },
  );
  await jobs.updateOne(
    { assetId: ids[1] },
    { $set: { state: "RUNNING", leaseUntil: new Date(0), attempts: 1 } },
  );
  for (let i = 0; i < 10; i++) await worker();
  expect((await assets.findOne({ _id: ids[0] }))?.status).toBe("READY");
  expect(await jobs.findOne({ assetId: ids[0] })).toMatchObject({
    state: "READY",
  });
  expect((await assets.findOne({ _id: ids[1] }))?.status).toBe("DELETED");
  expect((await assets.findOne({ _id: ids[2] }))?.status).toBe("READY");
});

it("retries partial upload cleanup and prevents a late provider commit", async () => {
  const before = new Set(recordedKeys);
  failPut = true;
  try {
    expect((await upload(adminCookie)).status).toBe(503);
  } finally {
    failPut = false;
  }
  const { assets } = mediaCollections(db);
  const failed = (await assets.findOne({ status: "FAILED" }))!;
  const { jobs } = authCollections(db);
  await jobs.updateOne(
    { assetId: failed._id },
    { $set: { runAt: new Date(0) } },
  );
  failDelete = true;
  try {
    for (
      let i = 0;
      i < 5 && (await jobs.findOne({ assetId: failed._id }))?.state !== "RETRY";
      i++
    )
      await worker();
  } finally {
    failDelete = false;
  }
  expect((await jobs.findOne({ assetId: failed._id }))?.state).toBe("RETRY");
  await jobs.updateOne(
    { assetId: failed._id },
    { $set: { runAt: new Date(0) } },
  );
  for (let i = 0; i < 6; i++) await worker();
  expect([...recordedKeys].filter((key) => !before.has(key))).toEqual([]);
  expect(await assets.findOne({ _id: failed._id })).toMatchObject({
    status: "FAILED",
    sealed: true,
  });
  expect(
    (await jobs.findOne({ businessKey: "media:" + failed._id }))?.state,
  ).toBe("SUCCEEDED");
  expect(delayedPut).toBeDefined();
  await expect(delayedPut!()).rejects.toThrow("Fixture media key exists");
  await expect(
    fixture.get(failed.privateKey, AbortSignal.timeout(1000)),
  ).rejects.toThrow("Fixture media is missing");
});

it("preserves the previous avatar on failed replacement and blocks cross-account access", async () => {
  const saved = await upload(readerCookie, "/me/avatar");
  expect(saved.status).toBe(201);
  const previous = saved.body.data.id;
  expect((await get("/me/avatar/" + previous, secondReader)).status).toBe(404);
  expect(
    (await upload(readerCookie, "/me/avatar", image, "image/png")).status,
  ).toBe(422);
  expect((await get("/me", readerCookie)).body.data.avatarAssetId).toBe(
    previous,
  );
  const replacement = await upload(readerCookie, "/me/avatar");
  expect(replacement.status).toBe(201);
  const next = replacement.body.data.id;
  expect((await get("/me/avatar/" + previous, readerCookie)).status).toBe(404);
  expect((await get("/me/avatar/" + next, readerCookie)).status).toBe(200);
  expect((await json("delete", "/me/avatar", {}, readerCookie)).status).toBe(
    204,
  );
  expect((await get("/me/avatar/" + next, readerCookie)).status).toBe(404);
});

it("prevents an in-flight avatar from resurrecting a deleted reader", async () => {
  const cookie = await newReader("Delete");
  expect((await upload(cookie, "/me/avatar")).status).toBe(201);
  let beginWrite!: () => void;
  let finishWrite!: () => void;
  const writing = new Promise<void>((resolve) => {
    beginWrite = resolve;
  });
  const finish = new Promise<void>((resolve) => {
    finishWrite = resolve;
  });
  beforePut = async () => {
    beginWrite();
    await finish;
  };
  const pending = upload(cookie, "/me/avatar");
  await writing;
  try {
    const proof = await json(
      "post",
      "/me/reauth",
      { operation: "delete", password },
      cookie,
    );
    expect(proof.status).toBe(200);
    expect(
      (
        await json(
          "delete",
          "/me",
          { confirmation: "DELETE", proof: proof.body.data.proof },
          cookie,
        )
      ).status,
    ).toBe(202);
    for (let i = 0; i < 8; i++) await worker();
    expect(
      await authCollections(db).users.findOne({ email: "delete@example.test" }),
    ).toBeNull();
  } finally {
    finishWrite();
    beforePut = undefined;
  }
  expect((await pending).status).toBe(401);
});

async function publicationDraft(
  slug: string,
  choices: {
    categoryId?: string;
    tagIds?: string[];
    seriesId?: string;
    coverAssetId?: string;
  } = {},
) {
  const created = (await json("post", "/admin/articles")).body.data;
  const saved = await json("patch", "/admin/articles/" + created.id, {
    expectedDraftVersion: 1,
    draft: {
      ...created.draft,
      ...choices,
      coverAlt: choices.coverAssetId ? "Publication test image" : "",
      title: "Publication " + slug,
      slug,
      excerpt: "Synthetic quasar discovery",
      editorJson: {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Quasar article heading" }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: "Synthetic public reading." }],
          },
        ],
      },
    },
  });
  expect(saved.status).toBe(200);
  return saved.body.data;
}
const publicGet = (path: string) => get(path, "");
const publish = (
  row: { id: string; draftVersion: number },
  key = randomBytes(16).toString("hex"),
  identity = adminCookie,
) =>
  json(
    "post",
    "/admin/articles/" + row.id + "/publish",
    { expectedDraftVersion: row.draftVersion, requestKey: key, confirm: true },
    identity,
  );
const withdraw = (
  row: { id: string; draftVersion: number },
  generation: number,
) =>
  json("post", "/admin/articles/" + row.id + "/unpublish", {
    expectedDraftVersion: row.draftVersion,
    expectedGeneration: generation,
    confirm: true,
  });

it("commits idempotent live snapshots, isolates working edits and withdraws aliases, indexes and feeds", async () => {
  const category = (
    await json("post", "/admin/categories", {
      name: "Quasar category",
      slug: "quasar-category",
    })
  ).body.data;
  const tag = (
    await json("post", "/admin/tags", {
      name: "Quasar tag",
      slug: "quasar-tag",
    })
  ).body.data;
  const group = (
    await json("post", "/admin/series", {
      name: "Quasar series",
      slug: "quasar-series",
    })
  ).body.data;
  const invalid = await publicationDraft("quasar-invalid");
  const failure = await publish(invalid);
  expect(failure.status).toBe(422);
  expect(failure.body.error.details).toContainEqual(
    expect.objectContaining({ field: "categoryId" }),
  );
  const row = await publicationDraft("quasar-first", {
    categoryId: category.id,
    tagIds: [tag.id],
    seriesId: group.id,
  });
  expect((await publish(row, undefined, partial)).status).toBe(401);
  expect((await publicGet("/articles/quasar-first")).status).toBe(404);
  const key = randomBytes(16).toString("hex");
  const results = await Promise.all([publish(row, key), publish(row, key)]);
  expect(results.map((item) => item.status)).toEqual([200, 200]);
  const first = results[0]!.body.data;
  expect(results[1]!.body.data).toEqual(first);
  expect(
    (await publicGet("/articles/quasar-first")).body.data.article.title,
  ).toBe("Publication quasar-first");
  expect(
    (
      await publicGet(
        "/articles?category=quasar-category&tag=quasar-tag&q=quasar",
      )
    ).body.data.total,
  ).toBe(1);
  expect(
    (
      await publicGet(
        "/articles?category=quasar-category&tag=quasar-tag&q=quasar",
      )
    ).headers["cache-control"],
  ).toBe("no-store");
  const second = await publicationDraft("quasar-second", {
    categoryId: category.id,
    seriesId: group.id,
  });
  expect((await publish(second)).status).toBe(200);
  const currentOrder = (await get("/admin/series/" + group.id + "/order")).body
    .data.orderVersion;
  expect(
    (
      await json("put", "/admin/series/" + group.id + "/order", {
        expectedOrderVersion: currentOrder,
        articleIds: [second.id, row.id],
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await json("put", "/admin/series/" + group.id + "/order", {
        expectedOrderVersion: currentOrder,
        articleIds: [row.id, second.id],
      })
    ).status,
  ).toBe(409);
  expect(
    (await publicGet("/series/quasar-series")).body.data.items.map(
      (item: { id: string }) => item.id,
    ),
  ).toEqual([second.id, row.id]);
  expect(
    (await publicGet("/articles/" + row.id + "/related")).body.data.previous.id,
  ).toBe(second.id);
  const revised = await json("patch", "/admin/articles/" + row.id, {
    expectedDraftVersion: row.draftVersion,
    draft: {
      ...row.draft,
      title: "New private title",
      slug: "quasar-final",
      tagIds: [],
    },
  });
  expect(revised.status).toBe(200);
  expect((await publicGet("/articles/quasar-final")).status).toBe(404);
  expect((await publicGet("/tags/quasar-tag")).body.data.total).toBe(1);
  expect((await publish(revised.body.data, key)).status).toBe(409);
  const updated = await publish(revised.body.data);
  expect(updated.status).toBe(200);
  expect(updated.body.data.publishedAt).toBe(first.publishedAt);
  expect(
    (await request(app).get("/articles/quasar-first")).headers.location,
  ).toBe("/articles/quasar-final");
  expect((await request(app).get("/articles/quasar-first")).status).toBe(308);
  expect((await publicGet("/tags/quasar-tag")).body.data.total).toBe(0);
  expect((await request(app).get("/sitemap.xml")).text).toContain(
    "quasar-final",
  );
  expect((await request(app).get("/rss.xml")).text).toContain(
    "New private title",
  );
  expect(
    (await withdraw(revised.body.data, updated.body.data.generation)).status,
  ).toBe(200);
  for (const slug of ["quasar-first", "quasar-final"])
    expect((await publicGet("/articles/" + slug)).status).toBe(404);
  expect((await request(app).get("/articles/quasar-first")).status).toBe(404);
  expect((await publicGet("/articles?q=private")).body.data.total).toBe(0);
  expect((await request(app).get("/rss.xml")).text).not.toContain(
    "New private title",
  );
  expect((await request(app).get("/sitemap.xml")).text).not.toContain(
    "quasar-final",
  );
  const stored = editorialCollections(db);
  expect(
    await stored.revisions.countDocuments({
      articleId: new mongo.ObjectId(row.id),
      source: "PUBLISH",
    }),
  ).toBe(2);
}, 25_000);

it("validates and reorders a series at the 500-article limit", async () => {
  const { articles, memberships } = editorialCollections(db);
  const group = (
    await json("post", "/admin/series", {
      name: "Long order fixture",
      slug: "long-order-fixture",
    })
  ).body.data;
  const draft = (await json("post", "/admin/articles")).body.data;
  const template = (await articles.findOne({
    _id: new mongo.ObjectId(draft.id),
  }))!;
  const seriesId = new mongo.ObjectId(group.id);
  const ids = Array.from({ length: 500 }, () => new mongo.ObjectId());
  await articles.insertMany(
    ids.map((_id) => ({
      ...template,
      _id,
      liveRevisionId: new mongo.ObjectId(),
      liveSummary: { seriesId, title: "Series order fixture" },
    })),
  );
  await memberships.insertMany(
    ids.map((articleId, index) => ({
      articleId,
      seriesId,
      position: index + 1,
    })),
  );
  const path = "/admin/series/" + group.id + "/order";
  const orderVersion = (await get(path)).body.data.orderVersion;
  const reversed = ids.map(String).reverse();
  const reorder = { expectedOrderVersion: orderVersion, articleIds: reversed };
  try {
    expect((await json("put", path, reorder, readerCookie)).status).toBe(401);
    expect(
      (
        await json("put", path, {
          ...reorder,
          articleIds: [...reversed, String(new mongo.ObjectId())],
        })
      ).status,
    ).toBe(422);
    expect((await json("put", path, reorder)).status).toBe(200);
    const ordered = (await get(path)).body.data.items;
    expect(ordered.map((item: { id: string }) => item.id)).toEqual(reversed);
  } finally {
    await memberships.deleteMany({ seriesId });
    await articles.deleteMany({ _id: { $in: [...ids, template._id] } });
  }
});

it("keeps the previous live article when private derivative verification fails", async () => {
  const category = (
    await json("post", "/admin/categories", {
      name: "Validation",
      slug: "publication-validation",
    })
  ).body.data;
  const asset = (await upload(adminCookie)).body.data;
  const row = await publicationDraft("published-before-media", {
    categoryId: category.id,
  });
  const first = await publish(row);
  expect(first.status).toBe(200);
  const saved = (
    await json("patch", "/admin/articles/" + row.id, {
      expectedDraftVersion: row.draftVersion,
      draft: {
        ...row.draft,
        title: "Unverified image update",
        coverAssetId: asset.id,
        coverAlt: "Safe description",
      },
    })
  ).body.data;
  const stored = (await mediaCollections(db).assets.findOne({
    _id: new mongo.ObjectId(asset.id),
  }))!;
  await fixture.seal(stored.derivatives[0]!.key, AbortSignal.timeout(1000));
  expect((await publish(saved)).status).toBe(503);
  const live = await publicGet("/articles/published-before-media");
  expect(live.body.data.article.title).toBe(row.draft.title);
  expect((await publicGet("/media/" + asset.id + "/default")).status).toBe(404);
}, 15_000);

it("serves only current live derivatives and preserves shared assets on withdrawal", async () => {
  const category = (
    await json("post", "/admin/categories", {
      name: "Visibility",
      slug: "publication-visibility",
    })
  ).body.data;
  const asset = (await upload(adminCookie)).body.data;
  const row = await publicationDraft("shared-live-media", {
    categoryId: category.id,
    coverAssetId: asset.id,
  });
  const other = await publicationDraft("other-live-media", {
    categoryId: category.id,
    coverAssetId: asset.id,
  });
  const mediaPath = "/media/" + asset.id + "/480";
  expect((await publicGet(mediaPath)).status).toBe(404);
  const committed = await publish(row);
  expect(committed.status).toBe(200);
  const gate = await publicGet(mediaPath);
  expect(gate.status).toBe(200);
  expect(gate.headers["cache-control"]).toBe("no-store");
  expect(gate.headers.location).toBeUndefined();
  expect(gate.headers["content-type"]).toBe("image/webp");
  expect((await publicGet("/media/" + asset.id + "/source")).status).toBe(404);
  expect((await publicGet("/media/" + asset.id + "/111")).status).toBe(404);
  const second = await publish(other);
  expect(second.status).toBe(200);
  expect((await withdraw(row, committed.body.data.generation)).status).toBe(
    200,
  );
  expect((await publicGet(mediaPath)).status).toBe(200);
  expect((await withdraw(other, second.body.data.generation)).status).toBe(200);
  expect((await publicGet(mediaPath)).status).toBe(404);
  expect(
    (await get("/admin/media/" + asset.id + "/private?variant=480")).status,
  ).toBe(200);
}, 15_000);

it("protects referenced taxonomy and releases only unused private slug reservations", async () => {
  const definition = { name: "Retained taxonomy", slug: "retained-taxonomy" };
  const category = (await json("post", "/admin/categories", definition)).body
    .data;
  const row = await publicationDraft("retained-private-slug", {
    categoryId: category.id,
  });
  const categoryPath = "/admin/categories/" + category.id;
  const articlePath = "/admin/articles/" + row.id;
  expect(
    (await json("patch", categoryPath, { ...definition, active: false }))
      .status,
  ).toBe(409);
  expect(
    (
      await json("post", articlePath + "/checkpoint", {
        expectedDraftVersion: row.draftVersion,
      })
    ).status,
  ).toBe(201);
  const changed = await json("patch", articlePath, {
    expectedDraftVersion: row.draftVersion,
    draft: { ...row.draft, slug: "unused-intermediate", categoryId: null },
  });
  expect(changed.status).toBe(200);
  expect(
    (await json("patch", categoryPath, { ...definition, active: false }))
      .status,
  ).toBe(409);
  const pending = changed.body.data;
  expect(
    (
      await json("patch", articlePath, {
        expectedDraftVersion: pending.draftVersion,
        draft: { ...pending.draft, slug: "final-private-slug" },
      })
    ).status,
  ).toBe(200);
  const { slugs } = editorialCollections(db);
  expect(await slugs.findOne({ slug: "retained-private-slug" })).toMatchObject({
    kind: "RESERVED",
  });
  expect(await slugs.findOne({ slug: "unused-intermediate" })).toBeNull();
  const another = await publicationDraft("unrelated-draft");
  expect(
    (
      await json("patch", "/admin/articles/" + another.id, {
        expectedDraftVersion: another.draftVersion,
        draft: { ...another.draft, slug: "retained-private-slug" },
      })
    ).status,
  ).toBe(409);
  expect((await publicGet("/articles/retained-private-slug")).status).toBe(404);
}, 15_000);

async function communityArticle(slug: string) {
  const category = (
    await json("post", "/admin/categories", {
      name: slug,
      slug,
      description: "",
      active: true,
    })
  ).body.data;
  const row = await publicationDraft(slug, { categoryId: category.id });
  expect((await publish(row)).status).toBe(200);
  return row;
}

it("isolates saved and liked articles, serializes duplicate writes, and fences stale private history", async () => {
  const row = await communityArticle("community-reading");
  const id = row.id;
  const state = "/me/article-state/" + id;
  const guest = await get(state, "");
  expect(guest.status).toBe(401);
  const initial = await get(state, readerCookie);
  expect(initial.headers["cache-control"]).toContain("no-store");
  expect(initial.body.data).toMatchObject({
    saved: false,
    liked: false,
    likes: 0,
    historyEnabled: false,
  });
  const paths = ["/me/bookmarks/" + id, "/articles/" + id + "/like"];
  for (const path of paths) {
    const forbidden = await request(app)
      .put("/api/v1" + path)
      .set({ Cookie: readerCookie, Origin: origin })
      .send({});
    expect(forbidden.status).toBe(403);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => json("put", path, {}, readerCookie)),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);
  }
  expect((await get(state, readerCookie)).body.data).toMatchObject({
    saved: true,
    liked: true,
    likes: 1,
  });
  expect((await get(state, secondReader)).body.data).toMatchObject({
    saved: false,
    liked: false,
    likes: 1,
  });
  expect(
    (await get("/me/library/saved", readerCookie)).body.data.items,
  ).toEqual([
    expect.objectContaining({
      id,
      article: expect.objectContaining({ slug: "community-reading" }),
    }),
  ]);
  expect(
    (await get("/me/library/liked", secondReader)).body.data.items,
  ).toEqual([]);
  const history = "/me/history/" + id;
  const list = "/me/library/history";
  expect((await get(list, adminCookie)).status).toBe(401);
  expect(
    (await json("put", history, { generation: 0 }, readerCookie)).status,
  ).toBe(204);
  expect((await get(list, readerCookie)).body.data.items).toEqual([]);
  const enabled = (
    await json(
      "patch",
      "/me/preferences",
      { historyEnabled: true },
      readerCookie,
    )
  ).body.data;
  expect(
    (
      await json(
        "put",
        history,
        { generation: enabled.historyGeneration, progress: 40 },
        readerCookie,
      )
    ).status,
  ).toBe(204);
  const results = await Promise.all([
    json("delete", "/me/history", {}, readerCookie),
    json(
      "put",
      history,
      { generation: enabled.historyGeneration, progress: 70 },
      readerCookie,
    ),
  ]);
  expect(results.map((r) => r.status)).toEqual([204, 204]);
  expect((await get(list, readerCookie)).body.data.items).toEqual([]);
  const fresh = (await get("/me/preferences", readerCookie)).body.data;
  expect(fresh.historyGeneration).toBeGreaterThan(enabled.historyGeneration);
  expect(
    (
      await json(
        "put",
        history,
        { generation: fresh.historyGeneration, progress: 30 },
        readerCookie,
      )
    ).status,
  ).toBe(204);
  const disabled = await json(
    "patch",
    "/me/preferences",
    { historyEnabled: false },
    readerCookie,
  );
  expect(disabled.status).toBe(200);
  expect(
    (
      await json(
        "put",
        history,
        { generation: fresh.historyGeneration, progress: 90 },
        readerCookie,
      )
    ).status,
  ).toBe(204);
  expect((await get(list, readerCookie)).body.data.items).toEqual([
    expect.objectContaining({ id, progress: 30 }),
  ]);
  expect((await get(list, secondReader)).body.data.items).toEqual([]);
  const it = (await get("/admin/articles/" + id)).body.data;
  expect(
    (
      await json("post", "/admin/articles/" + id + "/unpublish", {
        expectedDraftVersion: it.draftVersion,
        expectedGeneration: it.generation,
        confirm: true,
      })
    ).status,
  ).toBe(200);
  expect((await get(state, readerCookie)).status).toBe(404);
  const withdrawn = "/articles/" + id + "/comments";
  expect((await get(withdrawn, "")).status).toBe(404);
  expect(
    (
      await json(
        "post",
        withdrawn,
        { text: "Withdrawal blocks new comments" },
        readerCookie,
      )
    ).status,
  ).toBe(404);
  expect(
    (await get("/me/library/saved", readerCookie)).body.data.items,
  ).toEqual([]);
  expect((await json("delete", paths[0]!, {}, readerCookie)).status).toBe(204);
});

it("moderates concurrent first posts, isolates pending edits, and preserves visible replies when a root is removed", async () => {
  const row = await communityArticle("community-discussion");
  const list = "/articles/" + row.id + "/comments";
  expect((await get("/admin/comments", readerCookie)).status).toBe(401);
  expect((await get("/admin/comments", partial)).status).toBe(401);
  const submissions = await Promise.all(
    ["é".repeat(3000), "Second private review"].map((text) =>
      json("post", list, { text }, readerCookie),
    ),
  );
  expect(submissions.map((r) => [r.status, r.body.data.status])).toEqual([
    [201, "PENDING"],
    [201, "PENDING"],
  ]);
  const [first, second] = submissions.map((r) => r.body.data);
  expect((await get(list, "")).body.data.items).toEqual([]);
  expect(
    (
      await json(
        "post",
        list,
        { text: "Guess", replyToId: first.id },
        secondReader,
      )
    ).status,
  ).toBe(404);
  const moderate = (id: string, action: string, version: number) =>
    json("post", "/admin/comments/" + id + "/" + action, {
      expectedVersion: version,
      reason: "Review decision",
    });
  expect((await moderate(first.id, "approve", 1)).status).toBe(204);
  const publicComments = (await get(list, "")).body.data.items;
  expect(publicComments).toHaveLength(1);
  expect(publicComments[0]).toMatchObject({
    text: "é".repeat(3000),
    status: "APPROVED",
  });
  expect(JSON.stringify(publicComments)).not.toContain(second.id);
  const direct = await json(
    "post",
    list,
    { text: "Trusted after approval" },
    readerCookie,
  );
  expect(direct.body.data.status).toBe("APPROVED");
  expect(
    (
      await json(
        "patch",
        "/comments/" + first.id,
        { text: "Wrong reader", expectedVersion: 2 },
        secondReader,
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await json(
        "patch",
        "/comments/" + first.id,
        { text: "Private edited text", expectedVersion: 2 },
        readerCookie,
      )
    ).body.data.pending,
  ).toBe(true);
  expect(JSON.stringify((await get(list, "")).body.data)).not.toContain(
    "Private edited text",
  );
  expect((await moderate(first.id, "approve", 2)).status).toBe(409);
  expect((await moderate(first.id, "reject", 3)).status).toBe(204);
  expect((await moderate(first.id, "pin", 4)).status).toBe(204);
  expect(
    (
      await json("post", list, {
        text: "Visible reply with notifications disabled",
        replyToId: direct.body.data.id,
      })
    ).status,
  ).toBe(201);
  expect(
    (await get("/me/notifications", readerCookie)).body.data.items.map(
      (item: { message: string }) => item.message,
    ),
  ).toEqual(["Your comment was approved."]);
  expect(
    (await json("patch", "/me/preferences", { replies: true }, readerCookie))
      .status,
  ).toBe(200);
  const reply = await json("post", list, {
    text: "Visible author reply",
    replyToId: first.id,
  });
  expect(reply.body.data.status).toBe("APPROVED");
  const inbox = await get("/me/notifications", readerCookie);
  expect(inbox.headers["cache-control"]).toContain("no-store");
  const focused = await get(list + "?focus=" + reply.body.data.id, "");
  expect(focused.body.data).toMatchObject({
    focused: true,
    focusedReply: { text: "Visible author reply" },
    items: [expect.objectContaining({ id: first.id })],
  });
  expect(
    inbox.body.data.items.map((item: { message: string }) => item.message),
  ).toEqual(
    expect.arrayContaining([
      "Your comment was approved.",
      "Someone replied to your comment.",
    ]),
  );
  expect(
    (await get("/me/notifications", secondReader)).body.data.items,
  ).toEqual([]);
  expect(
    (
      await json(
        "patch",
        "/me/notifications/" + inbox.body.data.items[0].id,
        { read: true },
        secondReader,
      )
    ).status,
  ).toBe(404);
  const report = "/comments/" + first.id + "/reports";
  const reports = await Promise.all([
    json("post", report, { reasonCode: "SPAM" }, secondReader),
    json("post", report, { reasonCode: "ABUSE" }, secondReader),
  ]);
  expect(reports.map((r) => r.status).sort()).toEqual([200, 201]);
  const queue = (await get("/admin/reports")).body.data;
  expect(queue).toHaveLength(1);
  expect(queue[0]).not.toHaveProperty("reporterId");
  expect(
    (
      await json("patch", "/admin/reports/" + queue[0].id, {
        status: "RESOLVED",
        resolution: "Reviewed",
      })
    ).status,
  ).toBe(204);
  const reader = await authCollections(db).users.findOne({
    email: "reader@example.test",
  });
  expect(
    (
      await json("post", "/admin/readers/" + reader!._id + "/revoke-trust", {
        reason: "Review decision",
      })
    ).status,
  ).toBe(204);
  expect(
    (
      await json(
        "patch",
        "/comments/" + direct.body.data.id,
        { text: "Material edit after trust revocation", expectedVersion: 1 },
        readerCookie,
      )
    ).body.data.pending,
  ).toBe(true);
  expect((await moderate(direct.body.data.id, "approve", 2)).status).toBe(204);
  expect(
    (await json("post", list, { text: "Trust remains revoked" }, readerCookie))
      .body.data.status,
  ).toBe("PENDING");
  expect(
    (
      await json(
        "post",
        "/admin/readers/" + reader!._id + "/restrict-comments",
        { reason: "Review decision" },
      )
    ).status,
  ).toBe(204);
  expect(
    (await json("post", list, { text: "Restricted" }, readerCookie)).status,
  ).toBe(403);
  expect(
    (await json("delete", "/comments/" + first.id, {}, readerCookie)).status,
  ).toBe(204);
  const placeholder = (await get(list, "")).body.data.items.find(
    (item: { id: string }) => item.id === first.id,
  );
  expect(placeholder).toMatchObject({
    text: "",
    name: "",
    pinned: false,
    replies: 1,
    status: "DELETED",
  });
  expect(
    (await get("/comments/" + first.id + "/replies", "")).body.data[0],
  ).toMatchObject({ text: "Visible author reply", author: true });
  expect(
    (await get("/me/notifications", readerCookie)).body.data.items,
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        message: "This discussion update is unavailable.",
      }),
    ]),
  );
});
it("resumes bounded community account cleanup and anonymizes approved discussion text", async () => {
  const cookie = await newReader("CommunityDelete");
  const user = (await authCollections(db).users.findOne({
    email: "communitydelete@example.test",
  }))!;
  const row = await communityArticle("community-cleanup");
  const path = "/articles/" + row.id + "/comments";
  const pending = (
    await json("post", path, { text: "Public writing to retain" }, cookie)
  ).body.data;
  expect(
    (
      await json("post", "/admin/comments/" + pending.id + "/approve", {
        expectedVersion: 1,
        reason: "Verified comment",
      })
    ).status,
  ).toBe(204);
  expect(
    (
      await json(
        "patch",
        "/comments/" + pending.id,
        { text: "Private text to erase", expectedVersion: 2 },
        cookie,
      )
    ).status,
  ).toBe(200);
  const reminders = communityCollections(db);
  await reminders.bookmarks.insertMany(
    Array.from({ length: 101 }, () => ({
      userId: user._id,
      articleId: new mongo.ObjectId(),
      createdAt: new Date(),
    })),
  );
  expect((await get("/me/notifications", cookie)).body.data.items).toHaveLength(
    1,
  );
  const proof = (
    await json("post", "/me/reauth", { operation: "delete", password }, cookie)
  ).body.data.proof;
  expect(
    (await json("delete", "/me", { confirmation: "DELETE", proof }, cookie))
      .status,
  ).toBe(202);
  expect((await get("/me/library/saved", cookie)).status).toBe(401);
  let firstBatch = false;
  for (let index = 0; index < 15; index++) {
    await worker();
    const count = await reminders.bookmarks.countDocuments({
      userId: user._id,
    });
    if (count === 1) {
      firstBatch = true;
      expect(
        await authCollections(db).users.findOne({ _id: user._id }),
      ).toMatchObject({ status: "DELETING" });
    }
    if (count === 0) break;
  }
  expect(firstBatch).toBe(true);
  expect(await reminders.bookmarks.countDocuments({ userId: user._id })).toBe(
    0,
  );
  expect(
    await reminders.notifications.countDocuments({ recipientId: user._id }),
  ).toBe(0);
  expect(await authCollections(db).users.findOne({ _id: user._id })).toBeNull();
  const approved = await reminders.comments.findOne({
    _id: new mongo.ObjectId(pending.id),
  });
  expect(approved).toMatchObject({
    visibleText: "Public writing to retain",
    status: "APPROVED",
  });
  expect(approved).not.toHaveProperty("authorId");
  expect(approved).not.toHaveProperty("pendingText");
  expect((await get(path, "")).body.data.items[0]).toMatchObject({
    name: "Deleted reader",
    text: "Public writing to retain",
  });
});

it("fails closed for unavailable assets, missing preview references and revoked owners", async () => {
  const asset = (await upload(adminCookie)).body.data;
  const article = (await json("post", "/admin/articles")).body.data;
  const path = "/admin/articles/" + article.id;
  const assetId = new mongo.ObjectId(asset.id);
  const articleId = new mongo.ObjectId(article.id);
  const { assets, references } = mediaCollections(db);
  const saveCover = () =>
    json("patch", path, {
      expectedDraftVersion: 1,
      draft: { ...article.draft, coverAssetId: asset.id },
    });
  for (const status of ["PROCESSING", "DELETING"] as const) {
    await assets.updateOne({ _id: assetId }, { $set: { status } });
    expect((await saveCover()).status).toBe(422);
  }
  await assets.updateOne(
    { _id: assetId },
    { $set: { status: "READY", purpose: "BRAND" } },
  );
  expect((await saveCover()).status).toBe(422);
  await assets.updateOne({ _id: assetId }, { $set: { purpose: "ARTICLE" } });
  expect((await saveCover()).status).toBe(200);
  await references.deleteOne({ ownerId: articleId, ownerType: "DRAFT" });
  expect((await get(path + "/preview")).status).toBe(409);
  const raw = adminCookie.slice("__Host-blogsy_session=".length);
  const { sessions } = authCollections(db);
  const session = { tokenDigest: digest(raw) };
  const savedSession = (await sessions.findOne(session))!;
  const privatePath = "/admin/media/" + asset.id + "/private";
  expect((await get(privatePath + "?variant=999")).status).toBe(404);
  expect(
    (await get("/admin/media/" + new mongo.ObjectId() + "/private")).status,
  ).toBe(404);
  await sessions.updateOne(session, { $set: { idleExpiresAt: new Date(0) } });
  expect((await get(privatePath)).status).toBe(401);
  await sessions.updateOne(session, {
    $set: { idleExpiresAt: savedSession.idleExpiresAt, assurance: "PASSWORD" },
  });
  expect((await get(privatePath)).status).toBe(401);
  await sessions.updateOne(session, {
    $set: { assurance: "MFA" },
    $currentDate: { revokedAt: true },
  });
  expect((await get(path + "/preview")).status).toBe(401);
  expect((await get("/admin/media/" + asset.id + "/private")).status).toBe(401);
});
