import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { mongo } from "mongoose";
import { generate } from "otplib";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.ts";
import { administrator } from "../../src/modules/auth/admin.ts";
import { authRouter } from "../../src/modules/auth/http.ts";
import type { MailTransport } from "../../src/modules/auth/mail.ts";
import { provisionOwner } from "../../src/modules/auth/owner.ts";
import { createAuthService } from "../../src/modules/auth/service.ts";
import { loadAuthSettings } from "../../src/modules/auth/settings.ts";
import { authCollections, migrateAuth } from "../../src/modules/auth/store.ts";
import {
  communityCollections,
  migrateCommunity,
} from "../../src/modules/community/store.ts";
import { migrateEditorial } from "../../src/modules/editorial/store.ts";
import { processCommunication } from "../../src/modules/communication/jobs.ts";
import {
  communications,
  migrateCommunication,
  queueCommunication,
} from "../../src/modules/communication/store.ts";
import {
  addressKey,
  detachCommunication,
} from "../../src/modules/communication/subscriptions.ts";

const origin = "https://blogsy.example.test";
const name = "blogsy_v2_test_m5_" + randomBytes(4).toString("hex");
const secret = randomBytes(32);
const ownerEmail = "owner@example.test";
const password = "a long isolated test passphrase";
const settings = loadAuthSettings(
  {
    AUTH_TOTP_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    AUTH_RESEND_WEBHOOK_SECRET: "whsec_" + secret.toString("base64"),
    AUTH_MAIL_ALLOWLIST: ownerEmail,
  },
  false,
);
const cookie = (raw: string) => "__Host-blogsy_session=" + raw;

let client: mongo.MongoClient;
let db: mongo.Db;
let app: ReturnType<typeof createApp>;
let ownerCookie: string;
let readerCookie: string;
let otherCookie: string;
const get = (path: string, session = "") =>
  request(app)
    .get("/api/v1" + path)
    .set("Cookie", session);
async function mutate(
  method: "post" | "patch" | "delete",
  path: string,
  body: object,
  session = "",
) {
  const csrf = await get("/auth/csrf", session);
  const token = csrf.body.data.token as string;
  const cookies: unknown = csrf.headers["set-cookie"];
  const binding =
    session ||
    (Array.isArray(cookies) ? String(cookies[0]).split(";")[0]! : "");
  const agent = request(app);
  return agent[method]("/api/v1" + path)
    .set("Origin", origin)
    .set("X-CSRF-Token", token)
    .set("Cookie", binding)
    .send(body);
}
beforeAll(async () => {
  const uri = process.env.BLOGSY_TEST_MONGODB_URI;
  if (
    !uri ||
    !/^mongodb:\/\/(?:127\.0\.0\.1|localhost):\d+\/blogsy_v2_test\?replicaSet=[\w-]+$/.test(
      uri,
    )
  )
    throw Error("Use isolated loopback MongoDB.");
  client = new mongo.MongoClient(uri);
  db = client.db(name);
  await migrateAuth(db);
  await migrateCommunity(db);
  await migrateEditorial(db);
  await migrateCommunication(db);
  await provisionOwner(db, client, settings, { email: ownerEmail, password });
  const owner = administrator(db, client, settings);
  const challenge = (await owner.password(ownerEmail, password))!;
  const enrollment = await owner.enroll(challenge);
  ownerCookie = cookie(
    (
      await owner.verify(challenge, "enroll", {
        code: await generate({ secret: enrollment.secret }),
      })
    ).raw,
  );
  const auth = createAuthService(db, client, settings);
  async function reader(email: string) {
    await auth.register({ email, password, displayName: "Test reader" });
    const user = (await authCollections(db).users.findOneAndUpdate(
      { email },
      { $set: { emailVerifiedAt: new Date() } },
      { returnDocument: "after" },
    ))!;
    return cookie((await auth.establish(user))!);
  }
  readerCookie = await reader("reader@example.test");
  otherCookie = await reader("other@example.test");
  app = createApp({
    logger: pino({ level: "silent" }),
    isReady: async () => true,
    auth: authRouter({
      database: async () => ({ db, client }),
      origin,
      secure: true,
      settings,
    }),
    render: (_req, res) => {
      res.sendStatus(404);
    },
  });
}, 15_000);
afterAll(async () => {
  try {
    if (db?.databaseName === name) await db.dropDatabase();
  } finally {
    await client?.close();
  }
});

