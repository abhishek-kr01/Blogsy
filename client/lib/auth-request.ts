import type { ApiResponse } from "@blogsy/shared";

export class AuthRequestError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

async function result<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const body = (await response.json()) as ApiResponse<T>;
  if (!body.success) {
    const retryAfter = Number(response.headers.get("Retry-After"));
    throw new AuthRequestError(
      body.error.code,
      body.error.message,
      retryAfter || undefined,
    );
  }
  return body.data;
}

export async function authRequest<T = { status: string }>(
  action: string,
  body: object,
): Promise<T> {
  return accountRequest<T>("/auth/" + action, "POST", body);
}

export async function accountRequest<T = { status: string }>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" | "PUT",
  body?: object,
  options?: { ifMatch?: string; timeout?: number },
): Promise<T> {
  if (method === "GET")
    return result(
      await fetch("/api/v1" + path, {
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }),
    );
  const csrf = await result<{ token: string }>(
    await fetch("/api/v1/auth/csrf", {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    }),
  );
  const multipart = body instanceof FormData;
  return result(
    await fetch("/api/v1" + path, {
      method,
      headers: {
        ...(multipart ? {} : { "Content-Type": "application/json" }),
        "X-CSRF-Token": csrf.token,
        ...(options?.ifMatch ? { "If-Match": options.ifMatch } : {}),
      },
      body: multipart ? body : JSON.stringify(body ?? {}),
      cache: "no-store",
      signal: AbortSignal.timeout(
        options?.timeout ??
          (multipart || path.endsWith("/publish") ? 90_000 : 20_000),
      ),
    }),
  );
}

export function authError(error: unknown) {
  if (!(error instanceof AuthRequestError))
    return "There was a connection problem. Try again.";
  if (error.code === "RATE_LIMITED" && error.retryAfter) {
    return (
      "Too many attempts. Try again in about " + error.retryAfter + " seconds."
    );
  }
  if (error.code === "CSRF_INVALID")
    return "This form could not be verified. Try submitting again.";
  return error.message;
}
