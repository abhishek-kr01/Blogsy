import { countGrowth } from "../administration/growth.ts";
import { safeReaderReturn } from "@blogsy/shared";
import type { ReaderAccount } from "@blogsy/shared";
import mongoose from "mongoose";
import type { mongo } from "mongoose";
import {
  day,
  digest,
  encryptToken,
  hashPassword,
  opaqueToken,
  validToken,
  verifyPassword,
} from "./crypto.ts";
import type { AuthSettings } from "./settings.ts";
import { authCollections } from "./store.ts";
import type { Purpose, User, Session, MailJob } from "./store.ts";

const ObjectId = mongoose.mongo.ObjectId;
const sessionTouch = 5 * 60_000;
const adminIdle = 12 * 60 * 60_000;
export type Current = { session: mongo.WithId<Session>; user: User };
export type Access = "READER" | "ADMIN";

export function verifiedReader(
  user: User,
): user is User & { role: "READER"; status: "ACTIVE"; emailVerifiedAt: Date } {
  return (
    user.role === "READER" &&
    user.status === "ACTIVE" &&
    !user.deletedAt &&
    !!user.emailVerifiedAt
  );
}

export function authorize(
  current: Current | null,
  role: Access,
  owner?: mongo.ObjectId,
) {
  if (!current) return "AUTH_REQUIRED";
  const { user, session } = current;
  if (user.status !== "ACTIVE" || user.deletedAt) return "ACCOUNT_RESTRICTED";
  if (!user.emailVerifiedAt) return "EMAIL_VERIFICATION_REQUIRED";
  if (role !== user.role || (owner && !user._id.equals(owner)))
    return "FORBIDDEN";
  if (role === "ADMIN" && session.assurance !== "MFA") return "MFA_REQUIRED";
  if (role === "READER" && session.assurance !== "VERIFIED_READER")
    return "FORBIDDEN";
  return null;
}

export function account(user: User): ReaderAccount {
  return {
    id: user._id.toHexString(),
    displayName: user.displayName,
    email: user.email,
    emailVerified: true,
    role: "READER",
    status: "ACTIVE",
    assurance: "VERIFIED_READER",
    notificationPreferences: { replies: user.notificationPreferences.replies },
    ...(user.bio !== undefined ? { bio: user.bio } : {}),
    ...(user.avatarAssetId
      ? { avatarAssetId: user.avatarAssetId.toHexString() }
      : {}),
  };
}

