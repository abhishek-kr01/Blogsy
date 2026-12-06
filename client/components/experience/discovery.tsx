import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, SearchInput, Select } from "@/components/ui/fields";
import { Alert, EmptyState, Skeleton, Spinner } from "@/components/ui/feedback";
import { PublicationHeading, StoryCard } from "./publication";
import type { ArticleSummary } from "./articles";

export function CollectionLoading({ label }: { label: string }) {
  return (
    <div className="grid gap-3 rounded-lg border border-border bg-card p-5">
      <Spinner label={label} />
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
    </div>
  );
}

export function Discovery({
  search = false,
  articles,
  query = {},
}: {
  search?: boolean;
  articles?: readonly ArticleSummary[];
  query?: Record<string, string | string[] | undefined>;
}) {
  const route = search ? "/search" : "/articles";
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const topic = typeof query.topic === "string" ? query.topic : "";
  const sort = query.sort === "oldest" ? "oldest" : "";
  const topics = [...new Set(articles?.map(({ topic }) => topic))];
  const matching =
    articles?.filter(
      (item) =>
        (!topic || item.topic === topic) &&
        `${item.title} ${item.excerpt ?? ""} ${item.topic}`
          .toLowerCase()
          .includes(q.toLowerCase()),
    ) ?? [];
  if (sort === "oldest") matching.reverse();
  const pageSize = 2;
  const pageCount = Math.ceil(matching.length / pageSize);
  const page = query.page === "2" && pageCount > 1 ? 2 : 1;
  const pageLink = (target: number) =>
    route +
    "?" +
    new URLSearchParams({
      q,
      sort,
      topic,
      page: String(target),
    });
  return (
    <div className="grid min-w-0 gap-7">
      <PublicationHeading title={search ? "Search" : "Articles"}>
        {search
          ? "Find writing by title or topic."
          : "Browse writing on technology, careers, and craft."}
      </PublicationHeading>
      <form
        action={route}
        className="grid min-w-0 gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
      >
        <Field id="article-query" label="Search articles">
          <SearchInput
            id="article-query"
            name="q"
            maxLength={100}
            defaultValue={q}
            disabled={!articles}
          />
        </Field>
        <Field id="article-topic" label="Topic">
          <Select
            id="article-topic"
            name="topic"
            disabled={!articles}
            defaultValue={topic}
          >
            <option value="">All topics</option>
            {topics.map((topic) => (
              <option key={topic}>{topic}</option>
            ))}
          </Select>
        </Field>
        <Field id="article-sort" label="Sort by">
          <Select
            id="article-sort"
            name="sort"
            disabled={!articles}
            defaultValue={sort}
          >
            <option value="">Newest first</option>
            <option value="oldest">Oldest first</option>
          </Select>
        </Field>
        <Button type="submit" disabled={!articles}>
          {search ? "Search" : "Apply"}
        </Button>
      </form>
      {!articles ? (
        <EmptyState
          title={search ? "Search is unavailable" : "No articles published yet"}
        >
          {search
            ? "Search will be available once articles are published."
            : "No published articles are available to browse yet."}
        </EmptyState>
      ) : query.specimen === "loading" ? (
        <CollectionLoading label="Loading articles" />
      ) : query.specimen === "error" ? (
        <Alert tone="error" title="Could not load articles">
          <Link href={route}>Try again</Link>
        </Alert>
      ) : query.specimen === "empty" ? (
        <EmptyState title="No articles published yet">
          New articles will appear here.
        </EmptyState>
      ) : search && !q && !topic ? (
        <EmptyState title="Enter a search term">
          Try a title, subject, or topic.
        </EmptyState>
      ) : matching.length === 0 ? (
        <EmptyState
          title="No matching articles"
          action={<Link href={route}>Clear filters</Link>}
        >
          Try a different search or topic.
        </EmptyState>
      ) : (
        <section className="grid gap-4">
          <h2 className="ds-editorial-heading">
            {search ? "Search results" : "Article collection"}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {matching
              .slice((page - 1) * pageSize, page * pageSize)
              .map((item) => (
                <StoryCard key={item.slug} article={item} />
              ))}
          </div>
          {pageCount > 1 && (
            <nav
              aria-label="Pagination"
              className="flex flex-wrap items-center gap-3"
            >
              <p className="ds-meta">
                Page {page} of {pageCount}
              </p>
              <Link href={pageLink(page === 1 ? 2 : 1)}>
                {page === 1 ? "Next page" : "Previous page"}
              </Link>
            </nav>
          )}
        </section>
      )}
    </div>
  );
}
