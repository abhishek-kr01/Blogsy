import { once } from "node:events";
import { createServer, type Socket } from "node:net";
import mongoose from "mongoose";
import pino from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import { createDatabase } from "../../src/config/database.ts";
import { loadEnv } from "../../src/config/env.ts";

const logger = pino({ level: "silent" });
const { BSON } = mongoose.mongo;

// A loopback wire fixture answers the driver's hello and can withhold a ping
// without dropping the connection. This exercises the installed driver.
async function openMongoFixture() {
  const sockets = new Set<Socket>();
  const blocked = new Set<Socket>();
  let pingCount = 0;
  let stall = false;
  let onStalledPing: (() => void) | undefined;
  const listener = createServer((socket) => {
    sockets.add(socket);
    socket.once("close", () => {
      sockets.delete(socket);
      blocked.delete(socket);
    });
    socket.on("error", () => socket.destroy());
    let received = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      received = Buffer.concat([received, chunk]);
      while (
        received.length >= 16 &&
        received.length >= received.readInt32LE(0)
      ) {
        const frame = received.subarray(0, received.readInt32LE(0));
        received = received.subarray(frame.length);
        const legacyHello = frame.readInt32LE(12) === 2004;
        const offset = legacyHello ? frame.indexOf(0, 20) + 9 : 21;
        const command = BSON.deserialize(frame.subarray(offset));
        if (command.ping) {
          pingCount += 1;
          if (stall) {
            blocked.add(socket);
            onStalledPing?.();
            continue;
          }
        }
        const body = BSON.serialize(
          command.ping
            ? { ok: 1 }
            : {
                ok: 1,
                ismaster: true,
                isWritablePrimary: true,
                helloOk: true,
                minWireVersion: 0,
                maxWireVersion: 25,
              },
        );
        const headerSize = legacyHello ? 36 : 21;
        const reply = Buffer.alloc(headerSize + body.length);
        reply.writeInt32LE(reply.length, 0);
        reply.writeInt32LE(frame.readInt32LE(4), 8);
        reply.writeInt32LE(legacyHello ? 1 : 2013, 12);
        if (legacyHello) reply.writeInt32LE(1, 32);
        reply.set(body, headerSize);
        socket.write(reply);
      }
    });
  });
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  if (!address || typeof address === "string")
    throw new Error("Expected a TCP address");
  const database = createDatabase(
    loadEnv(
      {
        APP_ENV: "test",
        MONGODB_URI: `mongodb://127.0.0.1:${address.port}/blogsy_v2_test`,
      },
      false,
    ),
    logger,
  );
  return {
    database,
    get pingCount() {
      return pingCount;
    },
    get blockedCount() {
      return blocked.size;
    },
    stallNextPings() {
      stall = true;
      return new Promise<void>((resolve) => {
        onStalledPing = resolve;
      });
    },
    resumePings() {
      stall = false;
    },
    async close() {
      for (const socket of sockets) socket.destroy();
      await Promise.all([
        database.close(),
        new Promise<void>((resolve) => listener.close(() => resolve())),
      ]);
    },
  };
}

describe("MongoDB readiness cancellation", () => {
  it("times out concurrent HTTP probes, cancels the single ping and recovers", async () => {
    const mongo = await openMongoFixture();
    const app = createApp({
      logger,
      isReady: mongo.database.isReady,
      render: (_request, response) => {
        response.sendStatus(404);
      },
    });
    try {
      await request(app).get("/health/ready").expect(200);
      const before = mongo.pingCount;
      const stalled = mongo.stallNextPings();
      const started = performance.now();
      const probes = Promise.all([
        request(app)
          .get("/health/ready")
          .timeout(2200)
          .expect(503, { status: "unavailable" }),
        request(app)
          .get("/health/ready")
          .timeout(2200)
          .expect(503, { status: "unavailable" }),
        stalled,
      ]);
      await probes;
      const elapsed = performance.now() - started;
      expect(elapsed).toBeGreaterThanOrEqual(900);
      expect(elapsed).toBeLessThan(1900);
      expect(mongo.pingCount).toBe(before + 1);
      await expect.poll(() => mongo.blockedCount).toBe(0);

      mongo.resumePings();
      await request(app).get("/health/ready").expect(200, { status: "ok" });
      expect(mongo.pingCount).toBe(before + 2);
    } finally {
      await mongo.close();
    }
  });

  it("cancels an in-flight ping on close and rejects further readiness probes", async () => {
    const mongo = await openMongoFixture();
    try {
      expect(await mongo.database.isReady()).toBe(true);
      const stalled = mongo.stallNextPings();
      const readiness = mongo.database.isReady();
      expect(mongo.database.isReady()).toBe(readiness);
      await stalled;
      const started = performance.now();
      await mongo.database.close();
      expect(performance.now() - started).toBeLessThan(900);
      expect(await readiness).toBe(false);
      expect(await mongo.database.isReady()).toBe(false);
      await expect.poll(() => mongo.blockedCount).toBe(0);
    } finally {
      await mongo.close();
    }
  });
});
