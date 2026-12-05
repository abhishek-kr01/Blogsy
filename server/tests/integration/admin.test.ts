import { randomBytes } from "node:crypto";
import { mongo } from "mongoose";
import { generate } from "otplib";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import { administrator, acceptedTotp } from "../../src/modules/auth/admin.ts";
import { digest, opaqueToken } from "../../src/modules/auth/crypto.ts";
import { authRouter } from "../../src/modules/auth/http.ts";
import { provisionOwner, recoverOwner } from "../../src/modules/auth/owner.ts";
import { createAuthService } from "../../src/modules/auth/service.ts";
import { loadAuthSettings } from "../../src/modules/auth/settings.ts";
import { authCollections, migrateAuth } from "../../src/modules/auth/store.ts";

const origin = "https://blogsy.example.test";
const ownerEmail = "owner@example.test";
const password = "synthetic owner password";
const replacement = "synthetic replacement password";
const settings = loadAuthSettings(
  { AUTH_TOTP_ENCRYPTION_KEY: randomBytes(32).toString("hex") },
  false,
);
const dbName = "blogsy_v2_test_admin_" + randomBytes(6).toString("hex");
let client: mongo.MongoClient;
let db: mongo.Db;
let admin: ReturnType<typeof administrator>;
let app: ReturnType<typeof createApp>;
let collections: ReturnType<typeof authCollections>;
let ownerId: mongo.ObjectId;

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
  collections = authCollections(db);
  admin = administrator(db, client, settings);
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
  ownerId = await provisionOwner(db, client, settings, {
    email: ownerEmail,
    password,
  });
}, 12_000);

afterAll(async () => {
  try {
    if (collections && db.databaseName === dbName) await db.dropDatabase();
  } finally {
    await client?.close();
  }
});

function cookieHeaders(response: request.Response): string[] {
  const value: unknown = response.headers["set-cookie"];
  return Array.isArray(value) ? (value as string[]) : [];
}

function cookiePairs(response: request.Response) {
  return cookieHeaders(response)
    .filter((value) => !value.includes("1970"))
    .map((value) => value.split(";")[0]);
}
const sessionCookie = (raw: string) => "__Host-blogsy_session=" + raw;
async function post(path: string, body: object, cookie = "") {
  const csrf = await request(app)
    .get("/api/v1/auth/csrf")
    .set("Cookie", cookie);
  return request(app)
    .post("/api/v1" + path)
    .set({
      Origin: origin,
      Cookie: [cookie, ...cookiePairs(csrf)].filter(Boolean).join("; "),
      "X-CSRF-Token": csrf.body.data.token,
    })
    .send(body);
}
async function challenge(secretPassword = password) {
  const pending = await admin.password(ownerEmail, secretPassword);
  if (!pending) throw new Error("Missing challenge");
  return pending;
}
const epoch = () => Math.floor(Date.now() / 30_000) * 30;
const otp = (secret: string, offset = 0) =>
  generate({ secret, epoch: epoch() + offset });
async function enroll(credentials: Awaited<ReturnType<typeof challenge>>) {
  const setup = await admin.enroll(credentials);
  const verified = await admin.verify(credentials, "enroll", {
    code: await otp(setup.secret, -30),
  });
  if (!verified.codes) throw new Error("Recovery codes were not issued");
  return { ...verified, codes: verified.codes, secret: setup.secret };
}
const auth = () => createAuthService(db, client, settings);

