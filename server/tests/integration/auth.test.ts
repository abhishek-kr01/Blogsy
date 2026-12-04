import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import mongoose from "mongoose";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.ts";
import {
  decryptToken,
  digest,
  opaqueToken,
} from "../../src/modules/auth/crypto.ts";
import { authRouter, limitRequests } from "../../src/modules/auth/http.ts";
import { processAuthMail } from "../../src/modules/auth/mail.ts";
import {
  authorize,
  createAuthService,
} from "../../src/modules/auth/service.ts";
import { loadAuthSettings } from "../../src/modules/auth/settings.ts";
import { authCollections, migrateAuth } from "../../src/modules/auth/store.ts";
import type { Purpose } from "../../src/modules/auth/store.ts";

const origin = "https://blogsy.example.test";
const password = "tree house with space";
const clientUri = process.env.BLOGSY_TEST_MONGODB_URI;
const settings = loadAuthSettings({}, false);
const dbName = "blogsy_v2_test_auth_" + randomBytes(6).toString("hex");
const logger = pino({ level: "silent" });
let db: mongoose.mongo.Db;
let client: mongoose.mongo.MongoClient;
let app: ReturnType<typeof createApp>;
let collections: ReturnType<typeof authCollections>;

beforeAll(async () => {
  if (!clientUri)
    throw new Error(
      "Set BLOGSY_TEST_MONGODB_URI to an isolated loopback replica set.",
    );
  const uri = new URL(clientUri);
  if (
    uri.protocol !== "mongodb:" ||
    !["127.0.0.1", "localhost"].includes(uri.hostname) ||
    uri.pathname !== "/blogsy_v2_test"
  ) {
    throw new Error(
      "Authentication integration tests require the isolated loopback test replica set.",
    );
  }
  client = new mongoose.mongo.MongoClient(clientUri, {
    serverSelectionTimeoutMS: 4_000,
  });
  db = client.db(dbName);
  const topology = await client.db("admin").command({ hello: 1 });
  expect(topology.setName).toEqual(expect.any(String));
  await migrateAuth(db);
  await migrateAuth(db);
  collections = authCollections(db);
  app = createApp({
    logger,
    auth: authRouter({
      database: async () => ({ db, client }),
      origin,
      secure: true,
      settings,
    }),
    isReady: async () => true,
    render: (_request, response) => {
      response.sendStatus(404);
    },
  });
}, 12_000);

afterAll(async () => {
  try {
    if (collections && db.databaseName === dbName) await db.dropDatabase();
  } finally {
    await client?.close();
  }
});

function unique() {
  return randomUUID() + "@example.test";
}
function cookies(response: request.Response): string[] {
  const value: unknown = response.headers["set-cookie"];
  return Array.isArray(value) ? (value as string[]) : [];
}
function getSession(response: request.Response) {
  return cookies(response)
    .find((value) => value.startsWith("__Host-blogsy_session="))
    ?.split(";")[0];
}
async function bootstrap(session?: string) {
  const csrf = await request(app)
    .get("/api/v1/auth/csrf")
    .set("Cookie", session ?? "");
  expect(csrf.status).toBe(200);
  expect(csrf.headers["cache-control"]).toContain("no-store");
  return {
    token: csrf.body.data.token as string,
    cookie: session ?? cookies(csrf)[0]?.split(";")[0] ?? "",
  };
}
async function post(path: string, body: object, session?: string) {
  const csrf = await bootstrap(session);
  return request(app)
    .post("/api/v1/auth/" + path)
    .set({ Origin: origin, Cookie: csrf.cookie, "X-CSRF-Token": csrf.token })
    .send(body);
}
async function queuedToken(email: string, kind: Purpose) {
  const user = await collections.users.findOne({ emailNormalized: email });
  expect(user).not.toBeNull();
  const job = await collections.jobs.findOne(
    { "payload.userId": user?._id, "payload.kind": kind },
    { sort: { _id: -1 } },
  );
  if (!job?.payload?.encryptedToken || !job.payload.tokenId)
    throw new Error("Missing encrypted delivery payload");
  const raw = decryptToken(
    settings.encryptionKey,
    settings.keyId,
    job.businessKey,
    job.payload.encryptedToken,
  );
  const record = await collections.tokens.findOne({ _id: job.payload.tokenId });
  expect(record?.tokenDigest).toBe(digest(raw));
  expect(JSON.stringify(job)).not.toContain(raw);
  return { raw, user, job };
}
async function register(email: string) {
  return post("register", { displayName: "Test reader", email, password });
}
async function verified(email: string) {
  expect((await register(email)).status).toBe(202);
  const token = await queuedToken(email, "VERIFY_EMAIL");
  expect(
    (await post("verify-email", { token: token.raw, password })).status,
  ).toBe(200);
  return token.user!;
}

