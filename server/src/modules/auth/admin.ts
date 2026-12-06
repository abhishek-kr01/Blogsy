import { mongo } from "mongoose";
import { AccountError } from "./account.ts";
import {
  decryptToken,
  digest,
  encryptToken,
  hashPassword,
  opaqueToken,
  validToken,
  verifyPassword,
} from "./crypto.ts";
import { invalidateOwner, ownerAudit } from "./owner.ts";
import { createAuthService } from "./service.ts";
import type { Current } from "./service.ts";
import type { AuthSettings } from "./settings.ts";
import { authCollections } from "./store.ts";
import type { AdminOperation, User } from "./store.ts";

type Restricted = { raw?: string; browser?: string };
const duration = 5 * 60_000;
const proofDuration = 10 * 60_000;
const maximumAttempts = 5;
const phaseError = () =>
  new AccountError(
    401,
    "MFA_CHALLENGE_REQUIRED",
    "Sign in to Studio to start a new verification.",
  );
const mfaError = () =>
  new AccountError(
    422,
    "INVALID_MFA",
    "This code could not be accepted. Try a fresh authenticator code.",
  );
const proofError = () =>
  new AccountError(
    403,
    "REAUTH_REQUIRED",
    "Confirm your current password and a fresh authenticator code.",
  );

export async function acceptedTotp(
  secret: string,
  code: string,
  epoch?: number,
) {
  if (!/^\d{6}$/.test(code)) return null;
  const { verify } = await import("otplib");
  const result = await verify({
    secret,
    token: code,
    period: 30,
    digits: 6,
    epochTolerance: 30,
    epoch,
  });
  return result.valid && "timeStep" in result ? result.timeStep : null;
}

const eligible = {
  role: "ADMIN" as const,
  status: "ACTIVE" as const,
  emailVerifiedAt: { $type: "date" as const },
  deletedAt: { $exists: false },
};
const version = (user: User) => user.mfa?.version ?? 0;
const versionFilter = (user: User) => ({
  _id: user._id,
  ...eligible,
  authVersion: user.authVersion,
  "mfa.version": version(user),
});

export async function guardAdminSession(
  db: mongo.Db,
  actor: Current,
  session: mongo.ClientSession,
) {
  const { users, sessions } = authCollections(db);
  const user = await users.findOneAndUpdate(
    { ...versionFilter(actor.user), "mfa.enabledAt": { $type: "date" } },
    { $currentDate: { updatedAt: true } },
    { session, returnDocument: "after" },
  );
  if (!user) return null;
  const live = await sessions.updateOne(
    {
      _id: actor.session._id,
      userId: user._id,
      assurance: "MFA",
      authVersion: user.authVersion,
      enrollmentVersion: version(user),
      revokedAt: { $exists: false },
      $expr: {
        $and: [
          { $gt: ["$idleExpiresAt", "$$NOW"] },
          { $gt: ["$absoluteExpiresAt", "$$NOW"] },
        ],
      },
    },
    { $currentDate: { updatedAt: true } },
    { session },
  );
  if (!live.matchedCount) return null;
  return user;
}

