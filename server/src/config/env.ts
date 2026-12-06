import connectionStringModule from "mongodb-connection-string-url";
import mongoose from "mongoose";
import { z } from "zod";

// The CommonJS entry exports the constructor directly, while its types declare a default.
const ConnectionString =
  connectionStringModule as unknown as typeof import("mongodb-connection-string-url").default;

const databaseNames = {
  dev: "blogsy_v2_dev",
  test: "blogsy_v2_test",
  prod: "blogsy_v2_prod",
} as const;

const envSchema = z.object({
  APP_ENV: z.enum(["dev", "test", "prod"]).default("dev"),
  APP_ORIGIN: z.url({ protocol: /^https?$/ }).optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  MONGODB_URI: z.string().trim().optional(),
  MONGODB_DB: z.string().optional(),
});

export function loadEnv(
  source: Record<string, string | undefined>,
  devServer: boolean,
) {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const keys = [
      ...new Set(result.error.issues.map((issue) => issue.path.join("."))),
    ];
    throw new Error(`Invalid runtime configuration: ${keys.join(", ")}`);
  }

  const settings = result.data;
  const appEnv = settings.APP_ENV;
  const production = appEnv === "prod";
  if (
    production &&
    (devServer || source.NODE_ENV === "test" || source.CI === "true")
  ) {
    throw new Error(
      "Production configuration requires the production runtime outside CI.",
    );
  }

  const origin = settings.APP_ORIGIN ?? `http://localhost:${settings.PORT}`;
  if (
    new URL(origin).origin !== origin ||
    (production && !settings.APP_ORIGIN?.startsWith("https://"))
  ) {
    throw new Error(
      "APP_ORIGIN must be a canonical HTTP origin and must use HTTPS in production.",
    );
  }

  const database = settings.MONGODB_DB ?? databaseNames[appEnv];
  const selectedBlogsy =
    database === "blogsy" &&
    (production ||
      (appEnv === "dev" &&
        ["localhost", "127.0.0.1"].includes(new URL(origin).hostname)));
  if (database !== databaseNames[appEnv] && !selectedBlogsy) {
    throw new Error("MONGODB_DB does not match APP_ENV.");
  }

  const mongoUri = settings.MONGODB_URI || undefined;
  if (production && !mongoUri) {
    throw new Error("MONGODB_URI is required in production.");
  }

  if (mongoUri) {
    let uriDatabase: string;
    try {
      uriDatabase = decodeURIComponent(
        new ConnectionString(mongoUri).pathname.slice(1),
      );
      // The driver's constructor validates ports and options without connecting.
      new mongoose.mongo.MongoClient(mongoUri);
    } catch {
      throw new Error("MONGODB_URI must be a valid MongoDB connection string.");
    }
    if (uriDatabase !== database && !(selectedBlogsy && uriDatabase === "")) {
      throw new Error(
        "The MONGODB_URI database must match MONGODB_DB and APP_ENV.",
      );
    }
  }

  return {
    appEnv,
    origin,
    port: settings.PORT,
    logLevel: settings.LOG_LEVEL,
    trustProxyHops: settings.TRUST_PROXY_HOPS,
    database,
    mongoUri,
  };
}

export type RuntimeEnv = ReturnType<typeof loadEnv>;