it("rolls registration, token and email job back together after a rejected job insert", async () => {
  const email = unique();
  await db.command({
    collMod: "jobs",
    validator: { type: { $eq: "NO_MATCH" } },
  });
  try {
    expect((await register(email)).status).toBe(500);
    expect(
      await collections.users.findOne({ emailNormalized: email }),
    ).toBeNull();
    expect(await collections.tokens.countDocuments()).toBe(0);
    expect(await collections.jobs.countDocuments()).toBe(0);
  } finally {
    await db.command({ collMod: "jobs", validator: {} });
  }
});

it("validates registration, rejects role escalation and enforces normalized email under concurrency", async () => {
  const email = unique();
  expect(
    (
      await post("register", {
        displayName: "Reader",
        email,
        password: "too short",
      })
    ).status,
  ).toBe(422);
  expect(
    (
      await post("register", {
        displayName: "Reader",
        email,
        password,
        role: "ADMIN",
      })
    ).status,
  ).toBe(422);
  const [first, second] = await Promise.all([
    register(email),
    register("  " + email.toUpperCase() + "  "),
  ]);
  expect([first.status, second.status]).toEqual([202, 202]);
  expect(first.body).toEqual(second.body);
  const job = await queuedToken(email, "VERIFY_EMAIL");
  expect(job.user?.role).toBe("READER");
  expect(job.user?.passwordHash).toMatch(/^argon2id-v1\./);
  expect(job.user?.passwordHash).not.toContain(password);
  expect(job.user?.emailVerifiedAt).toBeUndefined();
  expect(
    await collections.users.countDocuments({ emailNormalized: email }),
  ).toBe(1);
  expect(
    await collections.jobs.countDocuments({ "payload.userId": job.user?._id }),
  ).toBe(1);
  expect((await post("login", { email, password })).status).toBe(401);
});

it("protects unsafe requests with origin, content type and pre-auth CSRF checks", async () => {
  const email = unique();
  const { token, cookie } = await bootstrap();
  const send = () => request(app).post("/api/v1/auth/forgot-password");
  expect((await send().set("Origin", origin).send({ email })).status).toBe(403);
  expect(
    (
      await send()
        .set({
          Origin: "https://other.example.test",
          Cookie: cookie,
          "X-CSRF-Token": token,
        })
        .send({ email })
    ).status,
  ).toBe(403);
  expect(
    (
      await send()
        .set({ Origin: origin, Cookie: cookie, "X-CSRF-Token": opaqueToken() })
        .send({ email })
    ).status,
  ).toBe(403);
  expect(
    (
      await send()
        .set({
          Origin: origin,
          Cookie: cookie,
          "X-CSRF-Token": token,
          "Content-Type": "text/plain",
        })
        .send("test")
    ).status,
  ).toBe(415);
  expect(
    (
      await send()
        .set({
          Origin: origin,
          Cookie: cookie,
          "X-CSRF-Token": token,
          "Content-Type": "application/json",
        })
        .send("{")
    ).status,
  ).toBe(422);
  const authHeaders = { Origin: origin, Cookie: cookie, "X-CSRF-Token": token };
  expect(
    (
      await send()
        .set(authHeaders)
        .send({ email: "a".repeat(4_500) })
    ).status,
  ).toBe(413);
  expect(
    (
      await send()
        .set(authHeaders)
        .send({ email: { $ne: null } })
    ).status,
  ).toBe(422);
});

