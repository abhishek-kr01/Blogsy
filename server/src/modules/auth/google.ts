import { countGrowth } from "../administration/growth.ts";
import { emailAddress, safeReaderReturn } from "@blogsy/shared";
import { mongo } from "mongoose";
import type * as OpenId from "openid-client";
import { AccountError, accountService, recentProof } from "./account.ts";
import {
  decryptToken,
  digest,
  encryptToken,
  mac,
  opaqueToken,
  validToken,
} from "./crypto.ts";
import { createAuthService, verifiedReader } from "./service.ts";
import type { Current } from "./service.ts";
import type { AuthSettings } from "./settings.ts";
import { authCollections } from "./store.ts";
import type { Operation } from "./store.ts";

export const googleIssuer = "https://accounts.google.com";
const callbackPath = "/api/v1/auth/google/callback";
const settingsPath = "/my-library/settings";
export type GoogleIdentity = {
  subject: string;
  email: string;
  displayName: string;
  authoritativeEmail: boolean;
};
type Checks = {
  nonce: string;
  state: string;
  verifier: string;
  recent: boolean;
};
export type GoogleProvider = {
  start: (parameters: Record<string, string>) => Promise<URL>;
  exchange: (url: URL, checks: Checks) => Promise<GoogleIdentity>;
};

export function createGoogleProvider(
  credentials: NonNullable<AuthSettings["google"]>,
  fetcher?: OpenId.CustomFetch,
): GoogleProvider {
  let config: Promise<OpenId.Configuration> | undefined;
  function configuration(oidc: typeof OpenId) {
    config ??= oidc
      .discovery(
        new URL(googleIssuer),
        credentials.id,
        {
          client_secret: credentials.secret,
          id_token_signed_response_alg: "RS256",
        },
        oidc.ClientSecretPost(credentials.secret),
        {
          timeout: 5,
          ...(fetcher ? { [oidc.customFetch]: fetcher } : {}),
          execute: [oidc.enableNonRepudiationChecks],
        },
      )
      .catch((error: unknown) => {
        config = undefined;
        throw error;
      });
    return config;
  }
  return {
    async start(parameters) {
      const oidc = await import("openid-client");
      return oidc.buildAuthorizationUrl(await configuration(oidc), parameters);
    },
    async exchange(url, checks) {
      const oidc = await import("openid-client");
      const tokens = await oidc.authorizationCodeGrant(
        await configuration(oidc),
        url,
        {
          expectedState: checks.state,
          expectedNonce: checks.nonce,
          pkceCodeVerifier: checks.verifier,
          ...(checks.recent ? { maxAge: 300 } : {}),
        },
      );
      const claims = tokens.claims();
      const email = emailAddress.safeParse(claims?.email);
      if (
        !claims ||
        claims.iss !== googleIssuer ||
        claims.email_verified !== true ||
        (checks.recent &&
          (!Number.isInteger(claims.auth_time) ||
            claims.auth_time! >
              Math.min(claims.iat, Math.floor(Date.now() / 1000)) + 30)) ||
        !email.success ||
        typeof claims.sub !== "string" ||
        !claims.sub.length ||
        claims.sub.length > 255 ||
        (claims.azp !== undefined && claims.azp !== credentials.id) ||
        (Array.isArray(claims.aud) &&
          claims.aud.length > 1 &&
          claims.azp !== credentials.id)
      ) {
        throw new Error("Google identity claims did not pass validation");
      }
      const name =
        typeof claims.name === "string" ? claims.name.trim().slice(0, 80) : "";
      return {
        subject: claims.sub,
        email: email.data,
        displayName: name || "Reader",
        authoritativeEmail:
          email.data.endsWith("@gmail.com") ||
          (typeof claims.hd === "string" && claims.hd.length > 0),
      };
    },
  };
}

