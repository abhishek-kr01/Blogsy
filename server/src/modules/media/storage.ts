import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Readable } from "node:stream";
import { z } from "zod";

const configuration = z.object({
  R2_ACCOUNT_ID: z
    .string()
    .regex(/^[a-f0-9]{32}$/i)
    .optional(),
  R2_ACCESS_KEY_ID: z.string().min(1).optional(),
  R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  R2_PRIVATE_BUCKET: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/)
    .optional(),
  R2_PUBLIC_BUCKET: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/)
    .optional(),
  MEDIA_PROVIDER_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(15000)
    .default(5000),
  MEDIA_CONCURRENCY: z.coerce.number().int().min(1).max(2).default(1),
});
export const limits = {
  ARTICLE: 10 * 1024 * 1024,
  BRAND: 10 * 1024 * 1024,
  AVATAR: 2 * 1024 * 1024,
};
export const storedLimit = 48 * 1024 * 1024;

export type Storage = {
  put(
    key: string,
    bytes: Buffer,
    type: string,
    signal: AbortSignal,
  ): Promise<void>;
  get(
    key: string,
    signal: AbortSignal,
    expectedBytes?: number,
  ): Promise<Buffer>;
  remove(key: string, signal: AbortSignal): Promise<void>;
  seal(key: string, signal: AbortSignal): Promise<void>;
};

export function mediaSettings(source: NodeJS.ProcessEnv) {
  const parsed = configuration.safeParse(
    Object.fromEntries(
      Object.entries(source).filter(([, value]) => value !== ""),
    ),
  );
  if (!parsed.success)
    throw new Error(
      "Invalid media configuration: " +
        parsed.error.issues.map((issue) => issue.path.join(".")).join(", "),
    );
  const {
    R2_ACCOUNT_ID: account,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
    R2_PRIVATE_BUCKET: bucket,
    R2_PUBLIC_BUCKET: publicBucket,
    MEDIA_PROVIDER_TIMEOUT_MS: timeout,
    MEDIA_CONCURRENCY: concurrency,
  } = parsed.data;
  if (
    [account, accessKeyId, secretAccessKey, bucket].some(Boolean) &&
    !(account && accessKeyId && secretAccessKey && bucket)
  )
    throw new Error(
      "Configure all four private R2 settings or leave them empty.",
    );
  if (bucket && bucket === publicBucket)
    throw new Error("Private and public R2 buckets must differ.");

  const client =
    account && accessKeyId && secretAccessKey && bucket
      ? new S3Client({
          endpoint: "https://" + account + ".r2.cloudflarestorage.com",
          region: "auto",
          credentials: { accessKeyId, secretAccessKey },
          maxAttempts: 1,
          forcePathStyle: true,
          requestChecksumCalculation: "WHEN_REQUIRED",
          responseChecksumValidation: "WHEN_REQUIRED",
        })
      : undefined;
  const shutdown = new AbortController();
  const storage: Storage | undefined =
    client && bucket
      ? {
          async put(key, bytes, type, signal) {
            await client.send(
              new PutObjectCommand({
                Bucket: bucket,
                Key: key,
                Body: bytes,
                ContentType: type,
                CacheControl: "private, no-store",
                IfNoneMatch: "*",
              }),
              { abortSignal: signal },
            );
          },
          async get(key, signal, expectedBytes) {
            const result = await client.send(
              new GetObjectCommand({ Bucket: bucket, Key: key }),
              { abortSignal: signal },
            );
            if (
              !result.Body ||
              !result.ContentLength ||
              !Number.isSafeInteger(result.ContentLength) ||
              result.ContentLength < 0 ||
              result.ContentLength > storedLimit ||
              (expectedBytes !== undefined &&
                result.ContentLength !== expectedBytes)
            ) {
              if (result.Body instanceof Readable) result.Body.destroy();
              throw new Error("Media object unavailable");
            }
            const bytes = Buffer.allocUnsafe(result.ContentLength);
            let length = 0;
            for await (const chunk of result.Body as AsyncIterable<Uint8Array>) {
              if (length + chunk.byteLength > bytes.length)
                throw new Error("Media object exceeds delivery limits");
              bytes.set(chunk, length);
              length += chunk.byteLength;
            }
            if (length !== bytes.length)
              throw new Error("Media object is incomplete");
            return bytes;
          },
          async remove(key, signal) {
            await client.send(
              new DeleteObjectCommand({ Bucket: bucket, Key: key }),
              { abortSignal: signal },
            );
          },
          async seal(key, signal) {
            // A timed-out conditional PUT can still commit. Keep the exact key
            // occupied by a private empty marker so no late write can win.
            await client.send(
              new PutObjectCommand({
                Bucket: bucket,
                Key: key,
                Body: Buffer.alloc(0),
                ContentType: "application/octet-stream",
                CacheControl: "private, no-store",
              }),
              { abortSignal: signal },
            );
          },
        }
      : undefined;
  return {
    storage,
    timeout,
    concurrency,
    shutdown: shutdown.signal,
    stop: () => shutdown.abort(),
    close: () => client?.destroy(),
  };
}