it("verifies only an eligible reader using the right token once and resends neutrally", async () => {
  const email = unique();
  expect((await register(email)).status).toBe(202);
  const first = await queuedToken(email, "VERIFY_EMAIL");
  await collections.tokens.updateOne(
    { tokenDigest: digest(first.raw) },
    { $set: { expiresAt: new Date(0) } },
  );
  expect(
    (await post("verify-email", { token: first.raw, password })).status,
  ).toBe(422);
  expect((await post("resend-verification", { email })).body).toEqual(
    (await post("resend-verification", { email: unique() })).body,
  );
  const { raw } = await queuedToken(email, "VERIFY_EMAIL");
  expect((await post("verify-email", { token: raw })).status).toBe(422);
  expect(
    (
      await post("verify-email", {
        token: raw,
        password: "a different passphrase",
      })
    ).status,
  ).toBe(422);
  expect(
    (await collections.users.findOne({ emailNormalized: email }))
      ?.emailVerifiedAt,
  ).toBeUndefined();
  expect(
    (await post("reset-password", { token: raw, newPassword: password }))
      .status,
  ).toBe(422);
  expect(
    (await post("verify-email", { token: opaqueToken(), password })).status,
  ).toBe(422);
  const outcomes = await Promise.all([
    post("verify-email", { token: raw, password }),
    post("verify-email", { token: raw, password }),
  ]);
  expect(outcomes.map((response) => response.status).sort()).toEqual([
    200, 422,
  ]);
  const before = await collections.jobs.countDocuments({
    "payload.userId": first.user?._id,
  });
  expect((await post("resend-verification", { email })).status).toBe(202);
  expect(
    await collections.jobs.countDocuments({
      "payload.userId": first.user?._id,
    }),
  ).toBe(before);
  expect((await post("resend-verification", { email })).status).toBe(202);
  const limited = await post("resend-verification", { email });
  expect(limited.status).toBe(429);
  expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
});

it("lets a mailbox owner replace a credential from an unverified registration", async () => {
  await collections.rates.deleteMany({});
  const email = unique();
  const ownedPassword = "passphrase chosen by mailbox owner";
  expect((await register(email)).status).toBe(202);
  const verification = await queuedToken(email, "VERIFY_EMAIL");
  expect((await post("forgot-password", { email })).status).toBe(202);
  const recovery = await queuedToken(email, "RESET_PASSWORD");
  expect(
    (
      await post("reset-password", {
        token: recovery.raw,
        newPassword: ownedPassword,
      })
    ).status,
  ).toBe(200);
  expect(
    (await post("verify-email", { token: verification.raw, password })).status,
  ).toBe(422);
  expect((await post("login", { email, password })).status).toBe(401);
  expect((await post("login", { email, password: ownedPassword })).status).toBe(
    200,
  );
});

it("does not renew a session that expires or is revoked between the read and the renewal", async () => {
  await collections.rates.deleteMany({});
  const email = unique();
  await verified(email);
  const service = createAuthService(db, client, settings);
  const updateOne = mongoose.mongo.Collection.prototype.updateOne;
  for (const field of [
    "idleExpiresAt",
    "absoluteExpiresAt",
    "revokedAt",
  ] as const) {
    const signedIn = getSession(await post("login", { email, password }));
    expect(signedIn).toBeDefined();
    const raw = signedIn!.split("=")[1]!;
    const key = { tokenDigest: digest(raw) };
    const revoked = field === "revokedAt";
    const changed = new Date(Date.now() + (revoked ? 0 : 1000));
    await collections.sessions.updateOne(key, {
      $set: {
        lastSeenAt: new Date(Date.now() - 10 * 60_000),
        ...(revoked ? {} : { [field]: changed }),
      },
    });
    const renewal = vi
      .spyOn(mongoose.mongo.Collection.prototype, "updateOne")
      .mockImplementationOnce(async function (
        this: mongoose.mongo.Collection,
        ...args
      ) {
        if (revoked)
          await updateOne.call(collections.sessions, key, {
            $set: { revokedAt: changed },
          });
        else await setTimeout(Math.max(0, changed.getTime() - Date.now()) + 30);
        return updateOne.call(this, ...args);
      });
    try {
      expect(await service.current(raw)).toBeNull();
      expect(renewal).toHaveBeenCalledOnce();
      expect((await collections.sessions.findOne(key))?.[field]).toEqual(
        changed,
      );
      expect(await service.current(raw)).toBeNull();
    } finally {
      renewal.mockRestore();
    }
  }
}, 10_000);

it("ignores client-forwarded addresses at the default trust boundary", async () => {
  await collections.rates.deleteMany({});
  const csrf = await bootstrap();
  for (let attempt = 1; attempt <= 6; attempt++) {
    const result = await request(app)
      .post("/api/v1/auth/register")
      .set({
        Origin: origin,
        Cookie: csrf.cookie,
        "X-CSRF-Token": csrf.token,
        "X-Forwarded-For": "192.0.2." + attempt,
      })
      .send({ email: unique(), displayName: "Reader", password });
    expect(result.status).toBe(attempt <= 5 ? 202 : 429);
  }
  await collections.rates.deleteMany({});
});