it("keeps suggestions and contact private and delivers an optional owner response notice", async () => {
  expect(
    (
      await mutate("post", "/feedback", {
        type: "ARTICLE_REQUEST",
        title: "Private topic",
        message: "Please cover SQLite.",
      })
    ).status,
  ).toBe(401);
  const created = await mutate(
    "post",
    "/feedback",
    {
      type: "ARTICLE_REQUEST",
      title: "Private topic",
      message: "Please cover SQLite.",
    },
    readerCookie,
  );
  expect(created.status).toBe(201);
  const id = created.body.data.id as string;
  expect((await get("/me/suggestions/" + id, otherCookie)).status).toBe(404);
  expect((await get("/admin/feedback", readerCookie)).status).toBe(401);
  expect(
    (await get("/me/notifications", ownerCookie)).body.data.items[0].href,
  ).toContain(id);
  expect(
    (
      await mutate(
        "patch",
        "/me/preferences",
        { feedbackEmail: true },
        readerCookie,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await mutate(
        "patch",
        "/admin/feedback/" + id,
        { expectedVersion: 1, status: "RESOLVED" },
        ownerCookie,
      )
    ).status,
  ).toBe(422);
  const response = await mutate(
    "patch",
    "/admin/feedback/" + id,
    {
      expectedVersion: 1,
      status: "UNDER_REVIEW",
      authorResponse: "I’ll review this.",
    },
    ownerCookie,
  );
  expect(response.status).toBe(200);
  expect(
    (
      await mutate(
        "patch",
        "/admin/feedback/" + id,
        { expectedVersion: 1, authorResponse: "Duplicate" },
        ownerCookie,
      )
    ).status,
  ).toBe(409);
  const own = await get("/me/suggestions/" + id, readerCookie);
  expect(own.body.data.responses).toHaveLength(1);
  const notice = (await get("/me/notifications", readerCookie)).body.data
    .items[0];
  expect(
    (
      await mutate(
        "patch",
        "/me/notifications/" + notice.id,
        { read: true },
        otherCookie,
      )
    ).status,
  ).toBe(404);
  expect(
    (await mutate("post", "/me/notifications/read-all", {}, readerCookie))
      .status,
  ).toBe(204);
  const sent: Parameters<MailTransport>[0][] = [];
  await processCommunication(db, client, settings, origin, async (message) => {
    sent.push(message);
    return { state: "SUCCEEDED" };
  });
  expect(sent.map(({ to, subject }) => [to, subject])).toEqual([
    ["reader@example.test", "An update on your Blogsy suggestion"],
  ]);
  expect(sent[0]?.text).not.toContain("Please cover SQLite.");
  const contact = {
    email: "reader@example.test",
    subject: "Private bug",
    message: "é".repeat(4000),
    kind: "BUG",
  };
  expect((await mutate("post", "/contact", contact, readerCookie)).status).toBe(
    202,
  );
  expect((await get("/admin/contact", readerCookie)).status).toBe(401);
  const inbox = (await get("/admin/contact", ownerCookie)).body.data.items;
  expect(inbox[0].subject).toBe(contact.subject);
  expect(
    (
      await mutate(
        "patch",
        "/admin/contact/" + inbox[0].id,
        { status: "RESOLVED" },
        ownerCookie,
      )
    ).status,
  ).toBe(200);
  const user = (await authCollections(db).users.findOne({
    email: contact.email,
  }))!;
  await client.withSession((session) =>
    session.withTransaction(() => detachCommunication(db, session, user._id)),
  );
  expect((await get("/me/suggestions/" + id, readerCookie)).status).toBe(404);
  expect(
    (await get("/admin/contact", ownerCookie)).body.data.items,
  ).toHaveLength(0);
});

it("confirms consent, freezes dispatch, suppresses duplicate and withdrawn sends, and reconciles signed provider events", async () => {
  const sent: Parameters<MailTransport>[0][] = [];
  let sendMode: "success" | "unknown" = "success";
  const transport: MailTransport = async (message) => {
    sent.push(message);
    if (message.key.startsWith("campaign-delivery:") && sendMode === "unknown")
      return { state: "NEEDS_REVIEW", lastError: "PROVIDER_UNCERTAIN" };
    return { state: "SUCCEEDED", providerId: "mail-" + String(sent.length) };
  };
  const tick = () =>
    processCommunication(db, client, settings, origin, transport);
  async function subscribe(email: string, repeatRequest = true) {
    const input = { email, consent: true };
    if (repeatRequest)
      expect(
        (await mutate("post", "/newsletter/subscribe", input)).status,
      ).toBe(202);
    expect((await mutate("post", "/newsletter/subscribe", input)).status).toBe(
      202,
    );
    await tick();
    const raw = sent
      .filter((entry) => entry.to === email)
      .at(-1)
      ?.text.match(/#token=([\w-]{43})/)?.[1];
    expect(raw).toBeTruthy();
    expect(
      (await mutate("post", "/newsletter/confirm", { token: raw })).status,
    ).toBe(200);
    expect(
      (await mutate("post", "/newsletter/confirm", { token: raw })).status,
    ).toBe(422);
  }
  expect(
    (
      await mutate("post", "/newsletter/subscribe", {
        email: "consent@example.test",
        consent: false,
      })
    ).status,
  ).toBe(422);
  await subscribe("reader@example.test");
  await subscribe("other@example.test", false);
  expect((await get("/me/newsletter", readerCookie)).body.data.status).toBe(
    "ACTIVE",
  );
  const campaignRoot = "/admin/newsletter/campaigns";
  const message = "é".repeat(12_000);
  const created = await mutate(
    "post",
    campaignRoot,
    { subject: "Issue one", message },
    ownerCookie,
  );
  expect(created.status).toBe(201);
  const path = campaignRoot + "/" + created.body.data.id;
  expect((await get(path, ownerCookie)).body.data.preview.message).toBe(
    message,
  );
  expect(
    (
      await mutate(
        "post",
        path + "/test",
        {
          expectedVersion: 1,
          recipient: "reader@example.test",
          requestKey: randomUUID(),
        },
        ownerCookie,
      )
    ).status,
  ).toBe(422);
  expect(
    (
      await mutate(
        "post",
        path + "/test",
        { expectedVersion: 1, recipient: ownerEmail, requestKey: randomUUID() },
        ownerCookie,
      )
    ).status,
  ).toBe(202);
  await tick();
  expect(sent.at(-1)?.key).toMatch(/^campaign-test:/);
  const dispatch = {
    expectedVersion: 1,
    confirm: true,
    requestKey: randomUUID(),
  };
  expect(
    (
      await mutate(
        "post",
        path + "/dispatch",
        { ...dispatch, confirm: false },
        ownerCookie,
      )
    ).status,
  ).toBe(422);
  expect(
    (await mutate("post", path + "/dispatch", dispatch, ownerCookie)).status,
  ).toBe(202);
  expect(
    (await mutate("post", path + "/dispatch", dispatch, ownerCookie)).status,
  ).toBe(202);
  expect(
    (
      await mutate(
        "patch",
        path,
        { expectedVersion: 1, subject: "Changed", message: "Changed" },
        ownerCookie,
      )
    ).status,
  ).toBe(409);
  expect(
    (
      await mutate(
        "patch",
        "/me/newsletter",
        { action: "unsubscribe" },
        otherCookie,
      )
    ).status,
  ).toBe(200);
  sendMode = "unknown";
  await tick();
  await tick();
  await tick();
  const marketing = sent.filter(({ key }) =>
    key.startsWith("campaign-delivery:"),
  );
  expect(marketing).toHaveLength(1);
  expect(marketing[0]?.to).toBe("reader@example.test");
  expect(
    (await get(path + "/deliveries", ownerCookie)).body.data.counts.UNKNOWN,
  ).toBe(1);
  const deliveryId = marketing[0]!.tags![0]!.value;
  const endpoint = marketing[0]!.headers!["List-Unsubscribe"]!.slice(1, -1);
  const token = new URL(endpoint).searchParams.get("token")!;
  expect((await get("/newsletter/unsubscribe?token=" + token)).status).toBe(
    303,
  );
  expect((await get("/me/newsletter", readerCookie)).body.data.status).toBe(
    "ACTIVE",
  );
  const oneClick = () =>
    request(app)
      .post("/api/v1/newsletter/unsubscribe?token=" + token)
      .type("form")
      .send({ "List-Unsubscribe": "One-Click" });
  expect((await oneClick()).status).toBe(204);
  expect((await oneClick()).status).toBe(204);
  expect((await get("/me/newsletter", readerCookie)).body.data.status).toBe(
    "UNSUBSCRIBED",
  );
  async function event(
    id: string,
    type: string,
    valid = true,
    delivery = {
      provider: "resend-789",
      recipient: "reader@example.test",
      id: deliveryId,
    },
  ) {
    const raw = JSON.stringify({
      type,
      data: {
        email_id: delivery.provider,
        to: [delivery.recipient],
        tags: { blogsy_delivery: delivery.id },
      },
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", secret)
      .update(id + "." + ts + "." + raw)
      .digest("base64");
    return request(app)
      .post("/api/v1/webhooks/resend")
      .set("Content-Type", "application/json")
      .set("svix-id", id)
      .set("svix-timestamp", ts)
      .set("svix-signature", "v1," + (valid ? signature : signature.slice(1)))
      .send(raw);
  }
  expect((await event("msg_bad", "email.delivered", false)).status).toBe(400);
  expect((await event("msg_failed", "email.failed")).status).toBe(204);
  await tick();
  expect((await get(path, ownerCookie)).body.data.status).toBe(
    "PARTIAL_FAILED",
  );
  expect((await event("msg_delivered", "email.delivered")).status).toBe(204);
  expect((await event("msg_delivered", "email.delivered")).status).toBe(204);
  expect((await event("msg_sent", "email.sent")).status).toBe(204);
  await tick();
  expect(
    (await get(path + "/deliveries", ownerCookie)).body.data.counts.DELIVERED,
  ).toBe(1);
  expect((await get(path, ownerCookie)).body.data.status).toBe("COMPLETED");
  expect(await communications(db).events.countDocuments()).toBe(3);
  expect((await event("msg_bounce", "email.bounced")).status).toBe(204);
  expect((await get("/me/newsletter", readerCookie)).body.data.status).toBe(
    "SUPPRESSED",
  );
  await tick();
  expect(
    (await get(path + "/deliveries", ownerCookie)).body.data.counts.FAILED,
  ).toBe(1);
  expect((await get("/me/newsletter", readerCookie)).body.data.status).toBe(
    "SUPPRESSED",
  );
  await subscribe("other@example.test");
  const proof = (
    await mutate(
      "post",
      "/me/reauth",
      { operation: "delete", password },
      otherCookie,
    )
  ).body.data.proof;
  expect(
    (
      await mutate(
        "delete",
        "/me",
        { confirmation: "DELETE", proof },
        otherCookie,
      )
    ).status,
  ).toBe(202);
  const stopped = await communications(db).subscribers.findOne({
    addressKey: addressKey(settings, "other@example.test"),
  });
  expect(stopped?.status).toBe("UNSUBSCRIBED");
  expect(stopped?.email).toBeUndefined();
  expect((await get("/me/newsletter", otherCookie)).status).toBe(401);
  const analytics = await get("/admin/analytics", ownerCookie);
  expect(analytics.status).toBe(200);
  expect(analytics.body.data.timeline.at(-1)).toMatchObject({
    subscribersConfirmed: 3,
    activeSubscriptionsEnded: 3,
    verifiedReadersDeleted: 1,
  });
  expect(analytics.body.data.newsletter).toMatchObject({ FAILED: 1 });

  const { campaigns, deliveries } = communications(db);
  const campaignId = new mongo.ObjectId(created.body.data.id);
  const second = await deliveries.findOneAndUpdate(
    { campaignId, subscriptionId: stopped!._id },
    {
      $set: {
        status: "UNKNOWN",
        attempted: true,
        attempts: 1,
        providerId: "resend-second",
        consentVersion: 1,
        runAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  // Simulate two uncertain sends from the same campaign and overlapping manual
  // and background reconciliation. The test transport must get no resend.
  await deliveries.updateOne(
    { _id: new mongo.ObjectId(deliveryId) },
    {
      $set: { status: "UNKNOWN" },
      $unset: { eventRank: "", lastError: "" },
    },
  );
  await campaigns.updateOne(
    { _id: campaignId },
    { $set: { reconciliationVersion: 0 } },
  );
  expect((await event("msg_recovered", "email.delivered")).status).toBe(204);
  expect(
    (
      await event("msg_recovered_second", "email.delivered", true, {
        provider: "resend-second",
        recipient: "other@example.test",
        id: String(second!._id),
      })
    ).status,
  ).toBe(204);
  const deliveryAttempts = sent.filter(({ key }) =>
    key.startsWith("campaign-delivery:"),
  ).length;
  const reconciliation = await Promise.all([
    mutate("post", "/admin/jobs/reconcile", { confirm: true }, ownerCookie),
    tick(),
  ]);
  expect(reconciliation[0].status).toBe(200);
  expect(await campaigns.findOne({ _id: campaignId })).toMatchObject({
    status: "COMPLETED",
    reconciliationVersion: 2,
  });
  expect(
    sent.filter(({ key }) => key.startsWith("campaign-delivery:")),
  ).toHaveLength(deliveryAttempts);
});

it.each(["PUBLICATION", "NOTICE"] as const)(
  "retries %s when article visibility cannot be checked",
  async (kind) => {
    const { jobs } = communications(db);
    const articleId = new mongo.ObjectId();
    let target = articleId;
    if (kind === "NOTICE") {
      const { comments, notifications } = communityCollections(db);
      const reader = (await authCollections(db).users.findOne({
        email: "reader@example.test",
      }))!;
      const comment = await comments.insertOne({
        articleId,
        authorRoleSnapshot: "ADMIN",
        rootId: null,
        status: "APPROVED",
        visibleText: "Synthetic reply",
        version: 1,
        createdAt: new Date(),
      });
      target = (
        await notifications.insertOne({
          recipientId: reader._id,
          targetId: comment.insertedId,
          type: "REPLY",
          dedupeKey: "reply:" + comment.insertedId,
          createdAt: new Date(),
          expiresAt: new Date(Date.now() + 60_000),
        })
      ).insertedId;
    }
    const id = await client.withSession((session) =>
      queueCommunication(
        db,
        kind,
        "visibility-test:" + target,
        target,
        session,
      ),
    );
    const makeDue = () =>
      jobs.updateOne({ _id: id }, { $set: { runAt: new Date(0) } });
    await makeDue();
    const transport = vi.fn<MailTransport>().mockResolvedValue({
      state: "SUCCEEDED",
    });
    const lookup = vi
      .spyOn(mongo.AggregationCursor.prototype, "toArray")
      .mockRejectedValueOnce(new Error("Temporary article lookup failure"));
    try {
      await processCommunication(db, client, settings, origin, transport);
      expect(lookup).toHaveBeenCalled();
    } finally {
      lookup.mockRestore();
    }
    const deferred = await jobs.findOne({ _id: id });
    expect(deferred).toMatchObject({
      state: "RETRY",
      lastError: "PROCESSING_RETRY",
      attempts: 1,
    });
    expect(deferred?.runAt.getTime()).toBeGreaterThan(Date.now());
    expect(deferred?.claimToken).toBeUndefined();
    await makeDue();
    await processCommunication(db, client, settings, origin, transport);
    expect(await jobs.findOne({ _id: id })).toMatchObject({
      state: kind === "NOTICE" ? "CANCELLED" : "SUCCEEDED",
    });
    expect(transport).not.toHaveBeenCalled();
  },
);

it("backs off after a confirmed throttle, uses the same delivery key, and cancels queued work", async () => {
  const email = "retry@example.test";
  const { subscribers, deliveries } = communications(db);
  await subscribers.insertOne({
    addressKey: addressKey(settings, email),
    email,
    status: "ACTIVE",
    version: 1,
    source: "PUBLIC",
    requestedAt: new Date(Date.now() - 1000),
    confirmedAt: new Date(Date.now() - 1000),
  });
  const root = "/admin/newsletter/campaigns";
  const keys: string[] = [];
  let throttle = true;
  const tick = () =>
    processCommunication(db, client, settings, origin, async (message) => {
      keys.push(message.key);
      return throttle
        ? { state: "RETRY", lastError: "PROVIDER_THROTTLED", retryAfter: 60 }
        : { state: "SUCCEEDED", providerId: "retry-confirmed" };
    });
  async function draft() {
    const created = await mutate(
      "post",
      root,
      { subject: "Retry or cancel", message: "An example newsletter." },
      ownerCookie,
    );
    const id = String(created.body.data.id);
    expect(
      (
        await mutate(
          "post",
          root + "/" + id + "/dispatch",
          { expectedVersion: 1, requestKey: randomUUID(), confirm: true },
          ownerCookie,
        )
      ).status,
    ).toBe(202);
    return id;
  }
  const id = await draft();
  await tick();
  const pending = await deliveries.findOne({
    campaignId: new mongo.ObjectId(id),
    status: "QUEUED",
  });
  expect(pending?.runAt.getTime()).toBeGreaterThan(Date.now() + 30_000);
  await tick();
  expect(keys).toHaveLength(1);
  await deliveries.updateOne(
    { _id: pending!._id },
    { $set: { runAt: new Date() } },
  );
  throttle = false;
  await tick();
  expect(keys).toEqual([keys[0], keys[0]]);
  expect(
    (await get(root + "/" + id + "/deliveries", ownerCookie)).body.data.counts
      .ACCEPTED,
  ).toBe(1);
  const cancelled = await draft();
  expect(
    (
      await mutate(
        "post",
        root + "/" + cancelled + "/cancel",
        { confirm: true },
        ownerCookie,
      )
    ).status,
  ).toBe(200);
  await tick();
  expect(keys).toHaveLength(2);
  expect(
    (await get(root + "/" + cancelled, ownerCookie)).body.data.status,
  ).toBe("CANCELLED");
  const interrupted = await draft();
  throttle = true;
  await tick();
  const changed = await deliveries.updateOne(
    { campaignId: new mongo.ObjectId(interrupted), status: "QUEUED" },
    {
      $set: {
        status: "SENDING",
        attempted: false,
        attempts: 5,
        leaseUntil: new Date(0),
      },
    },
  );
  expect(changed.modifiedCount).toBe(1);
  await tick();
  expect(keys).toHaveLength(3);
  expect(
    (await get(root + "/" + interrupted, ownerCookie)).body.data.status,
  ).toBe("PARTIAL_FAILED");
});
