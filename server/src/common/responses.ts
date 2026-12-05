import type { ApiError } from "@blogsy/shared";
import type { Response } from "express";

export function sendError(
  response: Response,
  status: number,
  code: string,
  message: string,
  details: ApiError["error"]["details"] = [],
) {
  const body: ApiError = {
    success: false,
    error: { code, message, details },
    requestId: response.locals.requestId,
  };
  return response.status(status).set("Cache-Control", "no-store").json(body);
}