export function googleService(
  db: mongo.Db,
  client: mongo.MongoClient,
  settings: AuthSettings,
  provider: GoogleProvider,
  origin: string,
) {
  const {
    users,
    identities,
    oidc: contexts,
    oidcDeletionGuards,
  } = authCollections(db);
  const auth = createAuthService(db, client, settings);
  const accounts = accountService(db, client, settings);
  const callback = new URL(callbackPath, origin);

  return {
    async start(
      browser: string,
      returnTo?: string,
      actor?: Current,
      linkProof?: string,
      proofFor?: Operation,
    ) {
      const oidc = await import("openid-client");
      const state = opaqueToken();
      const nonce = oidc.randomNonce();
      const verifier = oidc.randomPKCECodeVerifier();
      const key = digest(state);
      const startedAt = new Date();
      const expiresAt = new Date(startedAt.getTime() + 10 * 60_000);
      const destination = await provider.start({
        redirect_uri: callback.href,
        scope: "openid email profile",
        response_type: "code",
        state,
        nonce,
        code_challenge_method: "S256",
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        prompt: "select_account",
        ...(proofFor
          ? {
              max_age: "300",
              claims: JSON.stringify({
                id_token: { auth_time: { essential: true } },
              }),
            }
          : {}),
      });
      const record = {
        _id: key,
        browserDigest: digest(browser),
        nonce,
        startedAt,
        expiresAt,
        verifier: encryptToken(
          settings.encryptionKey,
          settings.keyId,
          "oidc:" + key,
          verifier,
        ),
        returnTo: actor ? settingsPath : safeReaderReturn(returnTo),
      };
      if (actor) {
        await auth.transaction(async (session) => {
          await accounts.guard(actor, session);
          if (!proofFor) {
            if (!linkProof) throw recentProof();
            await accounts.checkProof(actor, "link", linkProof, session);
          }
          await contexts.insertOne(
            {
              ...record,
              sessionId: actor.session._id,
              userId: actor.user._id,
              authVersion: actor.user.authVersion,
              operation: proofFor ? "proof" : "link",
              proofFor,
            },
            { session },
          );
        });
      } else await contexts.insertOne(record);
      return destination.href;
    },
    async finish(
      originalUrl: string,
      browser: string | undefined,
      previous: string | undefined,
    ) {
      const url = new URL(callback);
      const parameters = originalUrl.split("?")[1] ?? "";
      if (parameters.length > 4096)
        return { destination: "/sign-in?google=invalid" };
      url.search = parameters;
      const [state] = url.searchParams.getAll("state");
      if (
        url.searchParams.getAll("state").length !== 1 ||
        !validToken(state) ||
        !validToken(browser)
      )
        return { destination: "/sign-in?google=invalid" };
      const record = await contexts.findOneAndDelete({
        _id: digest(state),
        browserDigest: digest(browser),
        $expr: { $gt: ["$expiresAt", "$$NOW"] },
      });
      if (!record) return { destination: "/sign-in?google=invalid" };
      const back = record.operation ? settingsPath : "/sign-in";
      if (url.searchParams.has("error"))
        return {
          destination:
            back +
            "?google=" +
            (url.searchParams.get("error") === "access_denied"
              ? "cancelled"
              : "unavailable"),
        };
      if (
        url.searchParams.getAll("code").length !== 1 ||
        !url.searchParams.get("code")
      )
        return { destination: back + "?google=invalid" };

      let actor: Current | null = null;
      if (record.operation) {
        actor = await auth.current(previous, false);
        if (
          !actor ||
          !record.userId?.equals(actor.user._id) ||
          !record.sessionId?.equals(actor.session._id) ||
          record.authVersion !== actor.user.authVersion
        ) {
          return { destination: back + "?google=invalid" };
        }
      }
      let identity: GoogleIdentity;
      try {
        identity = await provider.exchange(url, {
          state,
          nonce: record.nonce,
          recent: record.operation === "proof",
          verifier: decryptToken(
            settings.encryptionKey,
            settings.keyId,
            "oidc:" + record._id,
            record.verifier,
          ),
        });
      } catch {
        return { destination: back + "?google=failed" };
      }

      const filter = { issuer: googleIssuer, subject: identity.subject };
      try {
        if (actor) {
          const owningActor = actor;
          if (record.operation === "proof") {
            if (!record.proofFor) throw recentProof();
            const operation = record.proofFor;
            const proof = await auth.transaction(async (session) => {
              await accounts.guard(owningActor, session);
              const existing = await identities.findOne(
                { ...filter, userId: owningActor.user._id },
                { session },
              );
              if (!existing) throw recentProof();
              return accounts.mint(owningActor, operation, session);
            });
            return {
              destination:
                settingsPath + "?google=confirmed&operation=" + operation,
              proof,
            };
          }
          await auth.transaction(async (session) => {
            const owner = await accounts.guard(owningActor, session);
            if (owner.emailNormalized !== identity.email) throw recentProof();
            const now = new Date();
            await identities.insertOne(
              {
                ...filter,
                userId: owner._id,
                lastVerifiedEmail: identity.email,
                linkedAt: now,
                createdAt: now,
                updatedAt: now,
              },
              { session },
            );
            await accounts.revokeAll(owningActor, session);
          });
          return { destination: "/sign-in?google=linked", clearSession: true };
        }

        const user = await auth.transaction(async (session) => {
          const blocked = await oidcDeletionGuards.findOne(
            {
              _id: {
                $in: [
                  "email:" + identity.email,
                  "subject:" + identity.subject,
                ].map((key) => mac(settings.rateKey, "oidc-deletion:" + key)),
              },
              deletedAt: { $gte: record.startedAt },
            },
            { session },
          );
          if (blocked) throw recentProof();
          const linked = await identities.findOne(filter, { session });
          if (linked) {
            const reader = await users.findOne(
              { _id: linked.userId },
              { session },
            );
            if (!reader || !verifiedReader(reader)) throw recentProof();
            await identities.updateOne(
              filter,
              {
                $set: { lastVerifiedEmail: identity.email },
                $currentDate: { updatedAt: true },
              },
              { session },
            );
            return reader;
          }
          const collision = await users.findOne(
            { emailNormalized: identity.email },
            { session },
          );
          if (collision) {
            if (
              collision.role !== "READER" ||
              collision.status !== "ACTIVE" ||
              collision.deletedAt
            )
              throw recentProof();
            return null;
          }
          if (!identity.authoritativeEmail) return null;
          const now = new Date();
          const reader = {
            _id: new mongo.ObjectId(),
            email: identity.email,
            emailNormalized: identity.email,
            displayName: identity.displayName,
            role: "READER" as const,
            status: "ACTIVE" as const,
            authVersion: 1,
            emailVerifiedAt: now,
            commentRestricted: false,
            historyEnabled: false,
            historyGeneration: 0,
            notificationPreferences: { replies: false },
            createdAt: now,
            updatedAt: now,
          };
          await users.insertOne(reader, { session });
          await countGrowth(db, "readersVerified", now, session);
          await identities.insertOne(
            {
              ...filter,
              userId: reader._id,
              lastVerifiedEmail: identity.email,
              linkedAt: now,
              createdAt: now,
              updatedAt: now,
            },
            { session },
          );
          return reader;
        });
        if (!user) return { destination: "/auth/link-account" };
        const raw = await auth.establish(user, previous);
        return raw
          ? { destination: record.returnTo, raw }
          : { destination: back + "?google=failed" };
      } catch (error) {
        if (
          error instanceof AccountError ||
          (error instanceof mongo.MongoServerError && error.code === 11000)
        )
          return { destination: back + "?google=failed" };
        throw error;
      }
    },
  };
}
