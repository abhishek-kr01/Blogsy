import "server-only";
import { cache } from "react";
import type {
  ApiResponse,
  PublicArticle,
  EditorialPage,
  PublicCard,
  PublicTopic,
} from "@blogsy/shared";

export class PublicationError extends Error {
  constructor(readonly status: number) {
    super("Publication data could not be loaded.");
  }
}
export const getPublic = cache(async <T>(path: string): Promise<T | null> => {
  const port = process.env.BLOGSY_INTERNAL_PORT;
  if (!port || !/^\d{1,5}$/.test(port)) return null;
  try {
    const response = await fetch(
      "http://127.0.0.1:" + port + "/api/v1" + path,
      {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(7000),
      },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new PublicationError(response.status);
    const body = (await response.json()) as ApiResponse<T>;
    if (!body.success) throw new PublicationError(503);
    return body.data;
  } catch (cause) {
    if (cause instanceof PublicationError) throw cause;
    throw new PublicationError(503);
  }
});
export const origin = () => process.env.BLOGSY_CANONICAL_ORIGIN ?? "";
export const articles = (query = "") =>
  getPublic<EditorialPage<PublicCard> & { available: boolean }>(
    "/articles" + query,
  );
export const article = (slug: string) =>
  getPublic<{ canonicalSlug: string; alias: boolean; article?: PublicArticle }>(
    "/articles/" + encodeURIComponent(slug),
  );
export const terms = (kind: string, query = "") =>
  getPublic<EditorialPage<PublicTopic>>("/" + kind + query);
export const homepageTopics = () =>
  getPublic<{ items: Pick<PublicTopic, "name" | "description" | "href">[] }>(
    "/publication/topics",
  );
export const publicationSettings = () =>
  getPublic<{
    name: string;
    description: string;
    authorName: string;
    authorBio: string;
    brandImage: string;
    brandAlt: string;
    seoTitle: string;
    seoDescription: string;
    supportUrl: string;
    configured: boolean;
    pages: Record<string, string>;
  }>("/publication/settings").catch(() => null);
export const term = (kind: string, slug: string, query = "") =>
  getPublic<
    EditorialPage<PublicCard> & { topic: PublicTopic; cover: string | null }
  >("/" + kind + "/" + encodeURIComponent(slug) + query);
