import express, {
  type ErrorRequestHandler,
  type Request,
  type Response,
} from "express";
import type { mongo } from "mongoose";
import { sendError } from "../../common/responses.ts";
import { AccountError } from "../auth/account.ts";
import type { MediaRuntime } from "../media/service.ts";
import { publicEditorial, publicKinds, discoveryQuery } from "./public.ts";
import { objectId, slugInput } from "./schema.ts";
import { mongo as driver } from "mongoose";

type Options = {
  database: () => Promise<{ db: mongo.Db } | undefined>;
  configured: boolean;
  origin: string;
  media: MediaRuntime;
};
const badQuery = () =>
  new AccountError(422, "INVALID_QUERY", "Check the publication filters.");
const absent = () =>
  new AccountError(404, "NOT_FOUND", "This publication item is unavailable.");
const noStore = (response: Response) =>
  response.set("Cache-Control", "no-store");
const ok = (response: Response, data: unknown) =>
  noStore(response).json({ success: true, data });
const filters = (request: Request) => {
  const parsed = discoveryQuery.safeParse(request.query);
  if (!parsed.success) throw badQuery();
  return parsed.data;
};
const idParam = (request: Request) => {
  const id = objectId.safeParse(request.params.id);
  if (!id.success) throw absent();
  return new driver.ObjectId(id.data);
};
const slugParam = (request: Request) => {
  const value = slugInput.safeParse(request.params.slug);
  if (!value.success || request.params.slug !== value.data) throw absent();
  return value.data;
};
const xml = (value: string) =>
  Array.from(value)
    .filter((character) => {
      const code = character.codePointAt(0)!;
      return (
        code === 9 ||
        code === 10 ||
        code === 13 ||
        (code >= 32 && code <= 0xd7ff) ||
        (code >= 0xe000 && code <= 0xfffd) ||
        code >= 0x10000
      );
    })
    .join("")
    .replace(
      /[<>&"']/g,
      (ch) =>
        ({
          "<": "&lt;",
          ">": "&gt;",
          "&": "&amp;",
          '"': "&quot;",
          "'": "&apos;",
        })[ch]!,
    );
const canonical = (origin: string, slug: string) =>
  origin + "/articles/" + slug;
export function publicHttp({ database, configured, origin, media }: Options) {
  const api = express.Router();
  const web = express.Router();
  const canonicalHost = new URL(origin).hostname;
  web.use((req, res, next) => {
    const host = req
      .get("host")
      ?.toLowerCase()
      .split(":")[0]
      ?.replace(/\.$/, "");
    if (host?.endsWith(".onrender.com") && host !== canonicalHost) {
      res.set("X-Robots-Tag", "noindex, nofollow");
    }
    next();
  });
  let mediaRequests = 0;
  async function service() {
    const context = await database();
    if (context) return publicEditorial(context.db);
    if (configured)
      throw new AccountError(
        503,
        "PUBLICATION_UNAVAILABLE",
        "The publication is temporarily unavailable.",
      );
    return null;
  }
  const empty = (query: { page: number; limit: number }) => ({
    page: query.page,
    limit: query.limit,
    total: 0,
    items: [],
  });
  api.get("/articles", async (req, res) => {
    const query = filters(req);
    const publication = await service();
    return ok(
      res,
      publication
        ? { ...(await publication.list(query)), available: true }
        : { ...empty(query), available: false },
    );
  });
  api.get("/articles/:id/related", async (req, res) => {
    const result = await (await service())?.related(idParam(req));
    if (!result) throw absent();
    return ok(res, result);
  });
  api.get("/articles/:slug", async (req, res) => {
    const result = await (await service())?.detail(slugParam(req));
    if (!result) throw absent();
    return ok(res, result);
  });
  api.get("/publication/topics", async (_req, res) => {
    const items = (await (await service())?.homepageCategories()) ?? [];
    return ok(res, { items });
  });
  for (const kind of publicKinds) {
    api.get("/" + kind, async (req, res) => {
      const query = filters(req);
      const result = await (
        await service()
      )?.kindEntries(kind, query.page, query.limit);
      return ok(res, result ?? empty(query));
    });
    api.get("/" + kind + "/:slug", async (req, res) => {
      const query = filters(req);
      const result = await (
        await service()
      )?.taxonomy(kind, slugParam(req), {
        page: query.page,
        limit: query.limit,
        q: "",
      });
      if (!result) throw absent();
      return ok(res, result);
    });
  }
  api.get("/media/:id/:variant", async (req, res) => {
    const variant = req.params.variant;
    if (typeof variant !== "string" || !/^(default|[0-9]{1,4})$/.test(variant))
      throw absent();
    const assetId = idParam(req);
    if (mediaRequests >= 8) {
      return sendError(
        res.set("Retry-After", "2"),
        503,
        "MEDIA_BUSY",
        "Public images are temporarily busy.",
      );
    }
    mediaRequests++;
    res.once("close", () => {
      mediaRequests--;
    });
    res.setTimeout(15_000, () => res.destroy());
    const result = await (await service())?.media(assetId, variant, media);
    if (!result) throw absent();
    noStore(res).set("X-Robots-Tag", "noindex");
    return res
      .set({
        "Content-Type": "image/webp",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
      })
      .send(result);
  });
  // Resolve alias and failure status before Next can start streaming the HTML response.
  web.get("/articles/:slug", async (req, res, next) => {
    if (process.env.NODE_ENV === "development" && !configured) return next();
    noStore(res);
    const result = await (await service())?.resolve(slugParam(req));
    if (!result) {
      res.status(404);
      return next();
    }
    if (result.alias) {
      const queryStart = req.originalUrl.indexOf("?");
      const query = queryStart === -1 ? "" : req.originalUrl.slice(queryStart);
      return res.redirect(
        308,
        "/articles/" + result.row.liveSummary!.slug + query,
      );
    }
    return next();
  });
  web.get(
    ["/categories/:slug", "/tags/:slug", "/series/:slug"],
    async (req, res, next) => {
      noStore(res);
      const svc = await service();
      if (!svc) {
        res.status(404);
        return next();
      }
      const kind = req.path.split("/")[1] as (typeof publicKinds)[number];
      try {
        await svc.taxonomy(kind, slugParam(req), { q: "", page: 1, limit: 1 });
      } catch (error) {
        if (!(error instanceof AccountError && error.status === 404))
          throw error;
        res.status(404);
      }
      return next();
    },
  );
  web.get("/robots.txt", (_req, res) =>
    noStore(res)
      .type("text/plain")
      .send(
        [
          "User-agent: *",
          "Allow: /api/v1/media/",
          "Disallow: /studio",
          "Disallow: /my-library",
          "Disallow: /api/",
          "Disallow: /auth/",
          "Disallow: /sign-in",
          "Disallow: /sign-up",
          "Disallow: /forgot-password",
          "Disallow: /verify-email",
          "Disallow: /reset-password",
          "Disallow: /newsletter/confirm",
          "Disallow: /newsletter/unsubscribe",
          "Sitemap: " + origin + "/sitemap.xml",
          "",
        ].join("\n"),
      ),
  );
  web.get("/sitemap.xml", async (_req, res) => {
    const svc = await service();
    const pages = ["/", "/articles", "/topics", "/series", "/about"];
    const articles = [];
    // Bound feed generation and use the same audited public listing as the web.
    if (svc) {
      for (let page = 1; page <= 20; page++) {
        const list = await svc.list({ q: "", page, limit: 50 });
        articles.push(...list.items);
        if (list.items.length < 50) break;
      }
      for (const kind of publicKinds) {
        const { items } = await svc.kindEntries(kind, 1, 1000);
        pages.push(...items.map((item) => item.href));
      }
    }
    return noStore(res)
      .type("application/xml")
      .send(
        '<?xml version="1.0" encoding="UTF-8"?>' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          pages
            .map((path) => "<url><loc>" + xml(origin + path) + "</loc></url>")
            .join("") +
          articles
            .map(
              (item) =>
                "<url><loc>" +
                xml(canonical(origin, item.slug)) +
                "</loc><lastmod>" +
                item.updatedAt +
                "</lastmod></url>",
            )
            .join("") +
          "</urlset>",
      );
  });
  web.get("/rss.xml", async (_req, res) => {
    const result = await (await service())?.list({ q: "", page: 1, limit: 30 });
    return noStore(res)
      .type("application/rss+xml")
      .send(
        '<?xml version="1.0" encoding="UTF-8"?>' +
          '<rss version="2.0"><channel><title>Blogsy</title><link>' +
          xml(origin + "/") +
          "</link><description>Latest Blogsy articles</description>" +
          (result?.items ?? [])
            .map((item) => {
              const url = xml(canonical(origin, item.slug));
              return (
                "<item><title>" +
                xml(item.title) +
                "</title><link>" +
                url +
                "</link><guid>" +
                url +
                "</guid><description>" +
                xml(item.excerpt) +
                "</description><pubDate>" +
                new Date(item.publishedAt).toUTCString() +
                "</pubDate></item>"
              );
            })
            .join("") +
          "</channel></rss>",
      );
  });
  const error: ErrorRequestHandler = (cause, _req, res, next) => {
    if (res.headersSent) return next(cause);
    if (cause instanceof AccountError)
      return sendError(
        res,
        cause.status,
        cause.code,
        cause.message,
        cause.details,
      );
    return sendError(
      res,
      503,
      "PUBLICATION_UNAVAILABLE",
      "The publication is temporarily unavailable.",
    );
  };
  api.use(error);
  web.use(error);
  return { api, web };
}
