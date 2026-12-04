import { apiErrorSchema, healthStatusSchema } from "@blogsy/shared";
import { createServer } from "node:net";
import pino from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import { createDatabase } from "../../src/config/database.ts";
import { loadEnv } from "../../src/config/env.ts";

const logger = pino({ level: "silent" });

describe("Express application", () => {
  it("keeps liveness independent of readiness and recovers when the dependency does", async () => {
    let ready = false;
    const app = createApp({
      isReady: async () => ready,
      logger,
      render: (_request, response) => {
        response.sendStatus(404);
      },
    });

    await request(app).get("/health/live").expect(200, { status: "ok" });
    const response = await request(app).get("/health/ready").expect(503);
    expect(healthStatusSchema.parse(response.body)).toEqual({
      status: "unavailable",
    });
    expect(response.headers["cache-control"]).toBe("no-store");
    ready = true;
    await request(app).get("/health/ready").expect(200, { status: "ok" });
  });

  it("answers unknown API routes with JSON and preserves request bytes for the frontend", async () => {
    const app = createApp({
      isReady: async () => false,
      logger,
      render: (request, response) => {
        request.pipe(response);
      },
    });

    for (const path of ["/api/v1", "/api/v1/missing"]) {
      const response = await request(app)
        .post(path)
        .expect(404)
        .expect("Content-Type", /json/);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({
        success: false,
        error: { code: "NOT_FOUND" },
        requestId: response.headers["x-request-id"],
      });
    }
    const raw = '{"example":    true}';
    await request(app)
      .post("/page")
      .set("Content-Type", "application/json")
      .send(raw)
      .expect(200, raw);
  });

  it("returns a generic server error with a correlation ID", async () => {
    const app = createApp({
      isReady: async () => false,
      logger,
      render: () => {
        throw new Error("private data");
      },
    });
    const response = await request(app).get("/page").expect(500);
    expect(response.text).not.toContain("private data");
    expect(apiErrorSchema.parse(response.body)).toMatchObject({
      error: { code: "INTERNAL_ERROR" },
      requestId: response.headers["x-request-id"],
    });
  });

  it("returns readiness 503 with the real driver when MongoDB is unreachable", async () => {
    const socketServer = createServer((socket) => socket.destroy());
    await new Promise<void>((resolve) =>
      socketServer.listen(0, "127.0.0.1", resolve),
    );
    const address = socketServer.address();
    if (!address || typeof address === "string")
      throw new Error("Expected a TCP address");
    const settings = loadEnv(
      {
        APP_ENV: "test",
        MONGODB_URI: `mongodb://127.0.0.1:${address.port}/blogsy_v2_test`,
      },
      false,
    );
    const database = createDatabase(settings, logger);
    try {
      const app = createApp({
        isReady: database.isReady,
        logger,
        render: (_request, response) => {
          response.sendStatus(404);
        },
      });
      await request(app).get("/health/live").expect(200);
      await request(app)
        .get("/health/ready")
        .expect(503, { status: "unavailable" });
    } finally {
      await database.close();
      await new Promise<void>((resolve) => socketServer.close(() => resolve()));
    }
  });

  const localMongo = process.env.BLOGSY_TEST_MONGODB_URI;
  it.runIf(Boolean(localMongo))(
    "reports readiness only after a real isolated MongoDB ping",
    async () => {
      if (
        !localMongo ||
        !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d{1,5}\/blogsy_v2_test(?:\?replicaSet=[\w-]+)?$/.test(
          localMongo,
        )
      ) {
        throw new Error(
          "The test URI must address a loopback MongoDB test database.",
        );
      }

      const database = createDatabase(
        loadEnv({ APP_ENV: "test", MONGODB_URI: localMongo }, false),
        logger,
      );
      const app = createApp({
        isReady: database.isReady,
        logger,
        render: (_request, response) => {
          response.sendStatus(404);
        },
      });
      try {
        await request(app).get("/health/ready").expect(200, { status: "ok" });
      } finally {
        await database.close();
      }
      await request(app)
        .get("/health/ready")
        .expect(503, { status: "unavailable" });
    },
  );
});
