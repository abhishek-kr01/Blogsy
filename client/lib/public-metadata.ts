import type { Metadata } from "next";
import { origin } from "./publication";

export function publicMetadata(
  path: string,
  metadata: Metadata,
  indexable = true,
): Metadata {
  const canonicalOrigin = origin();
  if (!indexable || !canonicalOrigin) {
    return { ...metadata, robots: { index: false, follow: true } };
  }
  return {
    ...metadata,
    robots: { index: true, follow: true },
    alternates: { canonical: canonicalOrigin + path },
  };
}

export function hasCollectionVariant(
  query: Record<string, string | string[] | undefined>,
  pageKeys: readonly string[],
  filterKeys: readonly string[] = [],
) {
  return (
    pageKeys.some((key) => {
      const value = query[key];
      return (
        typeof value === "string" &&
        /^\d{1,3}$/.test(value) &&
        Number(value) > 1
      );
    }) ||
    filterKeys.some((key) => {
      const value = query[key];
      return typeof value === "string" && !!value.trim();
    })
  );
}