it("rotates a reader session, protects the DTO, revokes logout, and denies inactive and administrator sessions", async () => {
  // Start the next network window explicitly for a repeatable per-suite test.
  await collections.rates.deleteMany({});
  const email = unique();
  const user = await verified(email);
  expect(
    (await post("login", { email, password: "incorrect password" })).status,
  ).toBe(401);
  const login = await post("login", {
    email,
    password,
    returnTo: "//external.example.test",
  });
  expect(login.status).toBe(200);
  expect(login.body.data.returnTo).toBe("/my-library");
  const session = getSession(login);
  expect(session).toBeDefined();
  const cookie = cookies(login).find((value) =>
    value.startsWith("__Host-blogsy_session="),
  );
  expect(cookie).toMatch(/Path=\/;.*HttpOnly; Secure; SameSite=Lax/i);
  expect(cookie).not.toMatch(/Domain=/i);
  const me = () => request(app).get("/api/v1/me").set("Cookie", session!);
  const profile = await me();
  expect(profile.body.data).toEqual({
    id: user._id.toHexString(),
    displayName: "Test reader",
    email,
    emailVerified: true,
    status: "ACTIVE",
    role: "READER",
    assurance: "VERIFIED_READER",
    notificationPreferences: { replies: false },
  });
  const secured = await bootstrap(session);
  const guest = await bootstrap();
  expect(guest.token).not.toBe(secured.token);
  expect(
    (
      await request(app)
        .post("/api/v1/auth/logout")
        .set({ Origin: origin, Cookie: session!, "X-CSRF-Token": guest.token })
        .send({})
    ).status,
  ).toBe(403);
  const rotated = await post("login", { email, password }, session);
  expect(rotated.status).toBe(200);
  expect(getSession(rotated)).not.toBe(session);
  expect((await me()).status).toBe(401);
  expect((await post("logout", {}, getSession(rotated))).status).toBe(204);
  expect(
    (await request(app).get("/api/v1/me").set("Cookie", getSession(rotated)!))
      .status,
  ).toBe(401);

  const fresh = getSession(await post("login", { email, password }));
  const stored = await collections.sessions.findOne({
    tokenDigest: digest(fresh!.split("=")[1]!),
  });
  expect(stored).not.toBeNull();
  expect(
    authorize(
      { user: { ...user, emailVerifiedAt: new Date() }, session: stored! },
      "READER",
      new mongoose.mongo.ObjectId(),
    ),
  ).toBe("FORBIDDEN");
  expect(
    authorize(
      {
        user: { ...user, role: "ADMIN", emailVerifiedAt: new Date() },
        session: stored!,
      },
      "ADMIN",
    ),
  ).toBe("MFA_REQUIRED");
  await collections.users.updateOne(
    { _id: user._id },
    { $set: { status: "SUSPENDED" } },
  );
  const asFresh = () => request(app).get("/api/v1/me").set("Cookie", fresh!);
  expect((await asFresh()).status).toBe(401);
  await collections.users.updateOne(
    { _id: user._id },
    { $set: { status: "ACTIVE", role: "ADMIN" } },
  );
  expect((await asFresh()).status).toBe(401);
  expect((await post("login", { email, password })).status).toBe(401);
  await collections.users.updateOne(
    { _id: user._id },
    { $set: { role: "READER" } },
  );
  await collections.sessions.updateOne(
    { _id: stored?._id },
    { $set: { idleExpiresAt: new Date(0) } },
  );
  expect((await asFresh()).status).toBe(401);
});

