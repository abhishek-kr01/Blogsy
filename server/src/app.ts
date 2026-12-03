import { API_PREFIX } from "@blogsy/shared";
import express from "express";
import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Logger } from "pino";
import { sendError } from "./common/responses.ts";
import { requestContext } from "./middleware/request-context.ts";

type AppOptions = {
  isReady: () => Promise<boolean>;
  logger: Logger;
  render: RequestHandler;
  trustProxyHops?: number;
};

export function createApp({
  isReady,
  logger,
  render,
  trustProxyHops = 0,
}: AppOptions) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", trustProxyHops || false);
  app.use(requestContext(logger));
  app.use((_request, response, next) => {
    response.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    next();
  });

  app.get("/health/live", (_request, response) => {
    response.set("Cache-Control", "no-store").json({ status: "ok" });
  });

  app.get("/health/ready", async (_request, response) => {
    const ready = await isReady();
    response
      .status(ready ? 200 : 503)
      .set("Cache-Control", "no-store")
      .json({
        status: ready ? "ok" : "unavailable",
      });
  });

  const api = express.Router();
  // Attach parsers to individual routes so signed webhooks can read raw bytes.
  api.use((_request, response) => {
    sendError(response, 404, "NOT_FOUND", "API route not found.");
  });
  app.use(API_PREFIX, api);

  app.use(render);

  const handleError: ErrorRequestHandler = (
    error,
    _request,
    response,
    next,
  ) => {
    logger.error(
      { requestId: response.locals.requestId },
      "Unhandled request error",
    );
    if (response.headersSent) {
      next(error);
      return;
    }
    sendError(response, 500, "INTERNAL_ERROR", "An unexpected error occurred.");
  };
  app.use(handleError);
  return app;
}
