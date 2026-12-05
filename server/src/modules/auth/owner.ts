import { emailAddress, newPassword } from "@blogsy/shared";
import { mongo } from "mongoose";
import { hashPassword } from "./crypto.ts";
import { createAuthService } from "./service.ts";
import type { AuthSettings } from "./settings.ts";
import { authCollections } from "./store.ts";

export async function ownerAudit(
  db: mongo.Db,
  owner: mongo.ObjectId,
  action: string,
  session: mongo.ClientSession,
  safeMetadata: Record<string, string> = {},
) {
  await authCollections(db).activity.insertOne(
    {
      actorId: owner,
      entityType: "USER",
      entityId: owner,
      action,
      safeMetadata,
      createdAt: new Date(),
    },
    { session },
  );
}

export async function invalidateOwner(
  db: mongo.Db,
  owner: mongo.ObjectId,
  session: mongo.ClientSession,
) {
  const { sessions, tokens } = authCollections(db);
  await sessions.updateMany(
    { userId: owner, revokedAt: { $exists: false } },
    { $currentDate: { revokedAt: true, updatedAt: true } },
    { session },
  );
  await tokens.deleteMany({ userId: owner }, { session });
}

export async function provisionOwner(
  db: mongo.Db,
  client: mongo.MongoClient,
  settings: AuthSettings,
  input: { email: string; password: string },
) {
  if (!settings.totp)
    throw new Error("Configure a dedicated TOTP key before provisioning.");
  const email = emailAddress.parse(input.email);
  const passwordHash = await hashPassword(newPassword.parse(input.password));
  const { users } = authCollections(db);
  const id = new mongo.ObjectId();
  await createAuthService(db, client, settings).transaction(async (session) => {
    const now = new Date();
    await users.insertOne(
      {
        _id: id,
        email,
        emailNormalized: email,
        displayName: "Owner",
        passwordHash,
        role: "ADMIN",
        status: "ACTIVE",
        emailVerifiedAt: now,
        authVersion: 1,
        mfa: { version: 0 },
        commentRestricted: false,
        historyEnabled: false,
        historyGeneration: 0,
        notificationPreferences: { replies: false },
        createdAt: now,
        updatedAt: now,
      },
      { session },
    );
    await ownerAudit(db, id, "OWNER_PROVISIONED", session);
  });
  return id;
}

export async function recoverOwner(
  db: mongo.Db,
  client: mongo.MongoClient,
  settings: AuthSettings,
  input: { email: string; password: string; resetMfa: boolean },
) {
  if (!settings.totp)
    throw new Error("Configure the TOTP encryption key before recovery.");
  const email = emailAddress.parse(input.email);
  const passwordHash = await hashPassword(newPassword.parse(input.password));
  const { users, recoveryCodes } = authCollections(db);
  await createAuthService(db, client, settings).transaction(async (session) => {
    const current = await users.findOne(
      {
        role: "ADMIN",
        status: "ACTIVE",
        emailNormalized: email,
        deletedAt: { $exists: false },
      },
      { session },
    );
    if (!current) throw new Error("Active owner not found.");
    await users.updateOne(
      { _id: current._id, role: "ADMIN", authVersion: current.authVersion },
      {
        $set: {
          passwordHash,
          ...(input.resetMfa
            ? { mfa: { version: (current.mfa?.version ?? 0) + 1 } }
            : {}),
        },
        $inc: { authVersion: 1 },
        $currentDate: { updatedAt: true },
      },
      { session },
    );
    await invalidateOwner(db, current._id, session);
    if (input.resetMfa)
      await recoveryCodes.deleteMany({ userId: current._id }, { session });
    await ownerAudit(
      db,
      current._id,
      input.resetMfa
        ? "OWNER_OFFLINE_MFA_RESET"
        : "OWNER_OFFLINE_PASSWORD_RESET",
      session,
    );
  });
}
