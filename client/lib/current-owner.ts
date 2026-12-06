import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import type { ApiResponse } from "@blogsy/shared";

type Owner = { id: string; displayName: string; email: string };

export async function hasStudioChallenge() {
  const prefix =
    process.env.APP_ENV === "prod" ? "__Host-blogsy_mfa" : "blogsy_mfa";
  const cookiesList = await cookies();
  return [prefix, prefix + "_browser"].every((base) => {
    const name = process.env.APP_ENV === "prod" ? base : base + "_local";
    const values = cookiesList.getAll(name);
    return (
      values.length === 1 && /^[A-Za-z0-9_-]{43}$/.test(values[0]?.value ?? "")
    );
  });
}

export async function ownerQuery<T>(path: string): Promise<T | null> {
  const name =
    process.env.APP_ENV === "prod"
      ? "__Host-blogsy_session"
      : "blogsy_session_local";
  const values = (await cookies()).getAll(name);
  const raw = values.length === 1 ? values[0]?.value : undefined;
  const port = process.env.BLOGSY_INTERNAL_PORT;
  if (
    !raw ||
    !/^[A-Za-z0-9_-]{43}$/.test(raw) ||
    !port ||
    !/^\d{1,5}$/.test(port)
  )
    return null;
  try {
    const response = await fetch(
      "http://127.0.0.1:" + port + "/api/v1/admin/" + path,
      {
        headers: { Cookie: name + "=" + raw },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(2500),
      },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as ApiResponse<T>;
    return body.success ? body.data : null;
  } catch {
    return null;
  }
}

export const currentOwner = cache(() => ownerQuery<Owner>("me"));