it("uses database uniqueness for concurrent owner attempts and never promotes an existing reader", async () => {
  const isolated = client.db(dbName + "_unique");
  try {
    await migrateAuth(isolated);
    const readerEmail = "reader@example.test";
    await createAuthService(isolated, client, settings).register({
      displayName: "Reader",
      email: readerEmail,
      password,
    });
    await expect(
      provisionOwner(isolated, client, settings, {
        email: readerEmail,
        password,
      }),
    ).rejects.toMatchObject({ code: 11000 });
    const results = await Promise.allSettled(
      ["one@example.test", "two@example.test"].map((email) =>
        provisionOwner(isolated, client, settings, { email, password }),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      await authCollections(isolated).users.countDocuments({ role: "ADMIN" }),
    ).toBe(1);
    expect(
      await authCollections(isolated).activity.countDocuments({
        action: "OWNER_PROVISIONED",
      }),
    ).toBe(1);
  } finally {
    await isolated.dropDatabase();
  }
});

it("requires password, origin, browser binding and a valid limited challenge before any Studio access", async () => {
  expect(
    (
      await post("/auth/login", {
        email: ownerEmail,
        password: "wrong password",
        intent: "studio",
      })
    ).status,
  ).toBe(401);
  expect(
    (await post("/auth/login", { email: ownerEmail, password })).status,
  ).toBe(401);
  expect(
    (await post("/auth/forgot-password", { email: ownerEmail })).status,
  ).toBe(202);
  expect(
    await collections.tokens.countDocuments({
      userId: ownerId,
      purpose: "RESET_PASSWORD",
    }),
  ).toBe(0);
  expect(
    (
      await request(app)
        .post("/api/v1/auth/mfa/enroll")
        .set("Origin", "https://other.example.test")
        .send({})
    ).status,
  ).toBe(403);
  const login = await post("/auth/login", {
    email: ownerEmail,
    password,
    intent: "studio",
  });
  expect(login.status).toBe(200);
  expect(login.body.data.next).toBe("/studio/mfa/enroll");
  expect(cookiePairs(login)).toHaveLength(2);
  expect(
    cookieHeaders(login).every((value) =>
      /HttpOnly.*Secure.*SameSite=Lax/.test(value),
    ),
  ).toBe(true);
  expect(
    (
      await request(app)
        .get("/api/v1/admin/me")
        .set("Cookie", cookiePairs(login).join("; "))
    ).status,
  ).toBe(401);
  const challengeCookies = cookiePairs(login).join("; ");
  expect((await post("/auth/mfa/cancel", {}, challengeCookies)).status).toBe(
    204,
  );
  expect(
    (
      await request(app)
        .get("/api/v1/auth/mfa/status")
        .set("Cookie", challengeCookies)
    ).status,
  ).toBe(401);
  const pending = await challenge();
  await expect(
    admin.enroll({ ...pending, browser: opaqueToken() }),
  ).rejects.toMatchObject({ code: "MFA_CHALLENGE_REQUIRED" });
  await admin.enroll(pending);
  for (let i = 0; i < 5; i++) {
    await expect(
      admin.verify(pending, "enroll", { code: "invalid" }),
    ).rejects.toMatchObject({ code: "INVALID_MFA" });
  }
  await expect(admin.status(pending)).rejects.toMatchObject({
    code: "MFA_CHALLENGE_REQUIRED",
  });
  const expired = await challenge();
  await collections.tokens.updateOne(
    { tokenDigest: digest(expired.raw) },
    { $set: { expiresAt: new Date(0) } },
  );
  await expect(admin.status(expired)).rejects.toMatchObject({
    code: "MFA_CHALLENGE_REQUIRED",
  });
  await post("/auth/login", {
    email: ownerEmail,
    password: "wrong password",
    intent: "studio",
  });
  await post("/auth/login", {
    email: ownerEmail,
    password: "wrong password",
    intent: "studio",
  });
  expect(
    (
      await post("/auth/login", {
        email: ownerEmail,
        password: "wrong password",
        intent: "studio",
      })
    ).status,
  ).toBe(429);
});

it("encrypts setup and enrollment, rejects competing confirmation, and enforces administrator session assurance and expiry", async () => {
  const first = await challenge();
  const second = await challenge();
  const setup = await admin.enroll(first);
  const competing = await admin.enroll(second);
  await expect(admin.enroll(first)).rejects.toMatchObject({
    code: "SETUP_ALREADY_ISSUED",
  });
  const pending = await collections.tokens.findOne({
    tokenDigest: digest(first.raw),
  });
  expect(
    pending?.encryptedContext &&
      !pending.encryptedContext.includes(setup.secret),
  ).toBe(true);
  const attempts = await Promise.allSettled([
    admin.verify(first, "enroll", { code: await otp(setup.secret, -30) }),
    admin.verify(second, "enroll", { code: await otp(competing.secret, -30) }),
  ]);
  const results = attempts.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );
  expect(results).toHaveLength(1);
  const login = results[0]!;
  expect(login.codes?.length).toBe(10);
  const cookie = sessionCookie(login.raw);
  const owner = await request(app)
    .get("/api/v1/admin/me")
    .set("Cookie", cookie);
  expect(owner.status).toBe(200);
  expect(owner.headers["cache-control"]).toContain("no-store");
  expect(Object.keys(owner.body.data).sort()).toEqual([
    "displayName",
    "email",
    "id",
  ]);
  expect(
    (await request(app).get("/api/v1/me").set("Cookie", cookie)).status,
  ).toBe(401);
  const actor = await auth().current(login.raw, false, "ADMIN");
  expect(actor?.session.assurance).toBe("MFA");
  expect(
    actor!.session.absoluteExpiresAt.getTime() -
      actor!.session.issuedAt.getTime(),
  ).toBe(86_400_000);
  expect(
    actor!.session.idleExpiresAt.getTime() - actor!.session.issuedAt.getTime(),
  ).toBe(43_200_000);
  const encrypted = actor!.user.mfa!.encryptedSecret!;
  expect(
    !encrypted.includes(setup.secret) && !encrypted.includes(competing.secret),
  ).toBe(true);
  expect(
    await collections.recoveryCodes.countDocuments({ userId: ownerId }),
  ).toBe(10);
  await collections.users.updateOne(
    { _id: ownerId },
    { $unset: { emailVerifiedAt: "" } },
  );
  expect(
    (await request(app).get("/api/v1/admin/me").set("Cookie", cookie)).status,
  ).toBe(401);
  await collections.users.updateOne(
    { _id: ownerId },
    {
      $set: {
        emailVerifiedAt: actor!.user.emailVerifiedAt,
        status: "SUSPENDED",
      },
    },
  );
  expect(
    (await request(app).get("/api/v1/admin/me").set("Cookie", cookie)).status,
  ).toBe(401);
  await collections.users.updateOne(
    { _id: ownerId },
    { $set: { status: "ACTIVE" } },
  );
  const session = actor!.session._id;
  await collections.sessions.updateOne(
    { _id: session },
    { $set: { assurance: "VERIFIED_READER" } },
  );
  expect(await auth().current(login.raw, true, "ADMIN")).toBeNull();
  await collections.sessions.updateOne(
    { _id: session },
    { $set: { assurance: "MFA" }, $inc: { enrollmentVersion: -1 } },
  );
  expect(await auth().current(login.raw, true, "ADMIN")).toBeNull();
  await collections.sessions.updateOne(
    { _id: session },
    {
      $inc: { enrollmentVersion: 1 },
      $set: { lastSeenAt: new Date(0), idleExpiresAt: new Date(0) },
    },
  );
  expect(await auth().current(login.raw, true, "ADMIN")).toBeNull();
  await collections.sessions.updateOne(
    { _id: session },
    { $set: { idleExpiresAt: new Date(Date.now() + 60_000) } },
  );
  await Promise.all([
    auth().current(login.raw, true, "ADMIN"),
    auth().revoke(login.raw),
  ]);
  expect(await auth().current(login.raw, true, "ADMIN")).toBeNull();
  await recoverOwner(db, client, settings, {
    email: ownerEmail,
    password,
    resetMfa: true,
  });
});

