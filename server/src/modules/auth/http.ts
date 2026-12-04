import { isIP } from "node:net";
import {
  registerInput,
  loginInput,
  emailInput,
  verifyInput,
  resetInput,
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
import type { mongo } from "mongoose";
import type { z } from "zod";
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
};

export function authRouter({ database, origin, secure, settings }: AuthHttp) {
  const router = express.Router();
  const sessionName = secure ? "__Host-blogsy_session" : "blogsy_session_local";
  const csrfName = secure ? "__Host-blogsy_csrf" : "blogsy_csrf_local";
  const cookie: CookieOptions = {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
  };
  const authorization = (request: Request) =>
    cookieValue(request.headers.cookie, sessionName);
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
  ) {
    router.post(
      "/auth/" + path,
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
    response.cookie(sessionName, login.raw, {
      ...cookie,
      maxAge: 30 * 86_400_000,
    });
    response.clearCookie(csrfName, cookie);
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

  const errors: ErrorRequestHandler = (error, _request, response, next) => {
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
