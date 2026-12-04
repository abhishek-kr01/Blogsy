import type { mongo } from "mongoose";

export type User = {
  _id: mongo.ObjectId;
  email: string;
  emailNormalized: string;
  displayName: string;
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

export type Purpose = "VERIFY_EMAIL" | "RESET_PASSWORD";
export type AuthToken = {
  _id: mongo.ObjectId;
  purpose: Purpose;
  tokenDigest: string;
  userId: mongo.ObjectId;
  authVersion: number;
  expiresAt: Date;
  consumedAt?: Date;
  attemptCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type MailJob = {
  type: "MAIL_AUTH";
  businessKey: string;
  payload?: {
    userId: mongo.ObjectId;
    tokenId?: mongo.ObjectId;
    kind: Purpose | "PASSWORD_CHANGED";
    encryptedToken?: string;
  };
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
  };
}

export async function migrateAuth(db: mongo.Db) {
  const { users, sessions, tokens, rates, jobs } = authCollections(db);
  await Promise.all([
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
