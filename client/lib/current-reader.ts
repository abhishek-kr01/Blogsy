import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import type { ApiResponse, ReaderAccount } from "@blogsy/shared";

export const currentReader = cache(async (): Promise<ReaderAccount | null> => {
  const name =
    process.env.APP_ENV === "prod"
      ? "__Host-blogsy_session"
      : "blogsy_session_local";
  const store = await cookies();
  const values = store.getAll(name);
  const value = values.length === 1 ? values[0]?.value : undefined;
  const port = process.env.BLOGSY_INTERNAL_PORT;
  if (
    !value ||
    !/^[A-Za-z0-9_-]{43}$/.test(value) ||
    !port ||
    !/^\d{1,5}$/.test(port)
  )
    return null;
  try {
    const response = await fetch("http://127.0.0.1:" + port + "/api/v1/me", {
      headers: { Cookie: name + "=" + value },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2_500),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as ApiResponse<ReaderAccount>;
    return body.success ? body.data : null;
  } catch {
    return null;
  }
});
