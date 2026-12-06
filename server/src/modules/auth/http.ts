import { isIP } from "node:net";
import {
  analytics,
  popularArticles,
  recordView,
  reportRange,
  rangeInput,
} from "../administration/metrics.ts";
import {
  activityLog,
  activityQuery,
  jobsList,
  jobsQuery,
  readers as readerManagement,
  readerQuery,
  retryJob,
  studioOverview,
} from "../administration/studio.ts";
import {
  publicSettings,
  readSettings,
  settingsUpdate,
  updateSettings,
} from "../administration/settings.ts";
import {
  registerInput,
  loginInput,
  emailInput,
  verifyInput,
  resetInput,
  emailAddress,
  newPassword,
  verificationToken,
} from "@blogsy/shared";
import type { ApiSuccess } from "@blogsy/shared";
import express from "express";
import type {
  CookieOptions,
  Request,
  Response,
  RequestHandler,
  ErrorRequestHandler,
} from "express";
import { mongo } from "mongoose";
import { z } from "zod";
import { sendError } from "../../common/responses.ts";
import {
  equal,
  mac,
  opaqueToken,
  PasswordCapacityError,
  validToken,
} from "./crypto.ts";
import type { AuthSettings } from "./settings.ts";
import { createAuthService } from "./service.ts";
import { authCollections, type User } from "./store.ts";
import { AccountError, accountService, recentProof } from "./account.ts";
import { createGoogleProvider, googleService } from "./google.ts";
import type { GoogleProvider } from "./google.ts";
import { editorial } from "../editorial/service.ts";
import { publication } from "../editorial/publication.ts";
import {
  scheduleInput,
  scheduleAction,
  scheduling,
} from "../editorial/scheduling.ts";
import { requestArticlePurge, restoreArticle } from "../editorial/lifecycle.ts";
import { ideaInput, ideaUpdate, ideaQuery, ideas } from "../editorial/ideas.ts";
import {
  generateWriting,
  reserveWriting,
  writingInput,
  type WritingProvider,
} from "../editorial/writing.ts";
import {
  mediaCapacity,
  mediaService,
  type MediaRuntime,
} from "../media/service.ts";
import { imageUpload } from "../media/multipart.ts";
import { limits } from "../media/storage.ts";
import {
  articleQuery,
  draftInput,
  draftVersion,
  objectId,
  paging,
  taxonomyInput,
  taxonomyKinds,
} from "../editorial/schema.ts";
import { administrator, guardAdminSession } from "./admin.ts";
import { registerCommunity } from "../community/http.ts";
import {
  registerCommunication,
  unsubscribeInput,
} from "../communication/http.ts";
import { subscriptions } from "../communication/subscriptions.ts";
import {
  reconcileEvents,
  recordWebhook,
  verifyWebhook,
} from "../communication/webhook.ts";
import { notify } from "../communication/notifications.ts";

const csrfAge = 30 * 60_000;
const minutes = 60_000;

export function cookieValue(header: string | undefined, name: string) {
  const matches = header
    ?.split(";")
    .map((item) => item.trim())
    .filter((item) => item.startsWith(name + "="));
  return matches?.length === 1 ? matches[0]?.slice(name.length + 1) : undefined;
}

function success<T>(response: Response, data: T, status = 200) {
  const body: ApiSuccess<T> = { success: true, data };
  return response.status(status).json(body);
}

export async function limitRequests(
  db: mongo.Db,
  key: Buffer,
  action: string,
  subjects: [string, number][],
  windowMs: number,
  time = Date.now(),
) {
  const windowStart = new Date(Math.floor(time / windowMs) * windowMs);
  const expiresAt = new Date(windowStart.getTime() + windowMs);
  const rates = authCollections(db).rates;
  for (const [value, limit] of subjects) {
    const scopeKey = mac(key, JSON.stringify([action, value]));
    const _id = scopeKey + ":" + windowStart.getTime();
    const update = [
      {
        $set: {
          scopeKey,
          windowStart,
          expiresAt,
          count: {
            $min: [limit + 1, { $add: [{ $ifNull: ["$count", 0] }, 1] }],
          },
        },
      },
    ];
    const counter = await rates
      .findOneAndUpdate({ _id }, update, {
        upsert: true,
        returnDocument: "after",
      })
      .catch((error: unknown) => {
        if ((error as { code?: number }).code !== 11000) throw error;
        return rates.findOneAndUpdate({ _id }, update, {
          returnDocument: "after",
        });
      });
    if (!counter || counter.count > limit)
      return Math.max(1, Math.ceil((expiresAt.getTime() - time) / 1000));
  }
  return 0;
}

type Context = { db: mongo.Db; client: mongo.MongoClient };
type AuthHttp = {
  media?: MediaRuntime;
  database: () => Promise<Context | undefined>;
  origin: string;
  secure: boolean;
  settings: AuthSettings;
  googleProvider?: GoogleProvider;
  writingProvider?: WritingProvider;
};