it("accepts only the configured clock window and atomically prevents concurrent TOTP or recovery-code reuse", async () => {
  const { secret, codes, raw } = await enroll(await challenge());
  const base = epoch();
  for (const offset of [-30, 0, 30]) {
    const code = await generate({ secret, epoch: base + offset });
    expect(await acceptedTotp(secret, code, base)).toBe((base + offset) / 30);
  }
  for (const offset of [-60, 60]) {
    const code = await generate({ secret, epoch: base + offset });
    expect(await acceptedTotp(secret, code, base)).toBeNull();
  }
  const code = await otp(secret);
  const challenges = await Promise.all([challenge(), challenge()]);
  const totp = await Promise.allSettled(
    challenges.map((value) => admin.verify(value, "verify", { code }, raw)),
  );
  expect(totp.filter((value) => value.status === "fulfilled")).toHaveLength(1);
  expect(await auth().current(raw, true, "ADMIN")).toBeNull();
  const recovery = await Promise.all([challenge(), challenge()]);
  const attempts = await Promise.allSettled(
    recovery.map((value) =>
      admin.verify(value, "verify", { code: codes[0]!, recovery: true }),
    ),
  );
  expect(attempts.filter((value) => value.status === "fulfilled")).toHaveLength(
    1,
  );
  await expect(
    admin.verify(await challenge(), "verify", {
      code: codes[0]!,
      recovery: true,
    }),
  ).rejects.toMatchObject({ code: "INVALID_MFA" });
  await recoverOwner(db, client, settings, {
    email: ownerEmail,
    password,
    resetMfa: true,
  });
});

