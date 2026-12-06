import { createServer } from "node:http";
import type { Duplex } from "node:stream";
import { fileURLToPath } from "node:url";
import pino from "pino";
import { loadEnv } from "./config/env.ts";

const dev = process.argv.includes("--dev");
const env = loadEnv(process.env, dev);
const hostname =
  env.appEnv === "dev" && env.database === "blogsy" ? "127.0.0.1" : "0.0.0.0";
// Reject invalid bootstrap configuration before loading native and provider modules.
const [
  { createApp },
  { createDatabase },
  { authRouter },
  { startAuthMail },
  { loadAuthSettings },
  { migrateAuth },
  { migrateEditorial },
  { migrateMedia },
  { mediaSettings },
  { publicHttp },
  { migrateCommunity },
  { migrateCommunication },
  { loadWritingProvider },
  { migrateMetrics },
] = await Promise.all([
  import("./app.ts"),
  import("./config/database.ts"),
  import("./modules/auth/http.ts"),
  import("./modules/auth/mail.ts"),
  import("./modules/auth/settings.ts"),
  import("./modules/auth/store.ts"),
  import("./modules/editorial/store.ts"),
  import("./modules/media/store.ts"),
  import("./modules/media/storage.ts"),
  import("./modules/editorial/public-http.ts"),
  import("./modules/community/store.ts"),
  import("./modules/communication/store.ts"),
  import("./modules/editorial/writing.ts"),
  import("./modules/administration/metrics.ts"),
]);
const media = mediaSettings(process.env);
if (
  env.appEnv === "test" &&
  process.env.BLOGSY_TEST_MEDIA === "1" &&
  env.mongoUri &&
  /^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/blogsy_v2_test\?replicaSet=[\w-]+$/.test(
    env.mongoUri,
  )
) {
  const { testStorage } = await import("./modules/media/test-storage.ts");
  media.storage ??= testStorage();
}
const authSettings = loadAuthSettings(
  process.env,
  env.appEnv === "prod",
  !!env.mongoUri,
);
process.env.BLOGSY_INTERNAL_PORT = String(env.port);
process.env.BLOGSY_CANONICAL_ORIGIN = env.origin;
process.env.BLOGSY_PUBLIC_CONFIGURED = env.mongoUri ? "1" : "0";
process.env.BLOGSY_ADMIN_ENABLED = authSettings.totp ? "1" : "0";
Object.assign(process.env, { NODE_ENV: dev ? "development" : "production" });
// This process owns signal handling for both frameworks and the listener.
process.env.NEXT_MANUAL_SIG_HANDLE = "true";

const logger = pino({ level: env.logLevel });
const database = createDatabase(env, logger);
let authMigration: Promise<boolean> | undefined;
let authReady = false;
async function authDatabase() {
  const connected = await database.getConnection();
  if (!connected) return undefined;
  authMigration ??= (async () => {
    const hello = await connected.db.command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid")
      throw new Error("Authentication requires transaction-capable MongoDB");
    await migrateAuth(connected.db);
    await migrateEditorial(connected.db);
    await migrateMedia(connected.db);
    await migrateCommunity(connected.db);
    await migrateCommunication(connected.db);
    await migrateMetrics(connected.db);
    authReady = true;
    return true;
  })().catch(() => {
    authMigration = undefined;
    logger.warn("Authentication database initialization unavailable");
    return false;
  });
  return (await authMigration) ? connected : undefined;
}
let stopMail: (() => Promise<void> | undefined) | undefined;
const httpServer = createServer();
// Next exposes a CommonJS factory at runtime and an ESM default in its types.
const { default: nextModule } = await import("next");
const next = nextModule as unknown as typeof import("next").default;
const frontend = next({
  dev,
  dir: fileURLToPath(new URL("../../client/", import.meta.url)),
  hostname,
  port: env.port,
  httpServer,
});

let draining = false;
const upgraded = new Set<Duplex>();
httpServer.prependListener("upgrade", (_request, socket) => {
  upgraded.add(socket);
  socket.once("close", () => upgraded.delete(socket));
});

async function shutdown(signal: string) {
  if (draining) return;
  draining = true;
  logger.info({ signal }, "Shutting down");
  const deadline = setTimeout(() => {
    logger.error("Graceful shutdown deadline exceeded");
    httpServer.closeAllConnections();
    process.exit(1);
  }, 10_000);
  deadline.unref();

  try {
    const mailDrained = stopMail?.();
    media.stop();
    const drained = new Promise<void>((resolve, reject) => {
      httpServer.close((error) => {
        if (
          error &&
          (error as NodeJS.ErrnoException).code !== "ERR_SERVER_NOT_RUNNING"
        )
          reject(error);
        else resolve();
      });
    });
    // HTTP close waits for upgraded sockets but does not close them itself.
    httpServer.removeAllListeners("upgrade");
    httpServer.on("upgrade", (_request, socket) => socket.destroy());
    for (const socket of upgraded) socket.destroy();

    await drained;
    await mailDrained;
    media.close();
    const cleanup = await Promise.allSettled([
      frontend.close(),
      database.close(),
    ]);
    if (cleanup.some((result) => result.status === "rejected")) {
      throw new Error("Resource cleanup failed");
    }
    logger.info("Shutdown complete");
  } catch {
    logger.error("Graceful shutdown failed");
    process.exitCode = 1;
  }
  await new Promise<void>((resolve) => {
    logger.flush((error) => {
      if (error) process.exitCode = 1;
      resolve();
    });
  });
  clearTimeout(deadline);
  // Next dev can leave background handles after its close promise resolves.
  process.exit();
}

try {
  await frontend.prepare();
  const handle = frontend.getRequestHandler();
  const app = createApp({
    logger,
    trustProxyHops: env.trustProxyHops,
    isReady: async () => authReady && (await database.isReady()),
    publication: publicHttp({
      database: authDatabase,
      configured: !!env.mongoUri,
      origin: env.origin,
      media,
    }),
    auth: authRouter({
      database: authDatabase,
      origin: env.origin,
      secure: env.appEnv === "prod",
      settings: authSettings,
      writingProvider:
        env.appEnv === "test" ? undefined : loadWritingProvider(process.env),
      media,
    }),
    render: (request, response) => handle(request, response),
  });
  httpServer.on("request", (request, response) => {
    if (draining) {
      response.writeHead(503, { Connection: "close" }).end();
      return;
    }
    app(request, response);
  });
  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(env.port, hostname, () => {
      httpServer.off("error", reject);
      resolve();
    });
  });
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
  if (process.platform === "win32") {
    process.on("SIGBREAK", () => void shutdown("SIGBREAK"));
  }
  logger.info({ port: env.port, appEnv: env.appEnv }, "Blogsy is listening");
  if (env.mongoUri)
    stopMail = startAuthMail(
      authDatabase,
      authSettings,
      env.origin,
      env.appEnv === "prod",
      logger,
      media,
    );
  if (env.mongoUri && !(await database.isReady()) && !draining) {
    logger.warn("MongoDB is unavailable; readiness remains false");
  }
} catch (error) {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  logger.fatal({ code }, "Blogsy failed to start");
  process.exitCode = 1;
  await shutdown("startup failure");
}
