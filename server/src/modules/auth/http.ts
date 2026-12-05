import { isIP } from "node:net";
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
import { authCollections } from "./store.ts";
import { AccountError, accountService, recentProof } from "./account.ts";
import { createGoogleProvider, googleService } from "./google.ts";
import type { GoogleProvider } from "./google.ts";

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
  database: () => Promise<Context | undefined>;
  origin: string;
  secure: boolean;
  settings: AuthSettings;
  googleProvider?: GoogleProvider;
};

export function authRouter({
  database,
  origin,
  secure,
  settings,
  googleProvider,
}: AuthHttp) {
  const router = express.Router();
  const sessionName = secure ? "__Host-blogsy_session" : "blogsy_session_local";
  const csrfName = secure ? "__Host-blogsy_csrf" : "blogsy_csrf_local";
  const googleName = secure ? "__Host-blogsy_oidc" : "blogsy_oidc_local";
  const proofName = secure ? "__Host-blogsy_proof" : "blogsy_proof_local";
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
  function setSession(response: Response, raw: string) {
    response.cookie(sessionName, raw, { ...cookie, maxAge: 30 * 86_400_000 });
    response.clearCookie(csrfName, cookie);
    response.clearCookie(proofName, cookie);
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
      (await createAuthService(context.db, context.client, settings).current(
        raw,
        false,
      ))
    )
      return "session:" + raw;
    const nonce = preauth(request);
    return nonce ? "preauth:" + nonce : undefined;
  }

  const noStore: RequestHandler = (_request, response, next) => {
    response.set({
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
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
  function mutation<T extends z.ZodType>(
    path: string,
    schema: T,
    handler: (
      input: z.output<T>,
      context: Context,
      request: Request,
      response: Response,
    ) => Promise<unknown>,
    method: "post" | "patch" | "delete" = "post",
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
        if (!request.is("application/json"))
          return sendError(
            response,
            415,
            "UNSUPPORTED_MEDIA_TYPE",
            "Use application/json.",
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
        next();
      },
      parse,
      async (request, response) => {
        const parsed = schema.safeParse(request.body);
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
      if (raw && !(await service(context).current(raw, false)))
        response.clearCookie(sessionName, cookie);
      return success(response, { status: "password_reset" });
    },
  );
  mutation("login", loginInput, async (input, context, request, response) => {
    if (
      await limited(context, request, response, "login", 30, 15, input.email, 5)
    )
      return;
    const login = await service(context).login(input, authorization(request));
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
      sendError(response, error.status, error.code, error.message);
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