export function authRouter({
  media = { timeout: 5000, concurrency: 1 },
  database,
  origin,
  secure,
  settings,
  googleProvider,
  writingProvider,
}: AuthHttp) {
  const router = express.Router();
  const withMediaCapacity = mediaCapacity(media);
  const sessionName = secure ? "__Host-blogsy_session" : "blogsy_session_local";
  const csrfName = secure ? "__Host-blogsy_csrf" : "blogsy_csrf_local";
  const googleName = secure ? "__Host-blogsy_oidc" : "blogsy_oidc_local";
  const proofName = secure ? "__Host-blogsy_proof" : "blogsy_proof_local";
  const challengeName = secure ? "__Host-blogsy_mfa" : "blogsy_mfa_local";
  const bindingName = secure
    ? "__Host-blogsy_mfa_browser"
    : "blogsy_mfa_browser_local";
  const provider =
    googleProvider ??
    (settings.google && createGoogleProvider(settings.google));
  const cookie: CookieOptions = {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
  };
  const authorization = (request: Request) =>
    cookieValue(request.headers.cookie, sessionName);
  const restricted = (request: Request) => ({
    raw: cookieValue(request.headers.cookie, challengeName),
    browser: cookieValue(request.headers.cookie, bindingName),
  });
  function setChallenge(
    response: Response,
    value: { raw: string; browser: string },
  ) {
    response.cookie(challengeName, value.raw, {
      ...cookie,
      maxAge: 5 * minutes,
    });
    response.cookie(bindingName, value.browser, {
      ...cookie,
      maxAge: 5 * minutes,
    });
  }
  function clearChallenge(response: Response) {
    response.clearCookie(challengeName, cookie);
    response.clearCookie(bindingName, cookie);
  }
  function setSession(response: Response, raw: string, owner = false) {
    response.cookie(sessionName, raw, {
      ...cookie,
      maxAge: (owner ? 1 : 30) * 86_400_000,
    });
    response.clearCookie(csrfName, cookie);
    response.clearCookie(proofName, cookie);
    clearChallenge(response);
  }
  const preauth = (request: Request) => {
    const value = cookieValue(request.headers.cookie, csrfName);
    const [nonce, stamp, signed, extra] = value?.split(".") ?? [];
    const expiry = Number(stamp);
    return validToken(nonce) &&
      validToken(signed) &&
      !extra &&
      Number.isSafeInteger(expiry) &&
      expiry > Date.now() &&
      expiry <= Date.now() + csrfAge &&
      equal(signed, mac(settings.csrfKey, "cookie:" + nonce + "." + stamp))
      ? nonce
      : undefined;
  };

  async function csrfBinding(request: Request, context: Context) {
    const raw = authorization(request);
    if (
      validToken(raw) &&
      ((await service(context).current(raw, false)) ||
        (await service(context).current(raw, false, "ADMIN")))
    )
      return "session:" + raw;
    const nonce = preauth(request);
    return nonce ? "preauth:" + nonce : undefined;
  }

  const noStore: RequestHandler = (_request, response, next) => {
    response.set({
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    });
    next();
  };
  function unavailable(response: Response) {
    return sendError(
      response,
      503,
      "SERVICE_UNAVAILABLE",
      "Authentication is temporarily unavailable.",
    );
  }
  function invalidLink(response: Response) {
    return sendError(
      response,
      422,
      "INVALID_LINK",
      "This link is invalid, expired, or already used.",
    );
  }

  router.get("/auth/csrf", noStore, async (request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    let binding = await csrfBinding(request, context);
    if (!binding) {
      const nonce = opaqueToken();
      const signed = nonce + "." + (Date.now() + csrfAge);
      response.cookie(
        csrfName,
        signed + "." + mac(settings.csrfKey, "cookie:" + signed),
        { ...cookie, maxAge: csrfAge },
      );
      binding = "preauth:" + nonce;
    }
    success(response, { token: mac(settings.csrfKey, binding) });
  });

  const parse = express.json({ limit: "4kb", strict: true });
  const parseDraft = express.json({ limit: "640kb", strict: true });
  const parseText = express.json({ limit: "96kb", strict: true });
  function mutation<T extends z.ZodType>(
    path: string,
    schema: T,
    handler: (
      input: z.output<T>,
      context: Context,
      request: Request,
      response: Response,
    ) => Promise<unknown>,
    method: "post" | "patch" | "delete" | "put" = "post",
    body: boolean | "multipart" | "editorial-text" | "text" = false,
  ) {
    router[method](
      path.startsWith("/") ? path : "/auth/" + path,
      noStore,
      async (request, response, next) => {
        if (request.get("origin") !== origin)
          return sendError(
            response,
            403,
            "CSRF_INVALID",
            "Request could not be verified.",
          );
        if (
          !request.is(
            body === "multipart" ? "multipart/form-data" : "application/json",
          )
        )
          return sendError(
            response,
            415,
            "UNSUPPORTED_MEDIA_TYPE",
            body === "multipart"
              ? "Use a multipart image upload."
              : "Use application/json.",
          );
        const context = await database();
        if (!context) return unavailable(response);
        const token = request.get("x-csrf-token");
        const binding = validToken(token)
          ? await csrfBinding(request, context)
          : undefined;
        if (!binding || !token || !equal(token, mac(settings.csrfKey, binding)))
          return sendError(
            response,
            403,
            "CSRF_INVALID",
            "Request could not be verified.",
          );
        response.locals.authContext = context;
        if (body === true || body === "editorial-text")
          await owner(context, request);
        next();
      },
      body === "multipart"
        ? (_request, _response, next) => next()
        : body === "editorial-text" || body === "text"
          ? parseText
          : body
            ? parseDraft
            : parse,
      async (request, response) => {
        const parsed = schema.safeParse(
          body === "multipart" ? {} : request.body,
        );
        if (!parsed.success)
          return sendError(
            response,
            422,
            "VALIDATION_ERROR",
            "Check the information you entered.",
          );
        return handler(
          parsed.data,
          response.locals.authContext as Context,
          request,
          response,
        );
      },
    );
  }

  async function limited(
    context: Context,
    request: Request,
    response: Response,
    action: string,
    network: number,
    window: number,
    identifier?: string,
    perIdentifier = 3,
  ) {
    const ip = request.ip;
    const subjects: [string, number][] = [
      ["network:" + (ip && isIP(ip) ? ip : "unknown"), network],
    ];
    if (identifier) subjects.push(["identifier:" + identifier, perIdentifier]);
    const seconds = await limitRequests(
      context.db,
      settings.rateKey,
      action,
      subjects,
      window * minutes,
    );
    if (!seconds) return false;
    response.set("Retry-After", String(seconds));
    sendError(
      response,
      429,
      "RATE_LIMITED",
      "Too many attempts. Wait before trying again.",
    );
    return true;
  }

  const acknowledged = (response: Response) =>
    success(response, { status: "accepted" }, 202);
  const service = (context: Context) =>
    createAuthService(context.db, context.client, settings);
  const admin = (context: Context) =>
    administrator(context.db, context.client, settings);

  mutation(
    "register",
    registerInput,
    async (input, context, request, response) => {
      if (
        await limited(
          context,
          request,
          response,
          "register",
          5,
          60,
          input.email,
        )
      )
        return;
      await service(context).register(input);
      return acknowledged(response);
    },
  );
  mutation(
    "resend-verification",
    emailInput,
    async ({ email }, context, request, response) => {
      if (await limited(context, request, response, "resend", 20, 60, email))
        return;
      await service(context).requestToken(email, "VERIFY_EMAIL");
      return acknowledged(response);
    },
  );
  mutation(
    "forgot-password",
    emailInput,
    async ({ email }, context, request, response) => {
      if (await limited(context, request, response, "recover", 20, 60, email))
        return;
      await service(context).requestToken(email, "RESET_PASSWORD");
      return acknowledged(response);
    },
  );
  mutation(
    "verify-email",
    verifyInput,
    async ({ token, password }, context, request, response) => {
      if (await limited(context, request, response, "verify", 30, 15, token, 5))
        return;
      return (await service(context).verifyEmail(token, password))
        ? success(response, { status: "verified" })
        : sendError(
            response,
            422,
            "INVALID_LINK",
            "Could not verify your email. Check your registration password or request a new link.",
          );
    },
  );
  mutation(
    "reset-password",
    resetInput,
    async ({ token, newPassword }, context, request, response) => {
      if (await limited(context, request, response, "reset", 20, 15)) return;
      if (!(await service(context).reset(token, newPassword)))
        return invalidLink(response);
      // Reset can run in another reader's browser. Only clear a now-invalid local cookie.
      const raw = authorization(request);
      if (
        raw &&
        !(await service(context).current(raw, false)) &&
        !(await service(context).current(raw, false, "ADMIN"))
      )
        response.clearCookie(sessionName, cookie);
      return success(response, { status: "password_reset" });
    },
  );
  mutation("login", loginInput, async (input, context, request, response) => {
    if (
      await limited(context, request, response, "login", 30, 15, input.email, 5)
    )
      return;
    if (input.intent === "studio") {
      const pending = await admin(context).password(
        input.email,
        input.password,
      );
      if (pending) {
        setChallenge(response, pending);
        return success(response, {
          next:
            pending.phase === "enroll" ? "/studio/mfa/enroll" : "/studio/mfa",
        });
      }
    }
    const login =
      input.intent === "studio"
        ? null
        : await service(context).login(input, authorization(request));
    if (!login)
      return sendError(
        response,
        401,
        "INVALID_CREDENTIALS",
        "Could not sign in. Check your credentials and verify your email.",
      );
    setSession(response, login.raw);
    return success(response, {
      account: login.account,
      returnTo: login.returnTo,
    });
  });
  mutation(
    "logout",
    emailInput.omit({ email: true }).strict(),
    async (_input, context, request, response) => {
      const raw = authorization(request);
      if (!(await service(context).current(raw, false)))
        return sendError(
          response,
          401,
          "AUTH_REQUIRED",
          "Sign in to continue.",
        );
      await service(context).revoke(raw);
      response.clearCookie(sessionName, cookie);
      return response.status(204).end();
    },
  );

  router.get("/me", noStore, async (request, response) => {
    const raw = authorization(request);
    if (!validToken(raw))
      return sendError(response, 401, "AUTH_REQUIRED", "Sign in to continue.");
    const context = await database();
    if (!context) return unavailable(response);
    const account = await service(context).me(raw);
    return account
      ? success(response, account)
      : sendError(response, 401, "SESSION_EXPIRED", "Sign in to continue.");
  });

  const accounts = (context: Context) =>
    accountService(context.db, context.client, settings);
  const operations = z.enum(["email", "delete", "link", "logout-all"]);
  const password = loginInput.shape.password;
  const proof = verificationToken.optional();
  const proofFrom = (request: Request, input?: string) => {
    const value = input ?? cookieValue(request.headers.cookie, proofName);
    if (!validToken(value)) throw recentProof();
    return value;
  };
  async function reader(context: Context, request: Request) {
    const actor = await service(context).current(authorization(request), false);
    if (!actor)
      throw new AccountError(401, "AUTH_REQUIRED", "Sign in to continue.");
    return actor;
  }
  const clearIdentity = (response: Response) => {
    response.clearCookie(sessionName, cookie);
    response.clearCookie(proofName, cookie);
  };
  const sessionId = z.string().regex(/^[a-fA-F0-9]{24}$/);
  const empty = z.object({}).strict();
  const code = z.string().regex(/^\d{6}$/);
  const adminOperations = z.enum([
    "article-purge",
    "reader-status",
    "retry-job",
    "admin-password",
    "admin-recovery-codes",
    "admin-re-enroll",
    "admin-logout-all",
  ]);
  async function owner(context: Context, request: Request, touch = false) {
    const actor = await service(context).current(
      authorization(request),
      touch,
      "ADMIN",
    );
    if (!actor)
      throw new AccountError(
        401,
        "AUTH_REQUIRED",
        "Sign in to Studio and verify MFA.",
      );
    return actor;
  }
  async function editorialFor(context: Context, request: Request) {
    const actor = await owner(context, request);
    return editorial(context.db, context.client, actor.user._id);
  }
  function editorialId(request: Request) {
    const id = objectId.safeParse(request.params.id);
    if (!id.success)
      throw new AccountError(
        404,
        "NOT_FOUND",
        "The requested editorial item could not be found.",
      );
    return new mongo.ObjectId(id.data);
  }
  function editorialGet(
    path: string,
    handle: (
      service: ReturnType<typeof editorial>,
      request: Request,
    ) => Promise<unknown>,
  ) {
    router.get(path, noStore, async (request, response) => {
      const context = await database();
      if (!context) return unavailable(response);
      return success(
        response,
        await handle(await editorialFor(context, request), request),
      );
    });
  }
  function query<T extends z.ZodType>(
    schema: T,
    request: Request,
  ): z.output<T> {
    const result = schema.safeParse(request.query);
    if (!result.success)
      throw new AccountError(
        422,
        "VALIDATION_ERROR",
        "Check the selected search and page options.",
      );
    return result.data;
  }
  const mediaQuery = paging.extend({
    purpose: z.enum(["ARTICLE", "BRAND"]).optional(),
    status: z
      .enum(["PROCESSING", "READY", "FAILED", "DELETING", "DELETED"])
      .optional(),
  });
  function mediaFor(
    context: Context,
    actor: Awaited<ReturnType<typeof owner>>,
  ) {
    return mediaService(context.db, context.client, actor, media);
  }
  router.get("/admin/media", noStore, async (request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    return success(
      response,
      await mediaFor(context, await owner(context, request)).list(
        query(mediaQuery, request),
      ),
    );
  });
  async function uploadMedia(
    context: Context,
    request: Request,
    response: Response,
    avatar: boolean,
  ) {
    const actor = await (avatar
      ? reader(context, request)
      : owner(context, request));
    if (
      await limited(
        context,
        request,
        response,
        avatar ? "avatar-upload" : "studio-upload",
        30,
        15,
        actor.user._id.toHexString(),
        avatar ? 8 : 25,
      )
    )
      return;
    const purpose = avatar
      ? "AVATAR"
      : query(
          z.object({
            purpose: z.enum(["ARTICLE", "BRAND"]).default("ARTICLE"),
          }),
          request,
        ).purpose;
    const item = await withMediaCapacity(async () =>
      mediaFor(context, actor).upload(
        await imageUpload(request, limits[purpose], media.shutdown),
        purpose,
      ),
    );
    return success(response, item, 201);
  }
  mutation(
    "/admin/media",
    empty,
    (_input, context, request, response) =>
      uploadMedia(context, request, response, false),
    "post",
    "multipart",
  );
  mutation(
    "/me/avatar",
    empty,
    (_input, context, request, response) =>
      uploadMedia(context, request, response, true),
    "post",
    "multipart",
  );
  mutation(
    "/admin/media/:id",
    z
      .object({
        defaultAlt: z.string().trim().max(300),
        caption: z.string().trim().max(600),
      })
      .strict(),
    async (input, context, request, response) =>
      success(
        response,
        await mediaFor(context, await owner(context, request)).metadata(
          editorialId(request),
          input,
        ),
      ),
    "patch",
  );
  mutation(
    "/admin/media/:id",
    empty,
    async (_input, context, request, response) => {
      await mediaFor(context, await owner(context, request)).remove(
        editorialId(request),
      );
      return success(response, { status: "DELETING" }, 202);
    },
    "delete",
  );
  mutation(
    "/me/avatar",
    empty,
    async (_input, context, request, response) => {
      await mediaFor(context, await reader(context, request)).removeAvatar();
      return response.status(204).end();
    },
    "delete",
  );
  async function serveImage(
    request: Request,
    response: Response,
    avatar: boolean,
  ) {
    const context = await database();
    if (!context) return unavailable(response);
    const actor = await (avatar
      ? reader(context, request)
      : owner(context, request));
    const variant = avatar
      ? "avatar"
      : query(
          z.object({
            variant: z
              .string()
              .regex(/^(?:default|[0-9]{1,4})$/)
              .default("default"),
          }),
          request,
        ).variant;
    const bytes = await mediaFor(context, actor).bytes(
      editorialId(request),
      variant,
      avatar,
    );
    return response
      .set({
        "Content-Type": "image/webp",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Robots-Tag": "noindex, nofollow",
      })
      .send(bytes);
  }
  router.get("/admin/media/:id/private", noStore, (request, response) =>
    serveImage(request, response, false),
  );
  router.get("/me/avatar/:id", noStore, (request, response) =>
    serveImage(request, response, true),
  );
  const accountRequired = () =>
    new AccountError(401, "AUTH_REQUIRED", "Sign in to continue.");
  async function communityActor(
    context: Context,
    request: Request,
    gate: "reader" | "member" | "owner",
  ) {
    if (gate === "owner") return owner(context, request);
    const auth = service(context);
    const raw = authorization(request);
    const actor =
      (await auth.current(raw, false)) ??
      (gate === "member" ? await auth.current(raw, false, "ADMIN") : null);
    if (!actor) throw accountRequired();
    return actor;
  }
  function communityGet(
    path: string,
    gate: "public" | "reader" | "member" | "owner",
    handle: (
      db: Context["db"],
      request: Request,
      actor: Awaited<ReturnType<typeof communityActor>> | null,
    ) => Promise<unknown>,
  ) {
    router.get(path, noStore, async (request, response) => {
      const context = await database();
      if (!context) return unavailable(response);
      const actor =
        gate === "public" ? null : await communityActor(context, request, gate);
      return success(response, await handle(context.db, request, actor));
    });
  }
  function communityWrite<T extends z.ZodType>(
    method: "put" | "post" | "delete" | "patch",
    path: string,
    schema: T,
    gate: "reader" | "member" | "owner",
    run: (
      db: Context["db"],
      input: z.output<T>,
      request: Request,
      user: User,
      session: mongo.ClientSession,
    ) => Promise<unknown>,
    status = 200,
    abuse?: { action: string; limit: number },
    body?: "text",
  ) {
    mutation(
      path,
      schema,
      async (input, context, request, response) => {
        const actor = await communityActor(context, request, gate);
        if (
          abuse &&
          (await limited(
            context,
            request,
            response,
            abuse.action,
            180,
            10,
            String(actor.user._id),
            abuse.limit,
          ))
        )
          return;
        const result = await service(context).transaction(async (session) => {
          const user =
            actor.user.role === "ADMIN"
              ? await guardAdminSession(context.db, actor, session)
              : await accountService(
                  context.db,
                  context.client,
                  settings,
                ).guard(actor, session);
          if (!user) throw accountRequired();
          return run(context.db, input, request, user, session);
        });
        if (status === 204) return response.sendStatus(204);
        return success(
          response,
          result === false ? { status: "received" } : result,
          status === 201 && result === false ? 200 : status,
        );
      },
      method,
      body && gate === "owner" ? "editorial-text" : body,
    );
  }
  router.get("/publication/settings", noStore, async (_request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    return success(response, await publicSettings(context.db));
  });
  router.get("/publication/popular", noStore, async (_request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    const range = reportRange({});
    const items = await popularArticles(
      context.db,
      { $gte: range.from, $lte: range.to },
      5,
    );
    return success(response, {
      items: items.map(({ title, slug, views }) => ({ title, slug, views })),
    });
  });
  router.post("/articles/:id/view", noStore, async (request, response) => {
    const site = request.get("sec-fetch-site");
    if (request.get("origin") !== origin || (site && site !== "same-origin"))
      return sendError(
        response,
        403,
        "INVALID_VIEW",
        "This view could not be recorded.",
      );
    const parsed = objectId.safeParse(request.params.id);
    if (!parsed.success) return response.sendStatus(204);
    const context = await database();
    if (!context) return unavailable(response);
    if (await limited(context, request, response, "article-view", 60, 120))
      return;
    await recordView(
      context.db,
      context.client,
      settings.rateKey,
      new mongo.ObjectId(parsed.data),
      request.ip ?? "",
      request.get("user-agent") ?? "",
    );
    return response.sendStatus(204);
  });
  registerCommunity({
    get: communityGet,
    write: communityWrite,
    id: editorialId,
    query,
  });
  // The standard one-click request has scoped token proof and no cookie or Origin.
  router.get("/newsletter/unsubscribe", noStore, (request, response) => {
    const token = unsubscribeInput.safeParse(request.query.token);
    return response
      .set("Referrer-Policy", "no-referrer")
      .redirect(
        303,
        "/newsletter/unsubscribe" +
          (token.success ? "#token=" + token.data : ""),
      );
  });
  router.post(
    "/newsletter/unsubscribe",
    noStore,
    express.urlencoded({ extended: false, limit: "1kb", parameterLimit: 2 }),
    async (request, response, next) => {
      if (!request.is("application/x-www-form-urlencoded")) return next();
      const token = unsubscribeInput.safeParse(request.query.token);
      if (!token.success || request.body?.["List-Unsubscribe"] !== "One-Click")
        return sendError(
          response,
          422,
          "INVALID_LINK",
          "This newsletter link is invalid.",
        );
      const context = await database();
      if (!context) return unavailable(response);
      await service(context).transaction((session) =>
        subscriptions(context.db, settings).unsubscribe(token.data, session),
      );
      return response.sendStatus(204);
    },
  );
  registerCommunication(
    {
      get: communityGet,
      write: communityWrite,
      id: editorialId,
      query,
    },
    (path, schema, status, run, body) => {
      mutation(
        path,
        schema,
        async (input, context, request, response) => {
          const email =
            input &&
            typeof input === "object" &&
            "email" in input &&
            typeof input.email === "string"
              ? input.email
              : undefined;
          if (await limited(context, request, response, path, 20, 60, email))
            return;
          const auth = service(context);
          const actor =
            path === "/contact"
              ? await auth.current(authorization(request), false)
              : null;
          const result = await auth.transaction(async (session) => {
            const user = actor
              ? await accountService(
                  context.db,
                  context.client,
                  settings,
                ).guard(actor, session)
              : undefined;
            return run(context.db, input, user, session);
          });
          return success(response, result, status);
        },
        "post",
        body,
      );
    },
    settings,
    origin,
  );

  router.post(
    "/webhooks/resend",
    noStore,
    express.raw({ type: "application/json", limit: "64kb", inflate: false }),
    async (request, response) => {
      const secret = settings.resendWebhookSecret;
      if (!secret) return unavailable(response);
      const raw: unknown = request.body;
      const id = request.get("svix-id") ?? "";
      if (
        !Buffer.isBuffer(raw) ||
        !verifyWebhook(
          secret,
          raw,
          id,
          request.get("svix-timestamp") ?? "",
          request.get("svix-signature") ?? "",
        )
      )
        return sendError(
          response,
          400,
          "INVALID_WEBHOOK",
          "Webhook could not be verified.",
        );
      const context = await database();
      if (!context) return unavailable(response);
      if (!(await recordWebhook(context.db, context.client, settings, raw, id)))
        return sendError(
          response,
          400,
          "INVALID_WEBHOOK",
          "Webhook could not be processed.",
        );
      return response.sendStatus(204);
    },
  );

  async function publishFor(context: Context, request: Request) {
    return publication(
      context.db,
      context.client,
      await owner(context, request),
      media,
    );
  }
  const operationKey = z.string().regex(/^[A-Za-z0-9_-]{16,128}$/);
  mutation(
    "/admin/articles/:id/publish",
    z
      .object({
        expectedDraftVersion: draftVersion,
        revisionId: objectId.optional(),
        requestKey: operationKey,
        confirm: z.literal(true),
      })
      .strict(),
    async (input, context, request, response) => {
      const actor = await owner(context, request);
      const id = editorialId(request);
      try {
        return success(
          response,
          await publication(context.db, context.client, actor, media).publish(
            id,
            input,
          ),
        );
      } catch (cause) {
        if (
          cause instanceof AccountError &&
          cause.code === "PUBLICATION_MEDIA"
        ) {
          await service(context).transaction(async (session) => {
            await guardAdminSession(context.db, actor, session);
            await notify(
              context.db,
              actor.user._id,
              "PUBLICATION_FAILURE",
              id,
              session,
              String(input.expectedDraftVersion),
            );
          });
        }
        throw cause;
      }
    },
  );
  mutation(
    "/admin/articles/:id/unpublish",
    z
      .object({
        expectedDraftVersion: draftVersion,
        expectedGeneration: z.number().int().nonnegative(),
        confirm: z.literal(true),
      })
      .strict(),
    async (input, context, request, response) =>
      success(
        response,
        await (
          await publishFor(context, request)
        ).unpublish(
          editorialId(request),
          input.expectedDraftVersion,
          input.expectedGeneration,
        ),
      ),
  );
  function studioMutation<T extends z.ZodType>(
    path: string,
    schema: T,
    handler: (
      input: z.output<T>,
      context: Context,
      request: Request,
      actor: NonNullable<Awaited<ReturnType<typeof owner>>>,
      session: mongo.ClientSession,
    ) => Promise<unknown>,
    method: "post" | "patch" | "delete" = "post",
    largerBody = false,
    status = 200,
  ) {
    mutation(
      path,
      schema,
      async (input, context, request, response) => {
        const actor = await owner(context, request);
        const result = await service(context).transaction(async (session) => {
          if (!(await guardAdminSession(context.db, actor, session)))
            throw accountRequired();
          return handler(input, context, request, actor, session);
        });
        return status === 204
          ? response.sendStatus(status)
          : success(response, result, status);
      },
      method,
      largerBody ? "editorial-text" : false,
    );
  }
  communityGet("/admin/overview", "owner", (db) => studioOverview(db));
  communityGet("/admin/analytics", "owner", (db, request) =>
    analytics(db, reportRange(query(rangeInput, request))),
  );
  communityGet("/admin/activity", "owner", (db, request) =>
    activityLog(db, query(activityQuery, request)),
  );
  communityGet("/admin/jobs", "owner", (db, request) =>
    jobsList(db, query(jobsQuery, request)),
  );
  communityGet("/admin/settings", "owner", async (db) => ({
    ...(await readSettings(db)),
    providers: {
      mail: settings.transport,
      deliveryEvents: Boolean(settings.resendWebhookSecret),
      ai: Boolean(writingProvider),
    },
  }));
  communityGet("/admin/readers", "owner", (db, request) =>
    readerManagement(db).list(query(readerQuery, request)),
  );
  communityGet("/admin/readers/:id", "owner", (db, request) =>
    readerManagement(db).detail(editorialId(request)),
  );
  studioMutation(
    "/admin/settings",
    settingsUpdate,
    (input, context, _request, actor, session) =>
      updateSettings(context.db, actor.user._id, input, session),
    "patch",
    true,
  );
  const sensitiveAction = z
    .object({
      reason: z.enum(["POLICY_REVIEW", "CORRECTION", "RECOVERY"]),
      confirm: z.literal(true),
      proof: verificationToken,
    })
    .strict();
  for (const action of ["suspend", "restore"] as const) {
    studioMutation(
      "/admin/readers/:id/" + action,
      sensitiveAction,
      async (input, context, request, actor, session) => {
        await admin(context).consumeProof(
          actor,
          "reader-status",
          input.proof,
          session,
        );
        return readerManagement(context.db).changeStatus(
          actor.user._id,
          editorialId(request),
          action,
          input.reason,
          session,
        );
      },
    );
  }
  studioMutation(
    "/admin/jobs/:id/retry",
    sensitiveAction.extend({ expectedUpdatedAt: z.iso.datetime() }),
    async (input, context, request, actor, session) => {
      await admin(context).consumeProof(
        actor,
        "retry-job",
        input.proof,
        session,
      );
      return retryJob(
        context.db,
        context.client,
        actor.user._id,
        editorialId(request),
        input.reason,
        new Date(input.expectedUpdatedAt),
        session,
      );
    },
  );
  mutation(
    "/admin/jobs/reconcile",
    z.object({ confirm: z.literal(true) }).strict(),
    async (_input, context, request, response) => {
      const actor = await owner(context, request);
      await service(context).transaction(async (session) => {
        if (!(await guardAdminSession(context.db, actor, session)))
          throw accountRequired();
        await authCollections(context.db).activity.insertOne(
          {
            actorId: actor.user._id,
            entityId: actor.user._id,
            entityType: "USER",
            action: "DELIVERY_RECONCILIATION_REQUESTED",
            safeMetadata: {},
            createdAt: new Date(),
          },
          { session },
        );
      });
      await reconcileEvents(context.db, context.client);
      return success(response, { checked: true });
    },
  );
  const generation = z.number().int().nonnegative();
  studioMutation(
    "/admin/articles/:id/schedule",
    scheduleInput,
    (input, context, request, actor, session) =>
      scheduling(context.db, context.client).set(
        editorialId(request),
        actor.user._id,
        input,
        session,
      ),
  );
  studioMutation(
    "/admin/articles/:id/schedule/action",
    scheduleAction,
    (input, context, request, actor, session) =>
      scheduling(context.db, context.client).control(
        editorialId(request),
        actor.user._id,
        input,
        session,
      ),
  );
  studioMutation(
    "/admin/articles/:id/schedule",
    empty,
    (_input, context, request, actor, session) => {
      const expected = /^"(\d+)"$/.exec(request.get("If-Match") ?? "");
      const parsed = generation.safeParse(
        expected ? Number(expected[1]) : undefined,
      );
      if (!parsed.success)
        throw new AccountError(
          428,
          "SCHEDULE_PRECONDITION",
          "Refresh the schedule before canceling it.",
        );
      return scheduling(context.db, context.client).control(
        editorialId(request),
        actor.user._id,
        { expectedGeneration: parsed.data, confirm: true, action: "CANCEL" },
        session,
      );
    },
    "delete",
    false,
    204,
  );
  for (const action of ["archive", "trash"] as const) {
    mutation(
      "/admin/articles/:id/" + action,
      z
        .object({
          expectedDraftVersion: draftVersion,
          expectedGeneration: generation,
          confirm: z.literal(true),
        })
        .strict(),
      async (input, context, request, response) =>
        success(
          response,
          await (
            await publishFor(context, request)
          ).unpublish(
            editorialId(request),
            input.expectedDraftVersion,
            input.expectedGeneration,
            action === "archive" ? "ARCHIVE" : "TRASH",
          ),
        ),
    );
  }
  studioMutation(
    "/admin/articles/:id/restore",
    z
      .object({ expectedGeneration: generation, confirm: z.literal(true) })
      .strict(),
    (input, context, request, actor, session) =>
      restoreArticle(
        context.db,
        actor.user._id,
        editorialId(request),
        input.expectedGeneration,
        session,
      ),
  );
  studioMutation(
    "/admin/articles/:id",
    z
      .object({
        expectedGeneration: generation,
        confirm: z.literal("DELETE"),
        proof: verificationToken,
      })
      .strict(),
    async (input, context, request, actor, session) => {
      await admin(context).consumeProof(
        actor,
        "article-purge",
        input.proof,
        session,
      );
      return requestArticlePurge(
        context.db,
        actor.user._id,
        editorialId(request),
        input.expectedGeneration,
        session,
      );
    },
    "delete",
    false,
    202,
  );
  editorialGet("/admin/articles/:id/revisions", (articles, request) =>
    articles.revisionList(editorialId(request), query(paging, request)),
  );
  editorialGet("/admin/articles/:id/revisions/:revision", (articles, request) =>
    articles.preview(editorialId(request), revisionParam(request)),
  );
  function revisionParam(request: Request) {
    const parsed = objectId.safeParse(request.params.revision);
    if (!parsed.success)
      throw new AccountError(404, "NOT_FOUND", "This revision is unavailable.");
    return new mongo.ObjectId(parsed.data);
  }
  studioMutation(
    "/admin/articles/:id/revisions/:revision/restore",
    z
      .object({ expectedDraftVersion: draftVersion, confirm: z.literal(true) })
      .strict(),
    (input, context, request, actor, session) =>
      editorial(context.db, context.client, actor.user._id).restoreRevision(
        editorialId(request),
        revisionParam(request),
        input.expectedDraftVersion,
        session,
      ),
  );
  router.get("/admin/ideas", noStore, async (request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    const actor = await owner(context, request);
    return success(
      response,
      await ideas(context.db, context.client, actor.user._id).list(
        query(ideaQuery, request),
      ),
    );
  });
  studioMutation(
    "/admin/ideas",
    ideaInput,
    (input, context, _request, actor, session) =>
      ideas(context.db, context.client, actor.user._id).create(input, session),
    "post",
    true,
  );
  studioMutation(
    "/admin/ideas/:id",
    ideaUpdate,
    (input, context, request, actor, session) =>
      ideas(context.db, context.client, actor.user._id).edit(
        editorialId(request),
        input,
        session,
      ),
    "patch",
    true,
  );
  studioMutation(
    "/admin/ideas/:id/convert",
    z.object({ expectedVersion: draftVersion }).strict(),
    (input, context, request, actor, session) =>
      ideas(context.db, context.client, actor.user._id).draft(
        editorialId(request),
        input.expectedVersion,
        session,
      ),
  );
  studioMutation(
    "/admin/feedback/:id/convert",
    empty,
    (_input, context, request, actor, session) =>
      ideas(context.db, context.client, actor.user._id).fromSuggestion(
        editorialId(request),
        session,
      ),
  );
  mutation(
    "/admin/ai/writing",
    writingInput,
    async (input, context, request, response) => {
      const actor = await owner(context, request);
      if (!writingProvider)
        throw new AccountError(
          503,
          "AI_UNAVAILABLE",
          "Writing assistance is not configured.",
        );
      const reservation = await service(context).transaction(
        async (session) => {
          if (!(await guardAdminSession(context.db, actor, session)))
            throw accountRequired();
          return reserveWriting(
            context.db,
            actor.user._id,
            input.articleId ? new mongo.ObjectId(input.articleId) : undefined,
            input,
            writingProvider,
            session,
          );
        },
      );
      return success(
        response,
        await generateWriting(
          context.db,
          actor.user._id,
          reservation,
          input,
          writingProvider,
        ),
      );
    },
    "post",
    "editorial-text",
  );
  router.get("/admin/series/:id/order", noStore, async (request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    return success(
      response,
      await (
        await publishFor(context, request)
      ).seriesOrder(editorialId(request)),
    );
  });
  mutation(
    "/admin/series/:id/order",
    z
      .object({
        expectedOrderVersion: z.number().int().nonnegative(),
        articleIds: z.array(objectId).max(500),
      })
      .strict(),
    async (input, context, request, response) =>
      success(
        response,
        await (
          await publishFor(context, request)
        ).reorder(
          editorialId(request),
          input.expectedOrderVersion,
          input.articleIds.map((id) => new mongo.ObjectId(id)),
        ),
      ),
    "put",
    "editorial-text",
  );
  editorialGet("/admin/articles", (articles, request) =>
    articles.list(query(articleQuery, request)),
  );
  editorialGet("/admin/articles/:id", (articles, request) =>
    articles.get(editorialId(request)),
  );
  editorialGet("/admin/articles/:id/preview", (articles, request) =>
    articles.preview(editorialId(request)),
  );
  mutation(
    "/admin/articles",
    empty,
    async (_input, context, request, response) =>
      success(
        response,
        await (await editorialFor(context, request)).create(),
        201,
      ),
  );
  mutation(
    "/admin/articles/:id/duplicate",
    empty,
    async (_input, context, request, response) =>
      success(
        response,
        await (
          await editorialFor(context, request)
        ).duplicate(editorialId(request)),
        201,
      ),
  );
  mutation(
    "/admin/articles/:id",
    z
      .object({ expectedDraftVersion: draftVersion, draft: draftInput })
      .strict(),
    async (input, context, request, response) =>
      success(
        response,
        await (
          await editorialFor(context, request)
        ).update(editorialId(request), input.expectedDraftVersion, input.draft),
      ),
    "patch",
    true,
  );
  mutation(
    "/admin/articles/:id/checkpoint",
    z.object({ expectedDraftVersion: draftVersion }).strict(),
    async (input, context, request, response) => {
      const result = await (
        await editorialFor(context, request)
      ).checkpoint(editorialId(request), input.expectedDraftVersion);
      return success(response, result, result.created ? 201 : 200);
    },
  );
  for (const kind of taxonomyKinds) {
    const path = "/admin/" + kind;
    editorialGet(path, (editorial, request) =>
      editorial.taxonomyList(kind, query(paging, request)),
    );
    mutation(path, taxonomyInput, async (input, context, request, response) =>
      success(
        response,
        await (await editorialFor(context, request)).saveTaxonomy(kind, input),
        201,
      ),
    );
    mutation(
      path + "/:id",
      taxonomyInput,
      async (input, context, request, response) =>
        success(
          response,
          await (
            await editorialFor(context, request)
          ).saveTaxonomy(kind, input, editorialId(request)),
        ),
      "patch",
    );
    mutation(
      path + "/:id",
      empty,
      async (_input, context, request, response) => {
        await (
          await editorialFor(context, request)
        ).deleteTaxonomy(kind, editorialId(request));
        return response.status(204).end();
      },
      "delete",
    );
  }
  router.get("/auth/mfa/status", noStore, async (request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    return success(response, await admin(context).status(restricted(request)));
  });
  mutation("mfa/cancel", empty, async (_input, context, request, response) => {
    await admin(context).cancel(restricted(request));
    clearChallenge(response);
    return response.status(204).end();
  });
  mutation("mfa/enroll", empty, async (_input, context, request, response) =>
    success(response, await admin(context).enroll(restricted(request))),
  );
  mutation(
    "mfa/confirm",
    z.object({ code }).strict(),
    async (input, context, request, response) => {
      const result = await admin(context).verify(
        restricted(request),
        "enroll",
        input,
        authorization(request),
      );
      setSession(response, result.raw, true);
      return success(response, { codes: result.codes });
    },
  );
  mutation(
    "mfa/verify",
    z.union([
      z.object({ code }).strict(),
      z
        .object({
          code: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
          recovery: z.literal(true),
        })
        .strict(),
    ]),
    async (input, context, request, response) => {
      const result = await admin(context).verify(
        restricted(request),
        "verify",
        input,
        authorization(request),
      );
      setSession(response, result.raw, true);
      return success(response, { status: "verified" });
    },
  );
  router.get("/admin/me", noStore, async (request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    const { user } = await owner(context, request, true);
    return success(response, {
      id: user._id.toHexString(),
      displayName: user.displayName,
      email: user.email,
    });
  });
  router.get("/admin/sessions", noStore, async (request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(1000)
      .safeParse(request.query.page ?? 1);
    if (!page.success)
      return sendError(
        response,
        422,
        "VALIDATION_ERROR",
        "Invalid session page.",
      );
    return success(
      response,
      await accounts(context).list(await owner(context, request), page.data),
    );
  });
  mutation(
    "/admin/sessions/:id",
    empty,
    async (_input, context, request, response) => {
      const actor = await owner(context, request);
      const id = sessionId.safeParse(request.params.id);
      if (!id.success)
        return sendError(response, 404, "NOT_FOUND", "Session not found.");
      const target = new mongo.ObjectId(id.data);
      await accounts(context).revoke(actor, target);
      if (actor.session._id.equals(target)) clearIdentity(response);
      return response.status(204).end();
    },
    "delete",
  );
  mutation(
    "/admin/logout",
    empty,
    async (_input, context, request, response) => {
      await owner(context, request);
      await service(context).revoke(authorization(request));
      clearIdentity(response);
      return response.status(204).end();
    },
  );
  mutation(
    "/admin/reauth",
    z.object({ operation: adminOperations, password, code }).strict(),
    async (input, context, request, response) => {
      const actor = await owner(context, request);
      if (
        await limited(
          context,
          request,
          response,
          "studio-reauth",
          20,
          15,
          actor.user._id.toHexString(),
          10,
        )
      )
        return;
      return success(response, {
        proof: await admin(context).reauthenticate(
          actor,
          input.operation,
          input.password,
          input.code,
        ),
      });
    },
  );
  mutation(
    "/admin/password",
    z.object({ proof: verificationToken, newPassword }).strict(),
    async (input, context, request, response) => {
      const actor = await owner(context, request);
      if (
        await limited(
          context,
          request,
          response,
          "studio-password",
          20,
          15,
          actor.user._id.toHexString(),
          10,
        )
      )
        return;
      await admin(context).securityChange(
        actor,
        "admin-password",
        input.proof,
        input.newPassword,
      );
      clearIdentity(response);
      return response.status(204).end();
    },
  );
  mutation(
    "/admin/logout-all",
    z.object({ proof: verificationToken }).strict(),
    async (input, context, request, response) => {
      await admin(context).securityChange(
        await owner(context, request),
        "admin-logout-all",
        input.proof,
      );
      clearIdentity(response);
      return response.status(204).end();
    },
  );
  mutation(
    "mfa/recovery-codes",
    z.object({ proof: verificationToken }).strict(),
    async (input, context, request, response) => {
      const result = await admin(context).securityChange(
        await owner(context, request),
        "admin-recovery-codes",
        input.proof,
      );
      if (!result.raw || !result.codes)
        throw new Error("Recovery codes were not issued");
      setSession(response, result.raw, true);
      return success(response, { codes: result.codes });
    },
  );
  mutation(
    "mfa/re-enroll",
    z.object({ proof: verificationToken }).strict(),
    async (input, context, request, response) => {
      const { challenge } = await admin(context).securityChange(
        await owner(context, request),
        "admin-re-enroll",
        input.proof,
      );
      if (!challenge) throw new Error("Enrollment challenge was not issued");
      clearIdentity(response);
      setChallenge(response, challenge);
      return success(response, { next: "/studio/mfa/enroll" });
    },
  );
  router.get("/me/sessions", noStore, async (request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(1000)
      .safeParse(request.query.page ?? 1);
    if (!page.success)
      return sendError(
        response,
        422,
        "VALIDATION_ERROR",
        "Invalid session page.",
      );
    return success(
      response,
      await accounts(context).list(await reader(context, request), page.data),
    );
  });
  router.get("/me/auth-methods", noStore, async (request, response) => {
    const context = await database();
    if (!context) return unavailable(response);
    return success(
      response,
      await accounts(context).methods(await reader(context, request)),
    );
  });
  mutation(
    "/me",
    z
      .object({
        displayName: registerInput.shape.displayName,
        bio: z.string().trim().max(500).optional(),
      })
      .strict(),
    async (input, context, request, response) => {
      return success(
        response,
        await accounts(context).profile(await reader(context, request), input),
      );
    },
    "patch",
  );
  mutation(
    "/me/sessions/:id",
    z.object({}).strict(),
    async (_input, context, request, response) => {
      const id = sessionId.safeParse(request.params.id);
      if (!id.success)
        return sendError(response, 404, "NOT_FOUND", "Session not found.");
      const actor = await reader(context, request);
      const target = new mongo.ObjectId(id.data);
      await accounts(context).revoke(actor, target);
      if (actor.session._id.equals(target)) clearIdentity(response);
      return response.status(204).end();
    },
    "delete",
  );
  mutation(
    "logout-all",
    z.object({ proof }).strict(),
    async (input, context, request, response) => {
      await accounts(context).logoutAll(
        await reader(context, request),
        proofFrom(request, input.proof),
      );
      clearIdentity(response);
      return response.status(204).end();
    },
  );
  mutation(
    "/me/password",
    z.object({ currentPassword: password, newPassword }).strict(),
    async (input, context, request, response) => {
      const actor = await reader(context, request);
      if (
        await limited(
          context,
          request,
          response,
          "reauth",
          30,
          15,
          actor.user._id.toHexString(),
          10,
        )
      )
        return;
      await accounts(context).changePassword(
        actor,
        input.currentPassword,
        input.newPassword,
      );
      clearIdentity(response);
      return success(response, { status: "password_changed" });
    },
  );
  mutation(
    "/me/email/change",
    z.object({ newEmail: emailAddress, proof }).strict(),
    async (input, context, request, response) => {
      const actor = await reader(context, request);
      if (
        await limited(
          context,
          request,
          response,
          "email-change",
          20,
          60,
          actor.user._id.toHexString(),
        )
      )
        return;
      await accounts(context).requestEmail(
        actor,
        input.newEmail,
        proofFrom(request, input.proof),
      );
      response.clearCookie(proofName, cookie);
      return acknowledged(response);
    },
  );
  mutation(
    "/me/email/confirm",
    z.object({ token: verificationToken }).strict(),
    async (input, context, request, response) => {
      if (await limited(context, request, response, "email-confirm", 30, 15))
        return;
      const actor = await service(context).current(
        authorization(request),
        false,
      );
      await accounts(context).confirmEmail(input.token, actor);
      if (actor) clearIdentity(response);
      return success(response, { status: "email_changed" });
    },
  );
  mutation(
    "/me",
    z.object({ confirmation: z.literal("DELETE"), proof }).strict(),
    async (input, context, request, response) => {
      await accounts(context).delete(
        await reader(context, request),
        proofFrom(request, input.proof),
      );
      clearIdentity(response);
      return success(response, { status: "deleting" }, 202);
    },
    "delete",
  );

  function google(context: Context) {
    if (!provider)
      throw new AccountError(
        503,
        "PROVIDER_UNAVAILABLE",
        "Google sign-in is unavailable.",
      );
    return googleService(
      context.db,
      context.client,
      settings,
      provider,
      origin,
    );
  }
  function browserCookie(response: Response, value: string) {
    response.cookie(googleName, value, { ...cookie, maxAge: 10 * minutes });
  }
  mutation(
    "/me/reauth",
    z.object({ operation: operations, password: password.optional() }).strict(),
    async (input, context, request, response) => {
      const actor = await reader(context, request);
      if (
        await limited(
          context,
          request,
          response,
          "reauth",
          30,
          15,
          actor.user._id.toHexString(),
          10,
        )
      )
        return;
      if (input.password !== undefined)
        return success(response, {
          proof: await accounts(context).passwordProof(
            actor,
            input.operation,
            input.password,
          ),
        });
      const methods = await accounts(context).methods(actor);
      if (!methods.google || input.operation === "link") throw recentProof();
      const browser = opaqueToken();
      const url = await google(context).start(
        browser,
        undefined,
        actor,
        undefined,
        input.operation,
      );
      browserCookie(response, browser);
      return success(response, { url });
    },
  );
  router.get("/auth/google/start", noStore, async (request, response) => {
    const context = await database();
    if (!context || !provider)
      return response.redirect(303, "/sign-in?google=unavailable");
    if (await limited(context, request, response, "google-start", 30, 15))
      return;
    const browser = opaqueToken();
    try {
      const url = await google(context).start(
        browser,
        typeof request.query.returnTo === "string"
          ? request.query.returnTo
          : undefined,
      );
      browserCookie(response, browser);
      return response.redirect(303, url);
    } catch {
      return response.redirect(303, "/sign-in?google=unavailable");
    }
  });
  mutation(
    "google/link/start",
    z.object({ proof }).strict(),
    async (input, context, request, response) => {
      const actor = await reader(context, request);
      if (
        await limited(
          context,
          request,
          response,
          "google-link",
          20,
          15,
          actor.user._id.toHexString(),
          5,
        )
      )
        return;
      const browser = opaqueToken();
      const url = await google(context).start(
        browser,
        undefined,
        actor,
        proofFrom(request, input.proof),
      );
      browserCookie(response, browser);
      return success(response, { url });
    },
  );
  router.get("/auth/google/callback", noStore, async (request, response) => {
    const context = await database();
    if (!context || !provider)
      return response.redirect(303, "/sign-in?google=unavailable");
    if (await limited(context, request, response, "google-callback", 60, 15))
      return;
    const result = await google(context).finish(
      request.originalUrl,
      cookieValue(request.headers.cookie, googleName),
      authorization(request),
    );
    if (result.raw) setSession(response, result.raw);
    if (result.clearSession) clearIdentity(response);
    if (result.proof)
      response.cookie(proofName, result.proof, {
        ...cookie,
        maxAge: 10 * minutes,
      });
    return response.redirect(303, result.destination);
  });

  const errors: ErrorRequestHandler = (error, _request, response, next) => {
    if (error instanceof AccountError) {
      sendError(
        response,
        error.status,
        error.code,
        error.message,
        error.details,
      );
      return;
    }
    if (error instanceof PasswordCapacityError) {
      response.set("Retry-After", "1");
      sendError(
        response,
        429,
        "RATE_LIMITED",
        "Authentication is busy. Try again shortly.",
      );
      return;
    }
    if (error.type === "entity.too.large") {
      sendError(response, 413, "PAYLOAD_TOO_LARGE", "Request is too large.");
      return;
    }
    if (error.type === "entity.parse.failed") {
      sendError(response, 422, "VALIDATION_ERROR", "Invalid JSON request.");
      return;
    }
    next(error);
  };
  router.use(errors);
  return router;
}
