import Busboy from "busboy";
import type { Request } from "express";
import { AccountError } from "../auth/account.ts";
import type { Upload } from "./image.ts";

export function imageUpload(
  request: Request,
  maximum: number,
  shutdown?: AbortSignal,
): Promise<Upload> {
  const invalid = () =>
    new AccountError(
      422,
      "INVALID_UPLOAD",
      "Send one image in the file field.",
    );
  const large = () =>
    new AccountError(
      413,
      "PAYLOAD_TOO_LARGE",
      "The image exceeds the upload limit.",
    );
  const requestLimit = maximum + 32 * 1024;
  if (request.destroyed) throw invalid();
  if (Number(request.headers["content-length"]) > requestLimit) throw large();
  if (!request.is("multipart/form-data")) throw invalid();
  let parser: ReturnType<typeof Busboy>;
  try {
    parser = Busboy({
      headers: request.headers,
      limits: {
        files: 1,
        fields: 0,
        parts: 2,
        fileSize: maximum + 1,
        headerPairs: 24,
      },
    });
  } catch {
    throw invalid();
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    let requestBytes = 0;
    let file: Omit<Upload, "bytes"> | undefined;
    let finished = false;
    const timer = setTimeout(
      () =>
        fail(new AccountError(408, "UPLOAD_TIMEOUT", "The upload timed out.")),
      15_000,
    );
    function cleanup() {
      clearTimeout(timer);
      request.off("data", count);
      request.off("aborted", aborted);
      request.off("error", aborted);
      shutdown?.removeEventListener("abort", aborted);
    }
    function fail(error: Error) {
      if (finished) return;
      finished = true;
      cleanup();
      request.unpipe(parser);
      parser.destroy();
      // A failed upload must not keep the same connection available for reuse.
      request.res?.setHeader("Connection", "close");
      request.pause();
      reject(error);
    }
    function aborted() {
      fail(invalid());
    }
    function count(chunk: Buffer) {
      requestBytes += chunk.length;
      if (requestBytes > requestLimit) fail(large());
    }
    parser.on("file", (field, stream, info) => {
      stream.on("error", aborted);
      if (field !== "file" || !info.filename) {
        stream.resume();
        fail(invalid());
        return;
      }
      file = {
        name:
          Array.from(info.filename)
            .filter((c) => !/[\p{C}/\\]/u.test(c))
            .join("")
            .slice(0, 180) || "Image",
        mime: info.mimeType,
      };
      stream.on("limit", () => fail(large()));
      stream.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > maximum) fail(large());
        else if (!finished) chunks.push(chunk);
      });
    });
    parser
      .on("filesLimit", aborted)
      .on("fieldsLimit", aborted)
      .on("partsLimit", aborted)
      .on("error", aborted);
    parser.on("close", () => {
      if (finished) return;
      if (!file || !bytes) {
        fail(invalid());
        return;
      }
      finished = true;
      cleanup();
      resolve({ ...file, bytes: Buffer.concat(chunks, bytes) });
    });
    if (shutdown?.aborted) {
      aborted();
      return;
    }
    shutdown?.addEventListener("abort", aborted, { once: true });
    request
      .on("data", count)
      .once("aborted", aborted)
      .once("error", aborted)
      .pipe(parser);
  });
}
