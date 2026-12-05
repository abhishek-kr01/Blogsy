import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import mongoose from "mongoose";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.ts";
import { accountService } from "../../src/modules/auth/account.ts";
import { googleService, googleIssuer } from "../../src/modules/auth/google.ts";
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

it("protects profile writes, session ownership and verified account security changes", async () => {
  await collections.rates.deleteMany({});
  const email = unique();
  const user = await verified(email);
  const signed = getSession(await post("login", { email, password }))!;
  const auth = createAuthService(db, client, settings);
  const accounts = accountService(db, client, settings);
  const actor = (await auth.current(signed.split("=")[1], false))!;
  const csrf = await bootstrap(signed);
  const api = (
    method: "patch" | "post" | "delete",
    path: string,
    body: object,
  ) => {
    const endpoint = request(app)[method]("/api/v1" + path);
    return endpoint
      .set({ Origin: origin, Cookie: csrf.cookie, "X-CSRF-Token": csrf.token })
      .send(body);
  };
  expect(
    (
      await api("patch", "/me", {
        displayName: "Updated reader",
        bio: "About identity",
      })
    ).body.data,
  ).toMatchObject({ displayName: "Updated reader", bio: "About identity" });
  expect(
    (await api("patch", "/me", { displayName: "Reader", role: "ADMIN" }))
      .status,
  ).toBe(422);
  const other = getSession(await post("login", { email, password }))!;
  const otherActor = (await auth.current(other.split("=")[1], false))!;
  const list = await request(app)
    .get("/api/v1/me/sessions")
    .set("Cookie", signed);
  expect(list.body.data.sessions).toHaveLength(2);
  expect(list.text).not.toContain("tokenDigest");
  expect(
    (await api("delete", "/me/sessions/" + new mongoose.mongo.ObjectId(), {}))
      .status,
  ).toBe(404);
  const target = unique();
  const proof = await accounts.passwordProof(actor, "email", password);
  await expect(
    accounts.requestEmail(otherActor, target, proof),
  ).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  expect(
    (
      await api("post", "/me/email/change", {
        newEmail: target.toUpperCase(),
        proof,
      })
    ).status,
  ).toBe(202);
  expect(
    (await api("post", "/me/email/change", { newEmail: target, proof })).status,
  ).toBe(403);
  expect((await collections.users.findOne({ _id: user._id }))?.email).toBe(
    email,
  );
  const pending = await queuedToken(email, "CHANGE_EMAIL");
  const second = unique();
  await accounts.requestEmail(
    actor,
    second,
    await accounts.passwordProof(actor, "email", password),
  );
  expect(
    (await api("post", "/me/email/confirm", { token: pending.raw })).status,
  ).toBe(422);
  const newest = await queuedToken(email, "CHANGE_EMAIL");
  const confirmed = await Promise.allSettled([
    accounts.confirmEmail(newest.raw, actor),
    accounts.confirmEmail(newest.raw, actor),
  ]);
  expect(
    confirmed.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  expect(await auth.current(signed.split("=")[1])).toBeNull();
  expect(await auth.current(other.split("=")[1])).toBeNull();
  expect((await collections.users.findOne({ _id: user._id }))?.email).toBe(
    second,
  );
  expect(
    await collections.jobs.countDocuments({
      "payload.kind": "EMAIL_CHANGED",
      "payload.targetEmail": email,
    }),
  ).toBe(1);
  const next = (await auth.login({ email: second, password }))!;
  const nextActor = (await auth.current(next.raw, false))!;
  const expired = await accounts.passwordProof(
    nextActor,
    "logout-all",
    password,
  );
  await collections.tokens.updateOne(
    { tokenDigest: digest(expired) },
    { $set: { expiresAt: new Date(0) } },
  );
  await expect(accounts.logoutAll(nextActor, expired)).rejects.toMatchObject({
    code: "REAUTH_REQUIRED",
  });
  await accounts.changePassword(
    nextActor,
    password,
    "different local password",
  );
  expect(await auth.current(next.raw)).toBeNull();
  const changed = (await auth.login({
    email: second,
    password: "different local password",
  }))!;
  const changedActor = (await auth.current(changed.raw, false))!;
  await accounts.logoutAll(
    changedActor,
    await accounts.passwordProof(
      changedActor,
      "logout-all",
      "different local password",
    ),
  );
  expect(await auth.current(changed.raw)).toBeNull();
});

it("binds Google callbacks and links to a browser, one-time state, session and explicit ownership", async () => {
  await collections.rates.deleteMany({});
  const email = unique();
  await verified(email);
  const auth = createAuthService(db, client, settings);
  const accounts = accountService(db, client, settings);
  const browser = opaqueToken();
  const subject = "fixture-" + randomUUID();
  let identity = {
    subject,
    email,
    displayName: "Google reader",
    authoritativeEmail: true,
  };
  const google = googleService(
    db,
    client,
    settings,
    {
      async start(parameters) {
        return new URL(
          "https://accounts.google.com/authorize?" +
            new URLSearchParams(parameters),
        );
      },
      async exchange() {
        return identity;
      },
    },
    origin,
  );
  const callback = async (
    actor?: NonNullable<Awaited<ReturnType<typeof auth.current>>>,
    proof?: string,
  ) => {
    const start = new URL(
      await google.start(browser, "//elsewhere.test", actor, proof),
    );
    expect(start.searchParams.get("code_challenge_method")).toBe("S256");
    expect(start.searchParams.get("scope")).toBe("openid email profile");
    return (
      "/api/v1/auth/google/callback?code=fixture&state=" +
      start.searchParams.get("state")
    );
  };
  const first = await callback();
  expect(
    (await google.finish(first, opaqueToken(), undefined)).destination,
  ).toContain("invalid");
  expect((await google.finish(first, browser, undefined)).destination).toBe(
    "/auth/link-account",
  );
  expect(
    (await google.finish(first, browser, undefined)).destination,
  ).toContain("invalid");
  expect(await collections.identities.countDocuments({ subject })).toBe(0);
  const signed = (await auth.login({ email, password }))!;
  const actor = (await auth.current(signed.raw, false))!;
  await expect(callback(actor)).rejects.toMatchObject({
    code: "REAUTH_REQUIRED",
  });
  const firstLink = await callback(
    actor,
    await accounts.passwordProof(actor, "link", password),
  );
  const secondLink = await callback(
    actor,
    await accounts.passwordProof(actor, "link", password),
  );
  const results = await Promise.all([
    google.finish(firstLink, browser, signed.raw),
    google.finish(secondLink, browser, signed.raw),
  ]);
  expect(results.filter((result) => result.clearSession)).toHaveLength(1);
  expect(
    await collections.identities.countDocuments({
      subject,
      issuer: googleIssuer,
    }),
  ).toBe(1);
  const linked = await google.finish(await callback(), browser, undefined);
  expect(linked.destination).toBe("/my-library");
  expect((await auth.current(linked.raw))?.user._id).toEqual(actor.user._id);
  await collections.users.updateOne(
    { _id: actor.user._id },
    { $set: { status: "SUSPENDED" } },
  );
  expect(
    (await google.finish(await callback(), browser, undefined)).raw,
  ).toBeUndefined();
  identity = { ...identity, subject: "new-" + subject, email: unique() };
  const newReader = await google.finish(await callback(), browser, undefined);
  expect(
    (await auth.current(newReader.raw))?.user.emailVerifiedAt,
  ).toBeInstanceOf(Date);
  expect(
    (await auth.current(newReader.raw))?.user.passwordHash,
  ).toBeUndefined();
  const stale = await callback();
  await collections.oidc.updateMany({}, { $set: { expiresAt: new Date(0) } });
  expect(
    (await google.finish(stale, browser, undefined)).destination,
  ).toContain("invalid");
  const cancellation = (await callback()).replace(
    "code=fixture",
    "error=access_denied",
  );
  expect(
    (await google.finish(cancellation, browser, undefined)).destination,
  ).toContain("cancelled");
});

it("requires proof and confirmation for deletion and resumes interrupted durable cleanup", async () => {
  await collections.rates.deleteMany({});
  const email = unique();
  const user = await verified(email);
  const auth = createAuthService(db, client, settings);
  const accounts = accountService(db, client, settings);
  const signed = (await auth.login({ email, password }))!;
  const actor = (await auth.current(signed.raw))!;
  await expect(accounts.delete(actor, opaqueToken())).rejects.toMatchObject({
    code: "REAUTH_REQUIRED",
  });
  const proof = await accounts.passwordProof(actor, "delete", password);
  const csrf = await bootstrap("__Host-blogsy_session=" + signed.raw);
  const remove = (confirmation: string) =>
    request(app)
      .delete("/api/v1/me")
      .set({ Origin: origin, Cookie: csrf.cookie, "X-CSRF-Token": csrf.token })
      .send({ proof, confirmation });
  expect((await remove("delete")).status).toBe(422);
  expect((await remove("DELETE")).status).toBe(202);
  expect(await auth.current(signed.raw)).toBeNull();
  expect(await auth.login({ email, password })).toBeNull();
  await auth.requestToken(email, "RESET_PASSWORD");
  const job = await collections.jobs.findOne({ deletionUserId: user._id });
  expect(job?.state).toBe("READY");
  await expect(accounts.delete(actor, proof)).rejects.toMatchObject({
    code: "REAUTH_REQUIRED",
  });
  expect(
    await collections.jobs.countDocuments({ deletionUserId: user._id }),
  ).toBe(1);
  await collections.jobs.updateOne(
    { _id: job?._id },
    { $set: { attempts: job!.maxAttempts } },
  );
  await processAuthMail(
    db,
    settings,
    origin,
    async () => ({ state: "SUCCEEDED" }),
    client,
  );
  const exhausted = await collections.jobs.findOne({ _id: job?._id });
  expect(exhausted?.state).toBe("NEEDS_REVIEW");
  expect(exhausted?.expiresAt).toBeUndefined();
  expect((await collections.users.findOne({ _id: user._id }))?.status).toBe(
    "DELETING",
  );
  await collections.jobs.updateOne(
    { _id: job?._id },
    {
      $set: {
        state: "RUNNING",
        leaseUntil: new Date(0),
        attempts: 1,
        claimToken: "interrupted",
        runAt: new Date(0),
      },
    },
  );
  await processAuthMail(
    db,
    settings,
    origin,
    async () => ({ state: "SUCCEEDED" }),
    client,
  );
  expect(await collections.users.findOne({ _id: user._id })).toBeNull();
  expect(await collections.sessions.countDocuments({ userId: user._id })).toBe(
    0,
  );
  expect(await collections.tokens.countDocuments({ userId: user._id })).toBe(0);
  expect(
    await collections.jobs.countDocuments({ "payload.userId": user._id }),
  ).toBe(0);
  expect((await collections.jobs.findOne({ _id: job?._id }))?.state).toBe(
    "SUCCEEDED",
  );
});

it("exchanges Google callback state only in its originating browser and sets an opaque cookie through HTTP", async () => {
  const email = unique();
  const fixture = createApp({
    logger,
    isReady: async () => true,
    render: (_request, response) => {
      response.sendStatus(404);
    },
    auth: authRouter({
      database: async () => ({ db, client }),
      origin,
      secure: true,
      settings,
      googleProvider: {
        async start(parameters) {
          return new URL(
            "https://accounts.google.com/authorize?" +
              new URLSearchParams(parameters),
          );
        },
        async exchange() {
          return {
            email,
            displayName: "OIDC reader",
            subject: randomUUID(),
            authoritativeEmail: true,
          };
        },
      },
    }),
  });
  const start = await request(fixture).get(
    "/api/v1/auth/google/start?returnTo=%2Fmy-library%2Fsettings",
  );
  expect(start.status).toBe(303);
  expect(start.headers["cache-control"]).toContain("no-store");
  expect(start.headers["referrer-policy"]).toBe("no-referrer");
  const location = start.headers.location;
  if (!location) throw new Error("Expected a Google authorization redirect");
  const state = new URL(location).searchParams.get("state");
  const browser = cookies(start)
    .find((value) => value.startsWith("__Host-blogsy_oidc="))!
    .split(";")[0]!;
  const callback = "/api/v1/auth/google/callback?code=synthetic&state=" + state;
  expect((await request(fixture).get(callback)).headers.location).toContain(
    "invalid",
  );
  const loggedIn = await request(fixture).get(callback).set("Cookie", browser);
  expect(loggedIn.headers.location).toBe("/my-library/settings");
  expect(
    cookies(loggedIn).find((value) =>
      value.startsWith("__Host-blogsy_session="),
    ),
  ).toMatch(/HttpOnly; Secure; SameSite=Lax/i);
  expect(
    (await request(fixture).get(callback).set("Cookie", browser)).headers
      .location,
  ).toContain("invalid");
});

it("enforces normalized email contention and refuses operations scoped to a different reader", async () => {
  await collections.rates.deleteMany({});
  const one = unique();
  const two = unique();
  await verified(one);
  await verified(two);
  const auth = createAuthService(db, client, settings);
  const accounts = accountService(db, client, settings);
  const first = (await auth.current(
    (await auth.login({ email: one, password }))?.raw,
  ))!;
  const second = (await auth.current(
    (await auth.login({ email: two, password }))?.raw,
  ))!;
  await expect(
    accounts.revoke(first, second.session._id),
  ).rejects.toMatchObject({ status: 404 });
  const target = unique();
  const wrongPurpose = await accounts.passwordProof(first, "delete", password);
  await expect(
    accounts.requestEmail(first, target, wrongPurpose),
  ).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  const proofOne = await accounts.passwordProof(first, "email", password);
  const proofTwo = await accounts.passwordProof(second, "email", password);
  await expect(
    accounts.requestEmail(first, two, proofOne),
  ).rejects.toMatchObject({ status: 409 });
  await accounts.requestEmail(first, target, proofOne);
  await accounts.requestEmail(second, target, proofTwo);
  const left = await queuedToken(one, "CHANGE_EMAIL");
  const right = await queuedToken(two, "CHANGE_EMAIL");
  await expect(accounts.confirmEmail(left.raw, second)).rejects.toMatchObject({
    status: 422,
  });
  const outcomes = await Promise.allSettled([
    accounts.confirmEmail(left.raw, first),
    accounts.confirmEmail(right.raw, second),
  ]);
  expect(
    outcomes.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  expect(
    await collections.users.countDocuments({ emailNormalized: target }),
  ).toBe(1);
});

it("rejects administrator collisions and Google callbacks started before account deletion", async () => {
  await collections.rates.deleteMany({});
  const adminEmail = unique();
  const admin = await verified(adminEmail);
  await collections.users.updateOne(
    { _id: admin._id },
    { $set: { role: "ADMIN" } },
  );
  const browser = opaqueToken();
  let identity = {
    subject: randomUUID(),
    email: adminEmail,
    displayName: "OIDC fixture",
    authoritativeEmail: true,
  };
  const google = googleService(
    db,
    client,
    settings,
    {
      async start(parameters) {
        return new URL(
          "https://accounts.google.com/authorize?" +
            new URLSearchParams(parameters),
        );
      },
      async exchange() {
        return identity;
      },
    },
    origin,
  );
  const start = async () =>
    "/api/v1/auth/google/callback?code=fixture&state=" +
    new URL(await google.start(browser)).searchParams.get("state");
  expect(
    (await google.finish(await start(), browser, undefined)).raw,
  ).toBeUndefined();
  expect(
    await collections.identities.countDocuments({ userId: admin._id }),
  ).toBe(0);
  await collections.users.updateOne(
    { _id: admin._id },
    { $set: { role: "READER" } },
  );
  const email = unique();
  identity = { ...identity, email };
  identity.authoritativeEmail = false;
  expect(
    (await google.finish(await start(), browser, undefined)).destination,
  ).toBe("/auth/link-account");
  expect(
    await collections.users.countDocuments({ emailNormalized: email }),
  ).toBe(0);
  identity.authoritativeEmail = true;
  const login = await google.finish(await start(), browser, undefined);
  const auth = createAuthService(db, client, settings);
  const actor = (await auth.current(login.raw, false))!;
  const staleCallback = await start();
  const accounts = accountService(db, client, settings);
  const reauthStart = new URL(
    await google.start(browser, undefined, actor, undefined, "delete"),
  );
  expect(reauthStart.searchParams.get("max_age")).toBe("300");
  const reauthCallback =
    "/api/v1/auth/google/callback?code=fixture&state=" +
    reauthStart.searchParams.get("state");
  const proof = await google.finish(reauthCallback, browser, login.raw);
  expect(proof.proof).toBeDefined();
  expect(proof.destination).toContain("operation=delete");
  await accounts.delete(actor, proof.proof!);
  const duringCleanup = await start();
  await collections.jobs.updateOne(
    { deletionUserId: actor.user._id },
    { $set: { runAt: new Date(0) } },
  );
  await processAuthMail(
    db,
    settings,
    origin,
    async () => ({ state: "SUCCEEDED" }),
    client,
  );
  expect(
    await collections.identities.countDocuments({ userId: actor.user._id }),
  ).toBe(0);
  expect(
    (await google.finish(staleCallback, browser, undefined)).raw,
  ).toBeUndefined();
  expect(
    (await google.finish(duringCleanup, browser, undefined)).raw,
  ).toBeUndefined();
  expect(
    await collections.users.countDocuments({ emailNormalized: email }),
  ).toBe(0);
});
