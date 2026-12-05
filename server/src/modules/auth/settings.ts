import { randomBytes } from "node:crypto";
import { z } from "zod";

const key = z
  .string()
  .regex(/^[a-fA-F0-9]{64}$/)
  .optional();
const schema = z.object({
  AUTH_CSRF_KEY: key,
  AUTH_TOKEN_ENCRYPTION_KEY: key,
  AUTH_RATE_LIMIT_KEY: key,
  AUTH_TOTP_ENCRYPTION_KEY: key,
  AUTH_TOTP_KEY_ID: z
    .string()
    .regex(/^[\w-]{1,32}$/)
    .default("v1"),
  AUTH_TOKEN_KEY_ID: z
    .string()
    .regex(/^[\w-]{1,32}$/)
    .default("v1"),
  AUTH_MAIL_TRANSPORT: z.enum(["sink", "local", "resend"]).default("sink"),
  AUTH_MAIL_FROM: z.email().optional(),
  AUTH_RESEND_API_KEY: z.string().min(1).optional(),
  AUTH_RESEND_WEBHOOK_SECRET: z
    .string()
    .regex(/^whsec_[A-Za-z0-9+/]+={0,2}$/)
    .optional(),
  AUTH_MAIL_ALLOWLIST: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().trim().min(1).max(256).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).max(512).optional(),
});

export function loadAuthSettings(
  source: Record<string, string | undefined>,
  production: boolean,
  persistent = false,
) {
  const parsed = schema.safeParse(
    Object.fromEntries(
      Object.entries(source).filter(([, value]) => value !== ""),
    ),
  );
  if (!parsed.success)
    throw new Error(
      "Invalid authentication configuration: " +
        parsed.error.issues.map((issue) => issue.path.join(".")).join(", "),
    );
  const env = parsed.data;
  if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET))
    throw new Error(
      "Configure both Google client credentials or leave both empty.",
    );
  const keyValues = [
    env.AUTH_CSRF_KEY,
    env.AUTH_TOKEN_ENCRYPTION_KEY,
    env.AUTH_RATE_LIMIT_KEY,
  ];
  const configured = keyValues.filter((value) => value !== undefined);
  if (
    env.AUTH_TOTP_ENCRYPTION_KEY &&
    configured.some(
      (value) =>
        value.toLowerCase() === env.AUTH_TOTP_ENCRYPTION_KEY?.toLowerCase(),
    )
  )
    throw new Error("Use a separate administrator TOTP encryption key.");
  if (
    (persistent ||
      production ||
      env.AUTH_MAIL_TRANSPORT !== "sink" ||
      configured.length > 0) &&
    new Set(configured.map((value) => value.toLowerCase())).size !== 3
  ) {
    throw new Error("Configure three distinct authentication keys.");
  }
  const allowlist = (env.AUTH_MAIL_ALLOWLIST ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  if (allowlist.some((value) => !z.email().safeParse(value).success))
    throw new Error("Invalid AUTH_MAIL_ALLOWLIST.");
  if (production && env.AUTH_MAIL_TRANSPORT !== "resend")
    throw new Error("Production requires a configured Resend transport.");
  if (
    env.AUTH_MAIL_TRANSPORT === "resend" &&
    (!env.AUTH_MAIL_FROM ||
      !env.AUTH_RESEND_API_KEY ||
      (!production && !allowlist.length))
  ) {
    throw new Error(
      "Resend requires a sender, API key, and an allowlist outside production.",
    );
  }
  const [csrfKey, encryptionKey, rateKey] = keyValues.map((value) =>
    value ? Buffer.from(value, "hex") : randomBytes(32),
  ) as [Buffer, Buffer, Buffer];
  return {
    csrfKey,
    encryptionKey,
    rateKey,
    totp: env.AUTH_TOTP_ENCRYPTION_KEY
      ? {
          key: Buffer.from(env.AUTH_TOTP_ENCRYPTION_KEY, "hex"),
          keyId: env.AUTH_TOTP_KEY_ID,
        }
      : undefined,
    keyId: env.AUTH_TOKEN_KEY_ID,
    transport: env.AUTH_MAIL_TRANSPORT,
    from: env.AUTH_MAIL_FROM,
    resendKey: env.AUTH_RESEND_API_KEY,
    resendWebhookSecret: env.AUTH_RESEND_WEBHOOK_SECRET,
    allowlist,
    google:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET }
        : undefined,
  };
}

export type AuthSettings = ReturnType<typeof loadAuthSettings>;