export function administrator(
  db: mongo.Db,
  client: mongo.MongoClient,
  settings: AuthSettings,
) {
  const { users, tokens, recoveryCodes } = authCollections(db);
  const auth = createAuthService(db, client, settings);
  const secureKey = () => {
    if (!settings.totp)
      throw new AccountError(
        503,
        "SERVICE_UNAVAILABLE",
        "Studio authentication is unavailable.",
      );
    return settings.totp;
  };
  const opened = (credentials: Restricted) => {
    if (!validToken(credentials.raw) || !validToken(credentials.browser))
      throw phaseError();
    return {
      purpose: "MFA_CHALLENGE" as const,
      tokenDigest: digest(credentials.raw),
      browserDigest: digest(credentials.browser),
      $expr: { $gt: ["$expiresAt", "$$NOW"] },
    };
  };
  async function challenge(user: User, session: mongo.ClientSession) {
    const raw = opaqueToken();
    const browser = opaqueToken();
    const now = new Date();
    const operation = user.mfa?.enabledAt ? "verify" : "enroll";
    await tokens.insertOne(
      {
        _id: new mongo.ObjectId(),
        purpose: "MFA_CHALLENGE",
        tokenDigest: digest(raw),
        browserDigest: digest(browser),
        userId: user._id,
        authVersion: user.authVersion,
        enrollmentVersion: version(user),
        operation,
        expiresAt: new Date(now.getTime() + duration),
        attemptCount: 0,
        createdAt: now,
        updatedAt: now,
      },
      { session },
    );
    return { raw, browser, phase: operation };
  }
  async function readChallenge(credentials: Restricted) {
    const criteria = opened(credentials);
    const record = await tokens.findOne({
      ...criteria,
      attemptCount: { $lt: maximumAttempts },
    });
    if (!record) throw phaseError();
    const user = await users.findOne({
      _id: record.userId,
      ...eligible,
      authVersion: record.authVersion,
      "mfa.version": record.enrollmentVersion,
    });
    if (!user || !!user.mfa?.enabledAt !== (record.operation === "verify"))
      throw phaseError();
    return { user, record, criteria };
  }
  async function guard(actor: Current, session: mongo.ClientSession) {
    const user = await guardAdminSession(db, actor, session);
    if (!user) throw proofError();
    return user;
  }
  function activeSecret(user: User) {
    const mfa = user.mfa;
    const key = secureKey();
    if (!mfa?.encryptedSecret || !mfa.enabledAt) throw phaseError();
    return decryptToken(
      key.key,
      key.keyId,
      "totp:" + user._id.toHexString() + ":" + mfa.version,
      mfa.encryptedSecret,
    );
  }
  async function markStep(
    user: User,
    step: number,
    session: mongo.ClientSession,
  ) {
    const written = await users.updateOne(
      {
        ...versionFilter(user),
        "mfa.enabledAt": { $type: "date" },
        $or: [
          { "mfa.lastAcceptedStep": { $exists: false } },
          { "mfa.lastAcceptedStep": { $lt: step } },
        ],
      },
      {
        $set: { "mfa.lastAcceptedStep": step },
        $currentDate: { updatedAt: true },
      },
      { session },
    );
    if (!written.matchedCount) throw mfaError();
  }
  async function replaceCodes(user: User, session: mongo.ClientSession) {
    const codes = Array.from({ length: 10 }, () => opaqueToken().slice(0, 22));
    await recoveryCodes.deleteMany({ userId: user._id }, { session });
    await recoveryCodes.insertMany(
      codes.map((code) => ({
        userId: user._id,
        enrollmentVersion: version(user),
        codeDigest: digest(code),
      })),
      { session },
    );
    return codes;
  }
  async function takeProof(
    actor: Current,
    operation: AdminOperation,
    raw: string,
    session: mongo.ClientSession,
  ) {
    const proof = await tokens.deleteOne(
      {
        purpose: "REAUTH",
        tokenDigest: digest(raw),
        authVersion: actor.user.authVersion,
        enrollmentVersion: version(actor.user),
        userId: actor.user._id,
        sessionId: actor.session._id,
        operation,
        $expr: { $gt: ["$expiresAt", "$$NOW"] },
      },
      { session },
    );
    if (!proof.deletedCount) throw proofError();
  }

  return {
    consumeProof: takeProof,
    async password(email: string, password: string) {
      secureKey();
      const user = await users.findOne({ ...eligible, emailNormalized: email });
      const valid = await verifyPassword(password, user?.passwordHash);
      if (!valid || !user) return null;
      return auth.transaction(async (session) => {
        const checked = await users.updateOne(
          versionFilter(user),
          { $currentDate: { updatedAt: true } },
          { session },
        );
        if (!checked.matchedCount) return null;
        return challenge(user, session);
      });
    },
    async status(credentials: Restricted) {
      const { record } = await readChallenge(credentials);
      return {
        phase: record.operation,
        setupIssued: !!record.encryptedContext,
      };
    },
    async cancel(credentials: Restricted) {
      if (!validToken(credentials.raw) || !validToken(credentials.browser))
        return;
      await tokens.deleteOne(opened(credentials));
    },
    async enroll(credentials: Restricted) {
      const key = secureKey();
      const { user, record, criteria } = await readChallenge(credentials);
      if (record.operation !== "enroll") throw phaseError();
      const [{ generateSecret, generateURI }, { default: qr }] =
        await Promise.all([import("otplib"), import("qrcode")]);
      const secret = generateSecret();
      const uri = generateURI({
        issuer: "Blogsy Studio",
        label: user.email,
        secret,
        digits: 6,
        period: 30,
      });
      const image = await qr.toDataURL(uri, { width: 280, margin: 2 });
      const encryptedContext = encryptToken(
        key.key,
        key.keyId,
        "pending:" + record.tokenDigest,
        secret,
      );
      const written = await tokens.updateOne(
        {
          ...criteria,
          _id: record._id,
          encryptedContext: { $exists: false },
          operation: "enroll",
        },
        { $set: { encryptedContext }, $currentDate: { updatedAt: true } },
      );
      if (!written.matchedCount)
        throw new AccountError(
          409,
          "SETUP_ALREADY_ISSUED",
          "The setup key was already shown. Sign in again to restart setup.",
        );
      return { secret, image };
    },
    async verify(
      credentials: Restricted,
      phase: "enroll" | "verify",
      input: { code: string; recovery?: boolean },
      previous?: string,
    ) {
      const key = secureKey();
      const { user, record, criteria } = await readChallenge(credentials);
      if (record.operation !== phase || (phase === "enroll" && input.recovery))
        throw phaseError();
      const reserved = await tokens.updateOne(
        {
          ...criteria,
          _id: record._id,
          attemptCount: { $lt: maximumAttempts },
        },
        { $inc: { attemptCount: 1 } },
      );
      if (!reserved.matchedCount) throw phaseError();
      if (phase === "enroll" && !record.encryptedContext) throw phaseError();
      const setup =
        phase === "enroll"
          ? decryptToken(
              key.key,
              key.keyId,
              "pending:" + record.tokenDigest,
              record.encryptedContext!,
            )
          : undefined;
      const step = input.recovery
        ? null
        : await acceptedTotp(setup ?? activeSecret(user), input.code);
      if (!input.recovery && step === null) throw mfaError();
      return auth.transaction(async (session) => {
        const checked = await tokens.deleteOne(
          { ...criteria, _id: record._id },
          { session },
        );
        if (!checked.deletedCount) throw phaseError();
        let owner = user;
        let codes: string[] | undefined;
        if (setup && step !== null) {
          const next = version(user) + 1;
          const mfa = {
            version: next,
            enabledAt: new Date(),
            lastAcceptedStep: step,
            encryptedSecret: encryptToken(
              key.key,
              key.keyId,
              "totp:" + user._id.toHexString() + ":" + next,
              setup,
            ),
          };
          const saved = await users.findOneAndUpdate(
            { ...versionFilter(user), "mfa.enabledAt": { $exists: false } },
            {
              $set: { mfa },
              $inc: { authVersion: 1 },
              $currentDate: { updatedAt: true },
            },
            { session, returnDocument: "after" },
          );
          if (!saved) throw phaseError();
          owner = saved;
          await invalidateOwner(db, owner._id, session);
          codes = await replaceCodes(owner, session);
          await ownerAudit(db, owner._id, "OWNER_MFA_ENROLLED", session);
        } else if (input.recovery) {
          const locked = await users.updateOne(
            versionFilter(user),
            { $currentDate: { updatedAt: true } },
            { session },
          );
          if (!locked.matchedCount) throw phaseError();
          const consumed = await recoveryCodes.updateOne(
            {
              userId: user._id,
              enrollmentVersion: version(user),
              codeDigest: digest(input.code),
              usedAt: { $exists: false },
            },
            { $currentDate: { usedAt: true } },
            { session },
          );
          if (!consumed.matchedCount) throw mfaError();
          await ownerAudit(db, owner._id, "OWNER_RECOVERY_CODE_USED", session);
        } else if (step !== null) await markStep(user, step, session);
        return {
          raw: await auth.issueSession(owner, session, previous),
          codes,
        };
      });
    },
    async reauthenticate(
      actor: Current,
      operation: AdminOperation,
      password: string,
      code: string,
    ) {
      if (!(await verifyPassword(password, actor.user.passwordHash)))
        throw proofError();
      const step = await acceptedTotp(activeSecret(actor.user), code);
      if (step === null) throw proofError();
      return auth.transaction(async (session) => {
        await guard(actor, session);
        await markStep(actor.user, step, session);
        const proof = opaqueToken();
        const now = new Date();
        await tokens.insertOne(
          {
            _id: new mongo.ObjectId(),
            purpose: "REAUTH",
            tokenDigest: digest(proof),
            userId: actor.user._id,
            sessionId: actor.session._id,
            authVersion: actor.user.authVersion,
            enrollmentVersion: version(actor.user),
            operation,
            expiresAt: new Date(now.getTime() + proofDuration),
            attemptCount: 0,
            createdAt: now,
            updatedAt: now,
          },
          { session },
        );
        return proof;
      });
    },
    async securityChange(
      actor: Current,
      operation: AdminOperation,
      proof: string,
      newPassword?: string,
    ) {
      const passwordHash =
        newPassword === undefined ? undefined : await hashPassword(newPassword);
      return auth.transaction(async (session) => {
        const user = await guard(actor, session);
        await takeProof(actor, operation, proof, session);
        const next = await users.findOneAndUpdate(
          versionFilter(user),
          {
            $inc: { authVersion: 1 },
            $currentDate: { updatedAt: true },
            $set: {
              ...(passwordHash ? { passwordHash } : {}),
              ...(operation === "admin-re-enroll"
                ? { mfa: { version: version(user) + 1 } }
                : {}),
            },
          },
          { session, returnDocument: "after" },
        );
        if (!next) throw proofError();
        await invalidateOwner(db, next._id, session);
        if (operation === "admin-re-enroll") {
          await recoveryCodes.deleteMany({ userId: next._id }, { session });
          await ownerAudit(db, next._id, "OWNER_MFA_REENROLL_STARTED", session);
          return { challenge: await challenge(next, session) };
        }
        if (operation === "admin-recovery-codes") {
          const codes = await replaceCodes(next, session);
          await ownerAudit(
            db,
            next._id,
            "OWNER_RECOVERY_CODES_REGENERATED",
            session,
          );
          return { codes, raw: await auth.issueSession(next, session) };
        }
        await ownerAudit(
          db,
          next._id,
          operation === "admin-password"
            ? "OWNER_PASSWORD_CHANGED"
            : "OWNER_SESSIONS_REVOKED",
          session,
        );
        return {};
      });
    },
  };
}
