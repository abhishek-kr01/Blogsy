import { describe, expect, it } from "vitest";
import { loadEnv } from "../../src/config/env.ts";

describe("runtime configuration", () => {
  it("defaults to local development with no database connection", () => {
    expect(loadEnv({}, true)).toMatchObject({
      appEnv: "dev",
      origin: "http://localhost:3000",
      port: 3000,
      database: "blogsy_v2_dev",
      mongoUri: undefined,
    });
  });

  it("isolates the database in both the explicit setting and the MongoDB URI", () => {
    expect(() =>
      loadEnv({ APP_ENV: "test", MONGODB_DB: "blogsy_v2_prod" }, false),
    ).toThrow("MONGODB_DB does not match APP_ENV");
    expect(() =>
      loadEnv(
        {
          APP_ENV: "test",
          MONGODB_URI: "mongodb://127.0.0.1/blogsy_v2_prod",
        },
        false,
      ),
    ).toThrow("MONGODB_URI database must match");
    expect(
      loadEnv(
        {
          APP_ENV: "test",
          MONGODB_URI: "mongodb://127.0.0.1/blogsy_v2_test",
        },
        false,
      ).database,
    ).toBe("blogsy_v2_test");
  });

  it("rejects production settings in development and CI", () => {
    expect(() => loadEnv({ APP_ENV: "prod" }, true)).toThrow("outside CI");
    expect(() => loadEnv({ APP_ENV: "prod", CI: "true" }, false)).toThrow(
      "outside CI",
    );
    expect(() =>
      loadEnv({ APP_ENV: "prod", APP_ORIGIN: "https://blog.example" }, false),
    ).toThrow("MONGODB_URI is required");
  });

  it.each([true, false])(
    "selects the explicit local blogsy database with a database-less Atlas URI (dev server: %s)",
    (devServer) => {
      const uri = "mongodb+srv://mongo.example.test/?retryWrites=true";
      expect(
        loadEnv(
          { APP_ENV: "dev", MONGODB_DB: "blogsy", MONGODB_URI: uri },
          devServer,
        ),
      ).toMatchObject({ database: "blogsy", mongoUri: uri });
    },
  );

  it.each([
    { APP_ENV: "test" },
    { APP_ENV: "dev", APP_ORIGIN: "https://blog.example" },
  ])("rejects blogsy in tests and non-loopback development (%o)", (env) => {
    expect(() => loadEnv({ ...env, MONGODB_DB: "blogsy" }, false)).toThrow(
      "MONGODB_DB does not match APP_ENV",
    );
  });

  it("accepts an explicitly selected production blogsy database with the normal runtime guards", () => {
    const env = {
      APP_ENV: "prod",
      APP_ORIGIN: "https://blog.example",
      MONGODB_DB: "blogsy",
      MONGODB_URI: "mongodb+srv://mongo.example.test",
    };
    expect(loadEnv(env, false).database).toBe("blogsy");
    expect(() => loadEnv(env, true)).toThrow("outside CI");
    expect(() =>
      loadEnv({ ...env, APP_ORIGIN: "http://blog.example" }, false),
    ).toThrow("HTTPS");
    expect(() =>
      loadEnv({ ...env, MONGODB_URI: env.MONGODB_URI + "/other" }, false),
    ).toThrow("MONGODB_URI database must match");
  });

  it("still rejects an explicit contradictory URI database for local blogsy", () => {
    expect(() =>
      loadEnv(
        {
          MONGODB_DB: "blogsy",
          MONGODB_URI: "mongodb+srv://mongo.example.test/blogsy_v2_prod",
        },
        false,
      ),
    ).toThrow("MONGODB_URI database must match");
  });

  it("requires a canonical HTTPS production origin", () => {
    expect(() =>
      loadEnv({ APP_ENV: "prod", APP_ORIGIN: "http://blog.example" }, false),
    ).toThrow("HTTPS");
    expect(() =>
      loadEnv({ APP_ORIGIN: "http://localhost:3000/path" }, true),
    ).toThrow("canonical");
    expect(
      loadEnv(
        {
          APP_ENV: "prod",
          APP_ORIGIN: "https://blog.example",
          MONGODB_URI: "mongodb+srv://example.mongodb.net/blogsy_v2_prod",
        },
        false,
      ).database,
    ).toBe("blogsy_v2_prod");
  });

  it("reports invalid setting names without leaking values", () => {
    expect(() =>
      loadEnv({ PORT: "invalid-value", MONGODB_URI: "ignored" }, false),
    ).toThrow(/^Invalid runtime configuration: PORT$/);
    expect(() => loadEnv({ MONGODB_URI: "invalid-value" }, false)).toThrow(
      /^MONGODB_URI must be a valid MongoDB connection string\.$/,
    );
  });

  it.each([
    "mongodb://127.0.0.1:27017/blogsy_v2_dev?directConnection=true",
    "mongodb+srv://mongo.example.test/blogsy_v2_dev?retryWrites=true",
  ])("accepts valid native driver settings without connecting (%s)", (uri) => {
    expect(loadEnv({ MONGODB_URI: uri }, false).mongoUri).toBe(uri);
  });

  it.each([
    "mongodb://localhost:bad/blogsy_v2_dev",
    "mongodb://localhost:65536/blogsy_v2_dev",
    "mongodb+srv://mongo.example.test:27017/blogsy_v2_dev",
    "mongodb://[::1/blogsy_v2_dev",
    "mongodb://localhost/blogsy_v2_dev?directConnection=maybe",
    "mongodb://localhost/blogsy_v2_dev?unsupportedBlogsyOption=true",
  ])("rejects invalid native driver settings (%s)", (uri) => {
    expect(() => loadEnv({ MONGODB_URI: uri }, false)).toThrow(
      /^MONGODB_URI must be a valid MongoDB connection string\.$/,
    );
  });

  it("drops the native driver error and sensitive URI fields", () => {
    try {
      loadEnv(
        {
          MONGODB_URI:
            "mongodb://review-user:review-password@localhost:bad/blogsy_v2_dev",
        },
        false,
      );
      expect.unreachable("Expected the invalid URI to be rejected");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      const validationError = error as Error;
      expect(validationError.cause).toBeUndefined();
      expect(validationError.stack).not.toMatch(/review-user|review-password/);
      expect(validationError.message).toBe(
        "MONGODB_URI must be a valid MongoDB connection string.",
      );
    }
  });
});
