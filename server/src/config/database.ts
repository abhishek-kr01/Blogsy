import mongoose from "mongoose";
import type { Logger } from "pino";
import type { RuntimeEnv } from "./env.ts";

export function createDatabase(
  { mongoUri, database }: RuntimeEnv,
  logger: Logger,
) {
  const connection = mongoose.createConnection();
  connection.on("error", () => logger.warn("MongoDB connection error"));

  const shutdown = new AbortController();
  let connecting: Promise<boolean> | undefined;
  let pendingCheck: Promise<boolean> | undefined;

  async function check() {
    if (!mongoUri) return false;

    const signal = AbortSignal.any([
      shutdown.signal,
      AbortSignal.timeout(1000),
    ]);
    let onAbort: (() => void) | undefined;
    try {
      if (
        connection.readyState === mongoose.ConnectionStates.disconnected &&
        !connection.db
      ) {
        connecting ??= connection
          .openUri(mongoUri, {
            dbName: database,
            autoCreate: false,
            autoIndex: false,
            bufferCommands: false,
            serverSelectionTimeoutMS: 1500,
            connectTimeoutMS: 1500,
            maxPoolSize: 10,
          })
          .then(
            () => true,
            () => false,
          )
          .finally(() => {
            connecting = undefined;
          });
      }

      if (connecting) {
        // Mongoose cannot cancel openUri. Reuse its attempt while each probe
        // waits only until its own deadline. The ping itself is cancellable.
        const stopped = new Promise<false>((resolve) => {
          onAbort = () => resolve(false);
          signal.addEventListener("abort", onAbort, { once: true });
        });
        if (!(await Promise.race([connecting, stopped]))) return false;
      }

      if (
        signal.aborted ||
        connection.readyState !== mongoose.ConnectionStates.connected ||
        !connection.db
      ) {
        return false;
      }

      await connection.db.command({ ping: 1 }, { signal });
      return !signal.aborted;
    } catch {
      return false;
    } finally {
      if (onAbort) signal.removeEventListener("abort", onAbort);
    }
  }

  return {
    async getConnection() {
      if (!(await this.isReady()) || !connection.db) return undefined;
      return { db: connection.db, client: connection.getClient() };
    },
    isReady() {
      if (shutdown.signal.aborted) return Promise.resolve(false);
      pendingCheck ??= check().finally(() => {
        pendingCheck = undefined;
      });
      return pendingCheck;
    },
    async close() {
      shutdown.abort();
      await pendingCheck;
      await connection.close();
    },
  };
}
