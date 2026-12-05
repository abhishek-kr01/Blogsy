import { countGrowth } from "../administration/growth.ts";
import { mongo } from "mongoose";
import {
  day,
  digest,
  hashPassword,
  mac,
  opaqueToken,
  verifyPassword,
} from "./crypto.ts";
import { account, createAuthService } from "./service.ts";
import type { Current } from "./service.ts";
import type { AuthSettings } from "./settings.ts";
import { authCollections } from "./store.ts";
import type { Operation } from "./store.ts";
import { subscriptions } from "../communication/subscriptions.ts";

export class AccountError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(
    status: number,
    code: string,
    message: string,
    readonly details: Array<{ field: string; message: string }> = [],
  ) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const recentProof = () =>
  new AccountError(
    403,
    "REAUTH_REQUIRED",
    "Confirm your identity to continue.",
  );
const conflict = () =>
  new AccountError(
    409,
    "STATE_CONFLICT",
    "This change could not be applied. Refresh and try again.",
  );

export function accountService(
  db: mongo.Db,
  client: mongo.MongoClient,
  settings: AuthSettings,
) {
  const { users, sessions, tokens, identities, jobs, oidcDeletionGuards } =
    authCollections(db);
  const auth = createAuthService(db, client, settings);
  const activeReader = (actor: Current) => ({
    _id: actor.user._id,
    authVersion: actor.user.authVersion,
    role: "READER" as const,
    status: "ACTIVE" as const,
    deletedAt: { $exists: false },
    emailVerifiedAt: { $type: "date" as const },
  });
  const liveSession = {
    revokedAt: { $exists: false },
    $expr: {
      $and: [
        { $gt: ["$idleExpiresAt", "$$NOW"] },
        { $gt: ["$absoluteExpiresAt", "$$NOW"] },
      ],
    },
  };

  async function guard(actor: Current, session: mongo.ClientSession) {
    // Write both documents so concurrent revocation or account security changes conflict.
    const owned = await users.findOneAndUpdate(
      activeReader(actor),
      { $currentDate: { updatedAt: true } },
      { session, returnDocument: "after" },
    );
    if (!owned) throw recentProof();
    const live = await sessions.updateOne(
      {
        _id: actor.session._id,
        userId: owned._id,
        authVersion: owned.authVersion,
        ...liveSession,
      },
      { $currentDate: { updatedAt: true } },
      { session },
    );
    if (!live.matchedCount) throw recentProof();
    return owned;
  }

  async function revokeAll(actor: Current, session: mongo.ClientSession) {
    await users.updateOne(
      activeReader(actor),
      { $inc: { authVersion: 1 }, $currentDate: { updatedAt: true } },
      { session },
    );
    await sessions.updateMany(
      { userId: actor.user._id, revokedAt: { $exists: false } },
      { $currentDate: { revokedAt: true, updatedAt: true } },
      { session },
    );
  }

  async function mint(
    actor: Current,
    operation: Operation,
    session: mongo.ClientSession,
  ) {
    const proof = opaqueToken();
    const now = new Date();
    await tokens.insertOne(
      {
        _id: new mongo.ObjectId(),
        purpose: "REAUTH",
        tokenDigest: digest(proof),
        userId: actor.user._id,
        authVersion: actor.user.authVersion,
        sessionId: actor.session._id,
        operation,
        expiresAt: new Date(now.getTime() + 10 * 60_000),
        createdAt: now,
        updatedAt: now,
        attemptCount: 0,
      },
      { session },
    );
    return proof;
  }
  async function checkProof(
    actor: Current,
    operation: Operation,
    proof: string,
    session: mongo.ClientSession,
  ) {
    const checked = await tokens.deleteOne(
      {
        purpose: "REAUTH",
        tokenDigest: digest(proof),
        userId: actor.user._id,
        authVersion: actor.user.authVersion,
        sessionId: actor.session._id,
        operation,
        $expr: { $gt: ["$expiresAt", "$$NOW"] },
      },
      { session },
    );
    if (!checked.deletedCount) throw recentProof();
  }

  return {
    guard,
    revokeAll,
    mint,
    checkProof,
    async profile(
      actor: Current,
      input: { displayName: string; bio?: string },
    ) {
      return auth.transaction(async (session) => {
        await guard(actor, session);
        const user = await users.findOneAndUpdate(
          activeReader(actor),
          { $set: input },
          { returnDocument: "after", session },
        );
        if (!user) throw conflict();
        return account(user);
      });
    },
    async methods(actor: Current) {
      const google = await identities.findOne(
        { userId: actor.user._id },
        { projection: { lastVerifiedEmail: 1 } },
      );
      return {
        password: !!actor.user.passwordHash,
        google: google ? { email: google.lastVerifiedEmail } : null,
      };
    },
    async list(actor: Current, page: number) {
      const rows = await sessions
        .find(
          {
            userId: actor.user._id,
            authVersion: actor.user.authVersion,
            ...liveSession,
          },
          {
            projection: {
              issuedAt: 1,
              lastSeenAt: 1,
              idleExpiresAt: 1,
              absoluteExpiresAt: 1,
            },
          },
        )
        .sort({ lastSeenAt: -1, _id: -1 })
        .skip((page - 1) * 20)
        .limit(21)
        .toArray();
      return {
        more: rows.length > 20,
        sessions: rows.slice(0, 20).map((row) => ({
          id: row._id.toHexString(),
          current: row._id.equals(actor.session._id),
          issuedAt: row.issuedAt,
          lastSeenAt: row.lastSeenAt,
          idleExpiresAt: row.idleExpiresAt,
          absoluteExpiresAt: row.absoluteExpiresAt,
        })),
      };
    },
    async revoke(actor: Current, id: mongo.ObjectId) {
      const revoked = await sessions.updateOne(
        {
          _id: id,
          userId: actor.user._id,
          authVersion: actor.user.authVersion,
          revokedAt: { $exists: false },
        },
        { $currentDate: { revokedAt: true, updatedAt: true } },
      );
      if (!revoked.matchedCount)
        throw new AccountError(404, "NOT_FOUND", "Session not found.");
    },
    async passwordProof(
      actor: Current,
      operation: Operation,
      password: string,
    ) {
      if (
        !actor.user.passwordHash ||
        !(await verifyPassword(password, actor.user.passwordHash))
      )
        throw recentProof();
      return auth.transaction(async (session) => {
        await guard(actor, session);
        return mint(actor, operation, session);
      });
    },
    async logoutAll(actor: Current, proof: string) {
      await auth.transaction(async (session) => {
        await guard(actor, session);
        await checkProof(actor, "logout-all", proof, session);
        await revokeAll(actor, session);
      });
    },
    async changePassword(
      actor: Current,
      currentPassword: string,
      newPassword: string,
    ) {
      if (!actor.user.passwordHash)
        throw new AccountError(
          403,
          "GOOGLE_ONLY",
          "Manage your password with Google.",
        );
      if (!(await verifyPassword(currentPassword, actor.user.passwordHash)))
        throw recentProof();
      const passwordHash = await hashPassword(newPassword);
      await auth.transaction(async (session) => {
        await guard(actor, session);
        const now = new Date();
        await users.updateOne(
          activeReader(actor),
          { $set: { passwordHash } },
          { session },
        );
        await revokeAll(actor, session);
        await tokens.deleteMany({ userId: actor.user._id }, { session });
        await auth.queue(
          {
            userId: actor.user._id,
            kind: "PASSWORD_CHANGED",
            targetEmail: actor.user.email,
          },
          "authmail:password:" +
            actor.user._id.toHexString() +
            ":" +
            actor.user.authVersion,
          now,
          new Date(now.getTime() + day),
          session,
        );
      });
    },
    async requestEmail(actor: Current, newEmail: string, proof: string) {
      await auth.transaction(async (session) => {
        await guard(actor, session);
        await checkProof(actor, "email", proof, session);
        if (
          await users.findOne(
            { emailNormalized: newEmail },
            { session, projection: { _id: 1 } },
          )
        )
          throw conflict();
        await tokens.deleteMany(
          { userId: actor.user._id, purpose: "CHANGE_EMAIL" },
          { session },
        );
        await auth.issue(
          actor.user._id,
          actor.user.authVersion,
          "CHANGE_EMAIL",
          new Date(),
          session,
          newEmail,
        );
      });
    },
    async confirmEmail(raw: string, actor: Current | null) {
      const invalid = () =>
        new AccountError(
          422,
          "INVALID_LINK",
          "This link is invalid, expired, or already used.",
        );
      try {
        await auth.transaction(async (session) => {
          const token = await tokens.findOne(
            {
              tokenDigest: digest(raw),
              purpose: "CHANGE_EMAIL",
              $expr: { $gt: ["$expiresAt", "$$NOW"] },
            },
            { session },
          );
          if (
            !token?.targetEmail ||
            (actor && !actor.user._id.equals(token.userId))
          )
            throw invalid();
          const now = new Date();
          const user = await users.findOneAndUpdate(
            {
              _id: token.userId,
              authVersion: token.authVersion,
              role: "READER",
              status: "ACTIVE",
              emailVerifiedAt: { $type: "date" },
              deletedAt: { $exists: false },
            },
            {
              $set: {
                email: token.targetEmail,
                emailNormalized: token.targetEmail,
                emailVerifiedAt: now,
                updatedAt: now,
              },
              $inc: { authVersion: 1 },
            },
            { returnDocument: "before", session },
          );
          if (!user) throw invalid();
          await sessions.updateMany(
            { userId: user._id, revokedAt: { $exists: false } },
            { $currentDate: { revokedAt: true, updatedAt: true } },
            { session },
          );
          await tokens.deleteMany({ userId: user._id }, { session });
          await auth.queue(
            {
              userId: user._id,
              kind: "EMAIL_CHANGED",
              targetEmail: user.email,
            },
            "authmail:email:" + token._id.toHexString(),
            now,
            new Date(now.getTime() + day),
            session,
          );
        });
      } catch (error) {
        if (error instanceof mongo.MongoServerError && error.code === 11000)
          throw invalid();
        throw error;
      }
    },
    async delete(actor: Current, proof: string) {
      await auth.transaction(async (session) => {
        const owner = await guard(actor, session);
        await checkProof(actor, "delete", proof, session);
        const now = new Date();
        const linked = await identities.findOne(
          { userId: owner._id },
          { session },
        );
        const keys = ["email:" + owner.emailNormalized];
        if (linked) keys.push("subject:" + linked.subject);
        const deletionGuardIds = keys.map((key) =>
          mac(settings.rateKey, "oidc-deletion:" + key),
        );
        for (const id of deletionGuardIds) {
          await oidcDeletionGuards.updateOne(
            { _id: id },
            {
              $set: {
                deletedAt: now,
                expiresAt: new Date(now.getTime() + 11 * 60_000),
              },
            },
            { upsert: true, session },
          );
        }
        await revokeAll(actor, session);
        await users.updateOne(
          { _id: actor.user._id },
          {
            $set: { status: "DELETING", deletedAt: new Date() },
            $unset: { passwordHash: "" },
          },
          { session },
        );
        if (owner.emailVerifiedAt) {
          await countGrowth(db, "verifiedReadersDeleted", now, session);
          await subscriptions(db, settings).stopAddress(
            actor.user.emailNormalized,
            session,
            true,
          );
        }
        await jobs.insertOne(
          {
            type: "ACCOUNT_DELETE",
            businessKey: "account-delete:" + actor.user._id.toHexString(),
            deletionUserId: actor.user._id,
            deletionGuardIds,
            state: "READY",
            runAt: now,
            deliverBy: new Date(now.getTime() + 30 * day),
            attempts: 0,
            maxAttempts: 5,
            generation: 1,
            createdAt: now,
            updatedAt: now,
          },
          { session },
        );
      });
    },
  };
}
