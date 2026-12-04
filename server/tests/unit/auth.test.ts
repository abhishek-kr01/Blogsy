import { randomBytes } from "node:crypto";
import { newPassword, registerInput, safeReaderReturn } from "@blogsy/shared";
import { expect, it, vi } from "vitest";
import {
  decryptToken,
  encryptToken,
  hashPassword,
  opaqueToken,
  PasswordCapacityError,
  verifyPassword,
} from "../../src/modules/auth/crypto.ts";
import { loadAuthSettings } from "../../src/modules/auth/settings.ts";
import { createMailTransport } from "../../src/modules/auth/mail.ts";

it("validates the character and byte boundaries without normalizing passphrases", () => {
  expect(newPassword.parse(" six spaces included ")).toBe(
    " six spaces included ",
  );
  expect(newPassword.safeParse("😀".repeat(128)).success).toBe(true);
  expect(newPassword.safeParse("😀".repeat(129)).success).toBe(false);
  expect(newPassword.safeParse("a".repeat(12) + "\ud800").success).toBe(false);
  expect(
    registerInput.parse({
      email: "  Reader+Tag@Example.test ",
      displayName: " Reader ",
      password: "a long passphrase",
    }),
  ).toEqual({
    email: "reader+tag@example.test",
    displayName: "Reader",
    password: "a long passphrase",
  });
  for (const value of [
    "//evil.example",
    "/%2f/evil.example",
    "https://evil.example",
    "/studio",
  ]) {
    expect(safeReaderReturn(value)).toBe("/my-library");
  }
});

it("keeps Argon2id salts unique and handles an absent credential without matching", async () => {
  const password = " a long passphrase ";
  const twoHashes = Promise.all([
    hashPassword(password),
    hashPassword(password),
  ]);
  await expect(hashPassword(password)).rejects.toBeInstanceOf(
    PasswordCapacityError,
  );
  const hashes = await twoHashes;
  expect(hashes[0]).not.toBe(hashes[1]);
  expect(await verifyPassword(password, hashes[0])).toBe(true);
  expect(await verifyPassword(password.trim(), hashes[0])).toBe(false);
  expect(await verifyPassword(password)).toBe(false);
});

it("sends allowlisted mail with a deadline and stable idempotency, and classifies provider outcomes", async () => {
  const transport = createMailTransport(
    {
      ...loadAuthSettings({}, false),
      transport: "resend",
      from: "blogsy@example.test",
      allowlist: ["reader@example.test"],
      resendKey: "test-only",
    },
    false,
  );
  const message = {
    to: "reader@example.test",
    subject: "Verify email",
    html: "<p>Verify email</p>",
    text: "Verify email",
    key: "authmail:test",
  };
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal("fetch", fetch);
  try {
    expect(await transport({ ...message, to: "other@example.test" })).toEqual({
      state: "DEAD",
      lastError: "RECIPIENT_NOT_ALLOWLISTED",
    });
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockResolvedValueOnce(Response.json({ id: "fixture-id" }));
    expect(await transport(message)).toEqual({
      state: "SUCCEEDED",
      providerId: "fixture-id",
    });
    expect(fetch).toHaveBeenLastCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        redirect: "error",
        signal: expect.any(AbortSignal),
        headers: expect.objectContaining({
          Authorization: "Bearer test-only",
          "Idempotency-Key": message.key,
        }),
      }),
    );
    fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    expect(await transport(message)).toMatchObject({ state: "RETRY" });
    fetch.mockResolvedValueOnce(Response.json({}));
    expect(await transport(message)).toMatchObject({ state: "NEEDS_REVIEW" });
    fetch.mockRejectedValueOnce(
      new DOMException("fixture timeout", "TimeoutError"),
    );
    expect(await transport(message)).toMatchObject({ state: "NEEDS_REVIEW" });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("authenticates encrypted email payloads against the key ID and business key", () => {
  const key = randomBytes(32);
  const token = opaqueToken();
  const encrypted = encryptToken(key, "v1", "job:1", token);
  expect(encrypted).not.toContain(token);
  expect(decryptToken(key, "v1", "job:1", encrypted)).toBe(token);
  expect(() => decryptToken(key, "v1", "job:2", encrypted)).toThrow();
  expect(() => decryptToken(key, "v2", "job:1", encrypted)).toThrow();
  expect(() =>
    decryptToken(randomBytes(32), "v1", "job:1", encrypted),
  ).toThrow();
});

it("requires distinct persistent keys and restricts live development recipients", () => {
  expect(loadAuthSettings({}, false).transport).toBe("sink");
  expect(() => loadAuthSettings({}, false, true)).toThrow(
    /distinct authentication keys/,
  );
  const keySet = {
    AUTH_CSRF_KEY: randomBytes(32).toString("hex"),
    AUTH_RATE_LIMIT_KEY: randomBytes(32).toString("hex"),
    AUTH_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
  };
  expect(() => loadAuthSettings(keySet, true)).toThrow(/Production requires/);
  const live = {
    ...keySet,
    AUTH_MAIL_TRANSPORT: "resend",
    AUTH_MAIL_FROM: "blogsy@example.test",
    AUTH_RESEND_API_KEY: "test",
  };
  expect(() => loadAuthSettings(live, false)).toThrow(/allowlist/);
  expect(
    loadAuthSettings(
      { ...live, AUTH_MAIL_ALLOWLIST: "Test@Example.test" },
      false,
    ).allowlist,
  ).toEqual(["test@example.test"]);
});
