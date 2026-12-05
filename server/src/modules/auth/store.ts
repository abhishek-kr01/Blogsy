import type { mongo } from "mongoose";

export type User = {
  _id: mongo.ObjectId;
  email: string;
  emailNormalized: string;
  displayName: string;
  bio?: string;
  passwordHash?: string;
  role: "READER" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED" | "DELETING";
  emailVerifiedAt?: Date;
  deletedAt?: Date;
  authVersion: number;
  commentRestricted: boolean;
  historyEnabled: boolean;
  historyGeneration: number;
  notificationPreferences: { replies: boolean };
  createdAt: Date;
  updatedAt: Date;
};

export type Session = {
  userId: mongo.ObjectId;
  tokenDigest: string;
  authVersion: number;
  assurance: "PASSWORD" | "VERIFIED_READER" | "MFA";
  issuedAt: Date;
  lastSeenAt: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
  expiresAt: Date;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type Purpose = "VERIFY_EMAIL" | "RESET_PASSWORD" | "CHANGE_EMAIL";
export type Operation = "email" | "delete" | "link" | "logout-all";
export type AuthToken = {
  _id: mongo.ObjectId;
  purpose: Purpose | "OIDC" | "REAUTH";
  tokenDigest: string;
  userId: mongo.ObjectId;
  authVersion: number;
  targetEmail?: string;
  sessionId?: mongo.ObjectId;
  operation?: Operation;
  expiresAt: Date;
  consumedAt?: Date;
  attemptCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type MailJob = {
  type: "MAIL_AUTH" | "ACCOUNT_DELETE";
  businessKey: string;
  payload?: {
    userId: mongo.ObjectId;
    tokenId?: mongo.ObjectId;
    kind: Purpose | "PASSWORD_CHANGED" | "EMAIL_CHANGED";
    targetEmail?: string;
    encryptedToken?: string;
  };
  deletionUserId?: mongo.ObjectId;
  deletionGuardIds?: string[];
  state:
    | "READY"
    | "RUNNING"
    | "RETRY"
    | "SUCCEEDED"
    | "DEAD"
    | "CANCELLED"
    | "NEEDS_REVIEW";
  runAt: Date;
  deliverBy: Date;
  attempts: number;
  maxAttempts: number;
  generation: number;
  leaseUntil?: Date;
  claimToken?: string;
  providerAttempted?: boolean;
  lastError?: string;
  providerId?: string;
  completedAt?: Date;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export function authCollections(db: mongo.Db) {
  return {
    users: db.collection<User>("users"),
    sessions: db.collection<Session>("sessions"),
    tokens: db.collection<AuthToken>("authTokens"),
    rates: db.collection<{
      _id: string;
      scopeKey: string;
      windowStart: Date;
      count: number;
      expiresAt: Date;
    }>("rateLimits"),
    jobs: db.collection<MailJob>("jobs"),
    identities: db.collection<{
      userId: mongo.ObjectId;
      issuer: string;
      subject: string;
      lastVerifiedEmail: string;
      linkedAt: Date;
      createdAt: Date;
      updatedAt: Date;
    }>("providerIdentities"),
    oidcDeletionGuards: db.collection<{
      _id: string;
      deletedAt: Date;
      expiresAt: Date;
    }>("oidcDeletionGuards"),
    oidc: db.collection<{
      _id: string;
      browserDigest: string;
      nonce: string;
      verifier: string;
      expiresAt: Date;
      startedAt: Date;
      returnTo: string;
      userId?: mongo.ObjectId;
      sessionId?: mongo.ObjectId;
      authVersion?: number;
      operation?: Operation | "proof";
      proofFor?: Operation;
    }>("oidcContexts"),
  };
}

export async function migrateAuth(db: mongo.Db) {
  const {
    users,
    sessions,
    tokens,
    rates,
    jobs,
    identities,
    oidc,
    oidcDeletionGuards,
  } = authCollections(db);
  await Promise.all([
    oidcDeletionGuards.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    identities.createIndexes([
      { key: { issuer: 1, subject: 1 }, unique: true },
      { key: { userId: 1, issuer: 1 }, unique: true },
    ]),
    oidc.createIndexes([
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
      { key: { userId: 1 } },
    ]),
    users.createIndexes([
      { key: { emailNormalized: 1 }, unique: true },
      {
        key: { role: 1 },
        name: "one_owner",
        unique: true,
        partialFilterExpression: { role: "ADMIN" },
      },
      { key: { role: 1, status: 1, createdAt: -1 } },
    ]),
    sessions.createIndexes([
      { key: { tokenDigest: 1 }, unique: true },
      { key: { userId: 1, lastSeenAt: -1 } },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]),
    tokens.createIndexes([
      { key: { tokenDigest: 1 }, unique: true },
      { key: { userId: 1, purpose: 1, consumedAt: 1 } },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]),
    rates.createIndexes([
      { key: { scopeKey: 1, windowStart: 1 }, unique: true },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]),
    jobs.createIndexes([
      { key: { businessKey: 1 }, unique: true },
      { key: { state: 1, runAt: 1, _id: 1 } },
      { key: { state: 1, leaseUntil: 1 } },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]),
  ]);
}