it("uses single-use recovery, rolls password and revocation forward together, and avoids account discovery", async () => {
  await collections.rates.deleteMany({});
  const email = unique();
  const user = await verified(email);
  const oldSession = getSession(await post("login", { email, password }));
  expect((await post("forgot-password", { email })).body).toEqual(
    (await post("forgot-password", { email: unique() })).body,
  );
  const expired = await queuedToken(email, "RESET_PASSWORD");
  await collections.tokens.updateOne(
    { tokenDigest: digest(expired.raw) },
    { $set: { expiresAt: new Date(0) } },
  );
  expect(
    (
      await post("reset-password", {
        token: expired.raw,
        newPassword: password,
      })
    ).status,
  ).toBe(422);
  expect((await post("forgot-password", { email })).status).toBe(202);
  const { raw } = await queuedToken(email, "RESET_PASSWORD");
  expect((await post("verify-email", { token: raw, password })).status).toBe(
    422,
  );
  const newPassword = "a new and longer password";
  const results = await Promise.all([
    post("reset-password", { token: raw, newPassword }),
    post("reset-password", { token: raw, newPassword }),
  ]);
  expect(results.map(({ status }) => status).sort()).toEqual([200, 422]);
  expect(
    (await request(app).get("/api/v1/me").set("Cookie", oldSession!)).status,
  ).toBe(401);
  expect((await post("login", { email, password })).status).toBe(401);
  expect((await post("login", { email, password: newPassword })).status).toBe(
    200,
  );
  expect(
    await collections.jobs.countDocuments({
      "payload.userId": user._id,
      "payload.kind": "PASSWORD_CHANGED",
    }),
  ).toBe(1);
});

it("keeps durable counters atomic across concurrent calls and enforces the logical expiry", async () => {
  const scope = "atomic-" + randomUUID();
  const now = Math.floor(Date.now() / 60_000) * 60_000 + 123 + 60_000;
  const subjects: [string, number][] = [["email:" + unique(), 3]];
  const limit = (time: number) =>
    limitRequests(db, settings.rateKey, scope, subjects, 60_000, time);
  const attempts = await Promise.all(
    Array.from({ length: 12 }, () => limit(now)),
  );
  expect(attempts.filter((retry) => retry === 0)).toHaveLength(3);
  expect(attempts.filter((retry) => retry === 60)).toHaveLength(9);
  expect(await limit(now + 60_000)).toBe(0);
});

it("recovers unstarted claims, retries throttles, fences claiming, purges terminal secrets and isolates uncertain sends", async () => {
  await collections.rates.deleteMany({});
  // Earlier tests used the route level queue without a worker.
  await collections.jobs.updateMany(
    { state: "READY" },
    { $set: { state: "CANCELLED" }, $unset: { payload: "" } },
  );
  const email = unique();
  await register(email);
  const { raw, job } = await queuedToken(email, "VERIFY_EMAIL");
  await collections.jobs.updateOne(
    { _id: job._id },
    {
      $set: {
        state: "RUNNING",
        leaseUntil: new Date(0),
        claimToken: "stale",
        attempts: 1,
      },
    },
  );
  const process = (transport: Parameters<typeof processAuthMail>[3]) =>
    processAuthMail(db, settings, origin, transport);
  let sends = 0;
  const results = await Promise.all([
    process(async (mail) => {
      sends++;
      expect(mail.text).toContain("#token=" + raw);
      expect(mail.to).toBe(email);
      return { state: "RETRY", lastError: "PROVIDER_THROTTLED" };
    }),
    process(async () => {
      sends++;
      return { state: "RETRY", lastError: "PROVIDER_THROTTLED" };
    }),
  ]);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(sends).toBe(1);
  expect((await collections.jobs.findOne({ _id: job._id }))?.state).toBe(
    "RETRY",
  );
  await collections.jobs.updateOne(
    { _id: job._id },
    { $set: { runAt: new Date(0) } },
  );
  await process(async () => ({
    state: "NEEDS_REVIEW",
    lastError: "PROVIDER_UNCERTAIN",
  }));
  const review = await collections.jobs.findOne({ _id: job._id });
  expect(review?.state).toBe("NEEDS_REVIEW");
  expect(review?.payload).toBeUndefined();
  expect(
    await process(async () => {
      throw new Error("Uncertain sends are never retried");
    }),
  ).toBe(false);

  const second = unique();
  await register(second);
  const interrupted = (await queuedToken(second, "VERIFY_EMAIL")).job;
  await collections.jobs.updateOne(
    { _id: interrupted._id },
    {
      $set: {
        state: "RUNNING",
        providerAttempted: true,
        leaseUntil: new Date(0),
      },
    },
  );
  expect(
    await process(async () => {
      throw new Error("An interrupted send is uncertain");
    }),
  ).toBe(false);
  expect(
    await collections.jobs.findOne({ _id: interrupted._id }),
  ).toMatchObject({
    state: "NEEDS_REVIEW",
    lastError: "INTERRUPTED_PROVIDER_ATTEMPT",
  });
  expect(
    (await collections.jobs.findOne({ _id: interrupted._id }))?.payload,
  ).toBeUndefined();
});
