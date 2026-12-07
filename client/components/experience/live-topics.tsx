import { notFound } from "next/navigation";
import Image from "next/image";
import { terms, term } from "@/lib/publication";
import { publicMetadata } from "@/lib/public-metadata";
import {
  CardGrid,
  Paging,
  PublicationUnavailable,
  TopicGrid,
} from "@/components/editorial/public-publication";
import { PublicationHeading } from "./publication";
import { EmptyState } from "@/components/ui/feedback";
import type { Metadata } from "next";

type Kind = "categories" | "tags" | "series";
const pageOf = (value: unknown) =>
  typeof value === "string" && /^[0-9]{1,3}$/.test(value)
    ? Math.max(1, Math.min(250, Number(value)))
    : 1;
export async function TopicsIndex({
  seriesOnly = false,
  query,
}: {
  seriesOnly?: boolean;
  query: Record<string, unknown>;
}) {
  const kinds: Kind[] = seriesOnly ? ["series"] : ["categories", "tags"];
  const pageKeys = {
    categories: "categoryPage",
    tags: "tagPage",
    series: "page",
  };
  const route = seriesOnly ? "/series" : "/topics";
  const pages = new URLSearchParams();
  for (const kind of kinds) {
    const key = pageKeys[kind];
    const page = pageOf(query[key]);
    if (page > 1) pages.set(key, String(page));
  }
  const entries = await Promise.all(
    kinds.map((kind) =>
      terms(kind, "?limit=24&page=" + (pages.get(pageKeys[kind]) ?? "1")).catch(
        () => null,
      ),
    ),
  );
  const labels = { categories: "Categories", tags: "Tags", series: "Series" };
  return (
    <div className="grid gap-8">
      <PublicationHeading title={seriesOnly ? "Series" : "Topics"}>
        {seriesOnly
          ? "Explore collections in their reading order."
          : "Browse published writing by category or tag."}
      </PublicationHeading>
      {entries.some((item) => !item) ? (
        <PublicationUnavailable
          route={route + (pages.size ? "?" + pages : "")}
        />
      ) : !entries.some((item) => item && (item.total || item.page > 1)) ? (
        <EmptyState
          title={
            seriesOnly ? "No published series yet" : "No published topics yet"
          }
        >
          Explore here when articles are published.
        </EmptyState>
      ) : (
        kinds.map((kind, index) => {
          const result = entries[index];
          if (!result || (!result.total && result.page === 1)) return null;
          return (
            <section className="grid gap-4" key={kind}>
              {!seriesOnly && (
                <h2 className="ds-editorial-heading">{labels[kind]}</h2>
              )}
              {result.items.length ? (
                <TopicGrid items={result.items} />
              ) : (
                <EmptyState
                  title={"No " + labels[kind].toLowerCase() + " on this page"}
                />
              )}
              <Paging
                result={result}
                href={route}
                query={pages}
                pageKey={pageKeys[kind]}
                label={labels[kind] + " pagination"}
              />
            </section>
          );
        })
      )}
    </div>
  );
}
export async function TopicDetail({
  kind,
  slug,
  page,
}: {
  kind: Kind;
  slug: string;
  page?: unknown;
}) {
  const result = await term(kind, slug, "?page=" + pageOf(page));
  if (!result) notFound();
  return (
    <div className="grid gap-7">
      <PublicationHeading title={result.topic.name}>
        {result.topic.description || "Published articles in this collection."}
      </PublicationHeading>
      {result.cover && (
        <Image
          unoptimized
          src={result.cover}
          alt=""
          width={960}
          height={540}
          className="h-auto max-h-96 w-full rounded-lg object-contain"
        />
      )}
      {result.items.length ? (
        <>
          <CardGrid items={result.items} />
          <Paging result={result} href={result.topic.href} />
        </>
      ) : (
        <EmptyState title="No published articles in this collection">
          New articles will appear here.
        </EmptyState>
      )}
    </div>
  );
}
export async function topicMetadata(
  kind: Kind,
  slug: string,
  page: unknown,
): Promise<Metadata> {
  const currentPage = pageOf(page);
  const result = await term(kind, slug, "?page=" + currentPage);
  return result
    ? publicMetadata(
        result.topic.href,
        {
          title: result.topic.name,
          description:
            result.topic.description ||
            "Published articles in this collection.",
        },
        result.total > 0 && currentPage === 1,
      )
    : { robots: { index: false, follow: false } };
}
