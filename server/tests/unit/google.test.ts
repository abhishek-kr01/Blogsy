import { generateKeyPairSync, sign } from "node:crypto";
import { expect, it } from "vitest";
import {
  createGoogleProvider,
  googleIssuer,
} from "../../src/modules/auth/google.ts";

it("validates signed OIDC responses and rejects an invalid issuer, audience, party, nonce, signature, or fresh proof", async () => {
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const wrong = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const id = "fixture-client";
  const nonce = "fixture-nonce";
  const state = "fixture-state";
  const verifier = "v".repeat(43);
  const url = new URL(
    "https://blogsy.example.test/api/v1/auth/google/callback?code=fixture-code&state=" +
      state,
  );
  const timestamp = Math.floor(Date.now() / 1000);
  const standard = {
    iss: googleIssuer,
    aud: id,
    sub: "reader-123",
    email: "Fixture@Example.test",
    email_verified: true,
    nonce,
    exp: timestamp + 300,
    iat: timestamp,
  };
  const encoded = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");

  async function run(claims: object, recent = false, invalidSignature = false) {
    const jwt =
      encoded({ alg: "RS256", kid: "test" }) +
      "." +
      encoded({ ...standard, ...claims });
    const token =
      jwt +
      "." +
      sign(
        "RSA-SHA256",
        Buffer.from(jwt),
        invalidSignature ? wrong.privateKey : keys.privateKey,
      ).toString("base64url");
    const provider = createGoogleProvider(
      { id, secret: "fixture-secret" },
      async (input, init) => {
        const path = String(input);
        if (path.endsWith("/.well-known/openid-configuration"))
          return Response.json({
            issuer: googleIssuer,
            authorization_endpoint: googleIssuer + "/authorize",
            token_endpoint: googleIssuer + "/token",
            jwks_uri: googleIssuer + "/keys",
            response_types_supported: ["code"],
            code_challenge_methods_supported: ["S256"],
            id_token_signing_alg_values_supported: ["RS256"],
          });
        if (path.endsWith("/keys"))
          return Response.json({
            keys: [
              {
                ...keys.publicKey.export({ format: "jwk" }),
                kid: "test",
                alg: "RS256",
              },
            ],
          });
        if (path.endsWith("/token")) {
          const form = new URLSearchParams(String(init?.body));
          expect(form.get("code_verifier")).toBe(verifier);
          expect(form.get("redirect_uri")).toBe(url.origin + url.pathname);
          return Response.json({
            access_token: "fixture-access-token",
            token_type: "Bearer",
            id_token: token,
          });
        }
        throw new Error("Unexpected provider request");
      },
    );
    return provider.exchange(url, { state, nonce, verifier, recent });
  }
  await expect(run({})).resolves.toEqual({
    subject: "reader-123",
    email: "fixture@example.test",
    displayName: "Reader",
    authoritativeEmail: false,
  });
  await expect(run({ email: "reader@gmail.com" })).resolves.toMatchObject({
    authoritativeEmail: true,
  });
  await expect(run({ hd: "example.test" })).resolves.toMatchObject({
    authoritativeEmail: true,
  });
  await expect(run({ auth_time: timestamp }, true)).resolves.toMatchObject({
    subject: "reader-123",
  });
  for (const invalid of [
    { iss: "https://other.example.test" },
    { aud: "other-client" },
    { azp: "other-client" },
    { nonce: "wrong" },
    { email_verified: false },
    { exp: timestamp - 120 },
  ])
    await expect(run(invalid)).rejects.toThrow();
  await expect(run({}, false, true)).rejects.toThrow();
  await expect(run({ auth_time: timestamp - 700 }, true)).rejects.toThrow();
  await expect(run({ auth_time: timestamp + 120 }, true)).rejects.toThrow();
  await expect(run({}, true)).rejects.toThrow();
});
