import {
  argon2,
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export const opaqueToken = () => randomBytes(32).toString("base64url");
export const validToken = (value: string | undefined): value is string =>
  !!value && /^[A-Za-z0-9_-]{43}$/.test(value);
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("base64url");
export const mac = (key: Buffer, value: string) =>
  createHmac("sha256", key).update(value).digest("base64url");
export const day = 86_400_000;

export function equal(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const passwordParameters = {
  memory: 32768,
  passes: 3,
  parallelism: 1,
  tagLength: 32,
};
let activeHashes = 0;
export class PasswordCapacityError extends Error {}
export async function derivePassword(password: string, nonce: Buffer) {
  if (activeHashes >= 2) throw new PasswordCapacityError();
  activeHashes++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      argon2(
        "argon2id",
        { ...passwordParameters, message: Buffer.from(password), nonce },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        },
      );
    });
  } finally {
    activeHashes--;
  }
}

const passwordVersion = "argon2id-v1";
export async function hashPassword(password: string) {
  const nonce = randomBytes(16);
  const hash = await derivePassword(password, nonce);
  return [
    passwordVersion,
    nonce.toString("base64url"),
    hash.toString("base64url"),
  ].join(".");
}

export async function verifyPassword(password: string, stored?: string) {
  const [version, salt, expected] = stored?.split(".") ?? [];
  const valid =
    version === passwordVersion &&
    /^[\w-]{22}$/.test(salt ?? "") &&
    validToken(expected);
  const result = await derivePassword(
    password,
    valid && salt ? Buffer.from(salt, "base64url") : Buffer.alloc(16),
  );
  return valid && equal(result.toString("base64url"), expected);
}

export function encryptToken(
  key: Buffer,
  keyId: string,
  context: string,
  token: string,
) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return [
    keyId,
    nonce.toString("base64url"),
    encrypted.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
  ].join(".");
}

export function decryptToken(
  key: Buffer,
  keyId: string,
  context: string,
  payload: string,
) {
  const [id, nonce, ciphertext, tag] = payload.split(".");
  if (id !== keyId || !nonce || !ciphertext || !tag)
    throw new Error("Invalid delivery key or payload");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(nonce, "base64url"),
    { authTagLength: 16 },
  );
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    cipher.update(Buffer.from(ciphertext, "base64url")),
    cipher.final(),
  ]).toString("utf8");
}