it("binds fresh proof and atomically replaces recovery codes and sessions, then supports offline recovery", async () => {
  const { secret, codes, raw } = await enroll(await challenge());
  const actor = (await auth().current(raw, false, "ADMIN"))!;
  const other = await admin.verify(await challenge(), "verify", {
    recovery: true,
    code: codes[2]!,
  });
  const second = (await auth().current(other.raw, false, "ADMIN"))!;
  await expect(
    admin.reauthenticate(
      actor,
      "admin-recovery-codes",
      "incorrect password",
      await otp(secret),
    ),
  ).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  const proof = await admin.reauthenticate(
    actor,
    "admin-recovery-codes",
    password,
    await otp(secret),
  );
  await expect(
    admin.securityChange(second, "admin-recovery-codes", proof),
  ).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  await expect(
    admin.securityChange(actor, "admin-re-enroll", proof),
  ).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  const attempts = await Promise.allSettled([
    admin.securityChange(actor, "admin-recovery-codes", proof),
    admin.securityChange(actor, "admin-recovery-codes", proof),
  ]);
  const success = attempts.flatMap((value) =>
    value.status === "fulfilled" ? [value.value] : [],
  );
  expect(success).toHaveLength(1);
  expect(success[0]?.codes?.length).toBe(10);
  expect(await auth().current(raw, false, "ADMIN")).toBeNull();
  expect(await auth().current(other.raw, false, "ADMIN")).toBeNull();
  await expect(
    admin.verify(await challenge(), "verify", {
      recovery: true,
      code: codes[1]!,
    }),
  ).rejects.toMatchObject({ code: "INVALID_MFA" });
  const next = (await auth().current(success[0]!.raw, false, "ADMIN"))!;
  const stale = await admin.reauthenticate(
    next,
    "admin-re-enroll",
    password,
    await otp(secret, 30),
  );
  await collections.tokens.updateOne(
    { tokenDigest: digest(stale) },
    { $set: { expiresAt: new Date(0) } },
  );
  await expect(
    admin.securityChange(next, "admin-re-enroll", stale),
  ).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  const started = await challenge();
  await recoverOwner(db, client, settings, {
    email: ownerEmail,
    password: replacement,
    resetMfa: false,
  });
  await expect(admin.status(started)).rejects.toMatchObject({
    code: "MFA_CHALLENGE_REQUIRED",
  });
  expect(await auth().current(success[0]!.raw, false, "ADMIN")).toBeNull();
  expect(await admin.password(ownerEmail, password)).toBeNull();
  expect((await challenge(replacement)).phase).toBe("verify");
  await recoverOwner(db, client, settings, {
    email: ownerEmail,
    password,
    resetMfa: true,
  });
  expect((await challenge()).phase).toBe("enroll");
  expect(
    await collections.recoveryCodes.countDocuments({ userId: ownerId }),
  ).toBe(0);
  expect(
    await collections.activity.countDocuments({
      action: "OWNER_OFFLINE_MFA_RESET",
    }),
  ).toBeGreaterThan(0);
});

it("invalidates all state during re-enrollment, including if setup is interrupted", async () => {
  const { secret, codes, raw } = await enroll(await challenge());
  const actor = (await auth().current(raw, false, "ADMIN"))!;
  const proof = await admin.reauthenticate(
    actor,
    "admin-re-enroll",
    password,
    await otp(secret),
  );
  const result = await admin.securityChange(actor, "admin-re-enroll", proof);
  expect(result.challenge?.phase).toBe("enroll");
  expect(await auth().current(raw, false, "ADMIN")).toBeNull();
  expect(
    await collections.recoveryCodes.countDocuments({ userId: ownerId }),
  ).toBe(0);
  const interrupted = result.challenge!;
  const oldSetup = await admin.enroll(interrupted);
  const next = await enroll(await challenge());
  await expect(
    admin.verify(interrupted, "enroll", { code: await otp(oldSetup.secret) }),
  ).rejects.toMatchObject({ code: "MFA_CHALLENGE_REQUIRED" });
  await expect(
    admin.verify(await challenge(), "verify", {
      recovery: true,
      code: codes[0]!,
    }),
  ).rejects.toMatchObject({ code: "INVALID_MFA" });
  expect(await auth().current(next.raw, false, "ADMIN")).not.toBeNull();
});

it("changes the online owner password only with fresh proof and preserves enrollment", async () => {
  await recoverOwner(db, client, settings, {
    email: ownerEmail,
    password,
    resetMfa: true,
  });
  const { secret, raw } = await enroll(await challenge());
  const actor = (await auth().current(raw, false, "ADMIN"))!;
  const proof = await admin.reauthenticate(
    actor,
    "admin-password",
    password,
    await otp(secret),
  );
  await admin.securityChange(actor, "admin-password", proof, replacement);
  expect(await auth().current(raw, true, "ADMIN")).toBeNull();
  expect(await admin.password(ownerEmail, password)).toBeNull();
  expect((await challenge(replacement)).phase).toBe("verify");
  expect(
    await collections.activity.countDocuments({
      action: "OWNER_PASSWORD_CHANGED",
    }),
  ).toBe(1);
});