export function createAuthService(
  db: mongo.Db,
  client: mongo.MongoClient,
  settings: AuthSettings,
) {
  const { users, sessions, tokens, jobs } = authCollections(db);
  const transaction = <T>(run: (session: mongo.ClientSession) => Promise<T>) =>
    client.withSession((session) =>
      session.withTransaction(() => run(session), {
        readPreference: "primary",
        writeConcern: { w: "majority" },
      }),
    );

  async function queue(
    payload: NonNullable<MailJob["payload"]>,
    businessKey: string,
    now: Date,
    deliverBy: Date,
    session: mongo.ClientSession,
  ) {
    await jobs.insertOne(
      {
        type: "MAIL_AUTH",
        businessKey,
        payload,
        state: "READY",
        runAt: now,
        deliverBy,
        attempts: 0,
        maxAttempts: 5,
        generation: 1,
        createdAt: now,
        updatedAt: now,
      },
      { session },
    );
  }

  async function issue(
    userId: mongo.ObjectId,
    authVersion: number,
    purpose: Purpose,
    now: Date,
    session: mongo.ClientSession,
    targetEmail?: string,
  ) {
    const raw = opaqueToken();
    const tokenId = new ObjectId();
    const businessKey = "authmail:" + tokenId.toHexString();
    const expiresAt = new Date(
      now.getTime() + (purpose === "RESET_PASSWORD" ? 30 * 60_000 : day),
    );
    await tokens.insertOne(
      {
        _id: tokenId,
        userId,
        authVersion,
        ...(targetEmail ? { targetEmail } : {}),
        purpose,
        tokenDigest: digest(raw),
        expiresAt,
        attemptCount: 0,
        createdAt: now,
        updatedAt: now,
      },
      { session },
    );
    await queue(
      {
        userId,
        tokenId,
        kind: purpose,
        ...(targetEmail ? { targetEmail } : {}),
        encryptedToken: encryptToken(
          settings.encryptionKey,
          settings.keyId,
          businessKey,
          raw,
        ),
      },
      businessKey,
      now,
      expiresAt,
      session,
    );
  }

  async function current(
    raw: string | undefined,
    touch = true,
    role: Access = "READER",
  ): Promise<Current | null> {
    if (!validToken(raw)) return null;
    const now = new Date();
    const criteria = {
      tokenDigest: digest(raw),
      revokedAt: { $exists: false },
      $expr: {
        $and: [
          { $gt: ["$idleExpiresAt", "$$NOW"] },
          { $gt: ["$absoluteExpiresAt", "$$NOW"] },
        ],
      },
    };
    const session = await sessions.findOne(criteria);
    if (!session) return null;
    const user = await users.findOne({
      _id: session.userId,
      authVersion: session.authVersion,
    });
    if (!user) return null;
    const identity = { session, user };
    if (authorize(identity, role)) return null;
    if (
      role === "ADMIN" &&
      (!settings.totp ||
        !user.mfa?.enabledAt ||
        !user.mfa.encryptedSecret?.startsWith(settings.totp.keyId + ".") ||
        session.enrollmentVersion !== user.mfa.version)
    )
      return null;
    if (touch && now.getTime() - session.lastSeenAt.getTime() >= sessionTouch) {
      const expiresAt = new Date(
        Math.min(
          now.getTime() + (role === "ADMIN" ? adminIdle : 7 * day),
          session.absoluteExpiresAt.getTime(),
        ),
      );
      const renewal = await sessions.updateOne(
        {
          ...criteria,
          lastSeenAt: session.lastSeenAt,
          absoluteExpiresAt: session.absoluteExpiresAt,
        },
        {
          $set: {
            lastSeenAt: now,
            idleExpiresAt: expiresAt,
            expiresAt,
            updatedAt: now,
          },
        },
      );
      if (!renewal.matchedCount) return current(raw, false, role);
    }
    return identity;
  }

  async function revoke(
    raw: string | undefined,
    session?: mongo.ClientSession,
  ) {
    if (!validToken(raw)) return;
    const now = new Date();
    await sessions.updateOne(
      { tokenDigest: digest(raw), revokedAt: { $exists: false } },
      { $set: { revokedAt: now, updatedAt: now } },
      { session },
    );
  }

  async function issueSession(
    user: User,
    session: mongo.ClientSession,
    previous?: string,
  ) {
    const raw = opaqueToken();
    const now = new Date();
    const admin = user.role === "ADMIN";
    if (admin && (!user.mfa?.enabledAt || !user.mfa.encryptedSecret))
      throw new Error("Active MFA enrollment required");
    const idleExpiresAt = new Date(
      now.getTime() + (admin ? adminIdle : 7 * day),
    );
    await sessions.insertOne(
      {
        userId: user._id,
        tokenDigest: digest(raw),
        authVersion: user.authVersion,
        assurance: admin ? "MFA" : "VERIFIED_READER",
        ...(admin ? { enrollmentVersion: user.mfa?.version } : {}),
        issuedAt: now,
        lastSeenAt: now,
        idleExpiresAt,
        absoluteExpiresAt: new Date(now.getTime() + (admin ? day : 30 * day)),
        expiresAt: idleExpiresAt,
        createdAt: now,
        updatedAt: now,
      },
      { session },
    );
    await revoke(previous, session);
    return raw;
  }

  async function establish(user: User, previous?: string) {
    const created = await transaction(async (session) => {
      const guard = await users.updateOne(
        {
          _id: user._id,
          authVersion: user.authVersion,
          status: "ACTIVE",
          role: "READER",
          deletedAt: { $exists: false },
          emailVerifiedAt: { $type: "date" },
        },
        { $currentDate: { updatedAt: true } },
        { session },
      );
      if (!guard.matchedCount || user.role !== "READER") return null;
      return issueSession(user, session, previous);
    });
    return created;
  }

  return {
    transaction,
    establish,
    issueSession,
    issue,
    queue,
    current,
    async me(raw: string | undefined) {
      const identity = await current(raw);
      return identity ? account(identity.user) : null;
    },
    revoke,
    async register(input: {
      email: string;
      displayName: string;
      password: string;
    }) {
      const passwordHash = await hashPassword(input.password);
      try {
        await transaction(async (session) => {
          const now = new Date();
          const userId = new ObjectId();
          await users.insertOne(
            {
              _id: userId,
              email: input.email,
              emailNormalized: input.email,
              displayName: input.displayName,
              passwordHash,
              role: "READER",
              status: "ACTIVE",
              authVersion: 1,
              commentRestricted: false,
              historyEnabled: false,
              historyGeneration: 0,
              notificationPreferences: { replies: false },
              createdAt: now,
              updatedAt: now,
            },
            { session },
          );
          await issue(userId, 1, "VERIFY_EMAIL", now, session);
        });
      } catch (error) {
        if (!(
          error instanceof mongoose.mongo.MongoServerError &&
          error.code === 11000 &&
          error.keyPattern?.emailNormalized === 1
        ))
          throw error;
      }
    },
    async requestToken(email: string, purpose: Purpose) {
      await transaction(async (session) => {
        const user = await users.findOne(
          {
            emailNormalized: email,
            role: "READER",
            status: "ACTIVE",
            deletedAt: { $exists: false },
            passwordHash: { $type: "string" },
          },
          { session },
        );
        if (!user || (purpose === "VERIFY_EMAIL" && user.emailVerifiedAt))
          return;
        await users.updateOne(
          { _id: user._id, authVersion: user.authVersion },
          { $currentDate: { updatedAt: true } },
          { session },
        );
        await issue(user._id, user.authVersion, purpose, new Date(), session);
      });
    },
    async verifyEmail(raw: string, password: string) {
      const criteria = {
        tokenDigest: digest(raw),
        purpose: "VERIFY_EMAIL" as const,
        consumedAt: { $exists: false },
      };
      const pending = await tokens.findOne({
        ...criteria,
        expiresAt: { $gt: new Date() },
      });
      if (!pending) return false;
      const user = await users.findOne({
        _id: pending.userId,
        authVersion: pending.authVersion,
      });
      if (
        !user?.passwordHash ||
        !(await verifyPassword(password, user.passwordHash))
      )
        return false;
      return transaction(async (session) => {
        const now = new Date();
        const token = await tokens.findOne(
          {
            ...criteria,
            expiresAt: { $gt: now },
          },
          { session },
        );
        if (!token) return false;
        const updated = await users.updateOne(
          {
            _id: token.userId,
            authVersion: token.authVersion,
            passwordHash: user.passwordHash,
            role: "READER",
            status: "ACTIVE",
            deletedAt: { $exists: false },
            emailVerifiedAt: { $exists: false },
          },
          { $set: { emailVerifiedAt: now, updatedAt: now } },
          { session },
        );
        if (!updated.modifiedCount) return false;
        await countGrowth(db, "readersVerified", now, session);
        await tokens.updateMany(
          {
            userId: token.userId,
            purpose: "VERIFY_EMAIL",
            consumedAt: { $exists: false },
          },
          { $set: { consumedAt: now, updatedAt: now } },
          { session },
        );
        return true;
      });
    },
    async reset(raw: string, password: string) {
      const criteria = {
        tokenDigest: digest(raw),
        purpose: "RESET_PASSWORD" as const,
        consumedAt: { $exists: false },
      };
      if (
        !(await tokens.findOne({ ...criteria, expiresAt: { $gt: new Date() } }))
      )
        return false;
      const passwordHash = await hashPassword(password);
      return transaction(async (session) => {
        const now = new Date();
        const token = await tokens.findOne(
          { ...criteria, expiresAt: { $gt: now } },
          { session },
        );
        if (!token) return false;
        const previous = await users.findOneAndUpdate(
          {
            _id: token.userId,
            authVersion: token.authVersion,
            role: "READER",
            status: "ACTIVE",
            deletedAt: { $exists: false },
            passwordHash: { $type: "string" },
          },
          [
            {
              $set: {
                passwordHash: { $literal: passwordHash },
                emailVerifiedAt: { $ifNull: ["$emailVerifiedAt", now] },
                updatedAt: now,
                authVersion: { $add: ["$authVersion", 1] },
              },
            },
          ],
          { session },
        );
        if (!previous) return false;
        if (!previous.emailVerifiedAt)
          await countGrowth(db, "readersVerified", now, session);
        await tokens.updateMany(
          {
            userId: token.userId,
            purpose: { $in: ["RESET_PASSWORD", "VERIFY_EMAIL"] },
            consumedAt: { $exists: false },
          },
          { $set: { consumedAt: now, updatedAt: now } },
          { session },
        );
        await sessions.updateMany(
          { userId: token.userId, revokedAt: { $exists: false } },
          { $set: { revokedAt: now, updatedAt: now } },
          { session },
        );
        await queue(
          { userId: token.userId, kind: "PASSWORD_CHANGED" },
          "authmail:reset:" + token._id.toHexString(),
          now,
          new Date(now.getTime() + day),
          session,
        );
        return true;
      });
    },
    async login(
      input: { email: string; password: string; returnTo?: string },
      previous?: string,
    ) {
      const user = await users.findOne({ emailNormalized: input.email });
      const matches = await verifyPassword(input.password, user?.passwordHash);
      if (!matches || !user || !verifiedReader(user)) return null;
      const raw = await establish(user, previous);
      if (!raw) return null;
      const identity = await current(raw, false);
      return identity
        ? {
            raw,
            account: account(identity.user),
            returnTo: safeReaderReturn(input.returnTo),
          }
        : null;
    },
  };
}
