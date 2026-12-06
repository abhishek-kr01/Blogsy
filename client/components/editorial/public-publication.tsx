import type {
  EditorialPage,
  PublicArticle,
  PublicCard,
  PublicTopic,
} from "@blogsy/shared";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState, Alert } from "@/components/ui/feedback";
import { Field, SearchInput, Select } from "@/components/ui/fields";
import { ArticleCard, ArticleMetadata } from "./article-card";
import { Contents, EditorialProse } from "./reading";
import { ReadingControls } from "./public-reading-controls";
import { PublicationHeading } from "@/components/experience/publication";
import "./draft-editor.css";

const date = (iso: string) =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(iso));

export function PublishedCard({
  story,
  featured = false,
  heading = "h2",
}: {
  story: PublicCard;
  featured?: boolean;
  heading?: "h2" | "h3";
}) {
  return (
    <ArticleCard
      href={"/articles/" + story.slug}
      title={story.title}
      excerpt={story.excerpt}
      topic={story.category?.name}
      cover={story.cover ? { ...story.cover, unoptimized: true } : undefined}
      heading={heading}
      variant={featured ? "featured" : "standard"}
      metadata={
        <ArticleMetadata
          date={date(story.publishedAt)}
          dateIso={story.publishedAt}
          minutes={story.minutes}
        />
      }
    />
  );
}
export function PublicationUnavailable({ route }: { route: string }) {
  return (
    <Alert tone="error" title="The publication is temporarily unavailable.">
      <a href={route} className="underline">
        Try again
      </a>
    </Alert>
  );
}
export function TopicGrid({ items }: { items: PublicTopic[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <li
          key={item.href}
          className="grid gap-2 rounded-lg border border-border bg-card p-4"
        >
          <Link href={item.href} className="ds-ui-heading underline">
            {item.name}
          </Link>
          {item.description && <p className="ds-support">{item.description}</p>}
          <p className="ds-meta">
            {item.count} {item.count === 1 ? "article" : "articles"}
          </p>
        </li>
      ))}
    </ul>
  );
}
export function CardGrid({
  items,
  heading,
}: {
  items: PublicCard[];
  heading?: "h2" | "h3";
}) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      {items.map((story) => (
        <PublishedCard story={story} heading={heading} key={story.id} />
      ))}
    </div>
  );
}
export function Paging({
  result,
  href,
  query,
  pageKey = "page",
  label = "Pagination",
}: {
  result: EditorialPage<unknown>;
  href: string;
  query?: URLSearchParams;
  pageKey?: string;
  label?: string;
}) {
  const pageCount = Math.min(
    250,
    Math.max(1, Math.ceil(result.total / result.limit)),
  );
  if (result.page <= 1 && pageCount <= 1) return null;
  const target = (page: number) => {
    const params = new URLSearchParams(query);
    params.set(pageKey, String(page));
    return href + "?" + params;
  };
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-3">
      <span className="ds-meta">
        Page {result.page} of {pageCount}
      </span>
      {result.page > 1 && (
        <Link href={target(result.page - 1)}>Previous page</Link>
      )}
      {result.page < pageCount && (
        <Link href={target(result.page + 1)}>Next page</Link>
      )}
    </nav>
  );
}
export function PublicDiscovery({
  result,
  selections,
  values,
  search,
}: {
  result: (EditorialPage<PublicCard> & { available: boolean }) | null;
  selections: { label: string; key: string; options: PublicTopic[] | null }[];
  values: URLSearchParams;
  search: boolean;
}) {
  const route = search ? "/search" : "/articles";
  const active = ["q", "category", "tag", "series"].some((key) =>
    values.has(key),
  );
  const secondary = ["tag", "series", "sort"].filter((key) => values.has(key));
  const retry = values.size ? route + "?" + values : route;
  const unavailable = selections.some(({ options }) => options === null);
  const renderFilter = ({
    key,
    label,
    options,
  }: (typeof selections)[number]) => {
    const selected = values.get(key) ?? "";
    return (
      <Field id={key} label={label} key={key}>
        <Select
          name={key}
          id={key}
          defaultValue={selected}
          disabled={result?.available === false}
        >
          <option value="">
            {options === null ? "Options unavailable" : "All"}
          </option>
          {selected && !options?.some(({ slug }) => slug === selected) && (
            <option value={selected}>{selected}</option>
          )}
          {options?.map(({ slug, name }) => (
            <option key={slug} value={slug}>
              {name}
            </option>
          ))}
        </Select>
      </Field>
    );
  };
  return (
    <div className="grid gap-7">
      <PublicationHeading title={search ? "Search" : "Articles"}>
        {search
          ? "Find published writing by title or topic."
          : "Browse the Blogsy publication."}
      </PublicationHeading>
      <form
        key={retry}
        action={route}
        className="grid gap-4 rounded-lg border border-border bg-card p-4"
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
          <Field id="query" label="Search articles">
            <SearchInput
              id="query"
              name="q"
              maxLength={100}
              defaultValue={values.get("q") ?? ""}
              disabled={result?.available === false}
            />
          </Field>
          {selections.filter(({ key }) => key === "category").map(renderFilter)}
          <Button
            type="submit"
            className="self-end"
            disabled={result?.available === false}
          >
            {search ? "Search" : "Apply"}
          </Button>
        </div>
        <details open={secondary.length > 0}>
          <summary className="ds-control ds-label w-fit cursor-pointer content-center">
            More filters
            {secondary.length ? " (" + secondary.length + " active)" : ""}
          </summary>
          <div className="grid gap-4 pt-2 sm:grid-cols-3">
            {selections
              .filter(({ key }) => key !== "category")
              .map(renderFilter)}
            <Field id="sort" label="Sort by">
              <Select
                id="sort"
                name="sort"
                defaultValue={values.get("sort") ?? ""}
                disabled={result?.available === false}
              >
                <option value="">Default order</option>
                <option value="latest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="updated">Recently updated</option>
                <option value="relevance">Relevance</option>
              </Select>
            </Field>
          </div>
        </details>
      </form>
      {unavailable && result?.available && (
        <Alert tone="warning" title="Some filters are temporarily unavailable.">
          <a href={retry} className="underline">
            Reload filters
          </a>
        </Alert>
      )}
      {!result ? (
        <PublicationUnavailable route={retry} />
      ) : !result.available ? (
        <EmptyState
          title={search ? "Search is unavailable" : "Articles are unavailable"}
        >
          The publication could not load results.{" "}
          <a href={retry} className="underline">
            Try again
          </a>
        </EmptyState>
      ) : search && !active ? (
        <EmptyState title="Enter a search term">
          Try a title, subject, or topic.
        </EmptyState>
      ) : !result.items.length ? (
        <EmptyState
          title={active ? "No matching articles" : "No articles published yet"}
          action={active ? <Link href={route}>Clear filters</Link> : undefined}
        >
          {active
            ? "Try a different search or filter."
            : "New articles will appear here."}
        </EmptyState>
      ) : (
        <>
          <CardGrid items={result.items} />
          <Paging result={result} href={route} query={values} />
        </>
      )}
    </div>
  );
}
export function PublicReading({
  article,
  url,
  community,
}: {
  article: PublicArticle;
  url: string;
  community: import("react").ReactNode;
}) {
  const headings = article.headings.filter(({ text }) => text);
  return (
    <div className="mx-auto grid max-w-[var(--article-width)] gap-8">
      <article id="reading-article" className="grid min-w-0 gap-6">
        <header className="grid min-w-0 gap-4">
          {article.category && (
            <Link
              className="ds-label underline"
              href={"/categories/" + article.category.slug}
            >
              {article.category.name}
            </Link>
          )}
          <h1 className="ds-article-title break-words">{article.title}</h1>
          {article.subtitle && (
            <p className="ds-editorial-heading">{article.subtitle}</p>
          )}
          {article.excerpt && (
            <p className="ds-ui text-muted-foreground">{article.excerpt}</p>
          )}
          <p className="ds-support">By {article.author}</p>
          <ArticleMetadata
            date={date(article.publishedAt)}
            dateIso={article.publishedAt}
            minutes={article.minutes}
          />
          {date(article.updatedAt) !== date(article.publishedAt) && (
            <p className="ds-meta">
              Updated{" "}
              <time dateTime={article.updatedAt}>
                {date(article.updatedAt)}
              </time>
            </p>
          )}
          {article.series && (
            <Link
              className="ds-label underline"
              href={"/series/" + article.series.slug}
            >
              Series · {article.series.name}
            </Link>
          )}
        </header>
        {article.cover && (
          <Image
            unoptimized
            preload
            {...article.cover}
            width={1200}
            height={675}
            className="h-auto w-full rounded-lg"
          />
        )}
        <ReadingControls
          key={article.slug}
          url={url}
          showProgress={article.minutes >= 5}
        />
        {headings.length >= 3 && (
          <Contents
            initiallyOpen={false}
            items={headings.map((heading) => ({
              id: heading.id,
              label: heading.text,
            }))}
          />
        )}
        <EditorialProse>
          <div
            className="draft-prose"
            dangerouslySetInnerHTML={{ __html: article.html }}
          />
        </EditorialProse>
        {!!article.tags.length && (
          <nav aria-label="Tags" className="flex flex-wrap gap-3">
            {article.tags.map((tag) => (
              <Link
                className="ds-label underline"
                href={"/tags/" + tag.slug}
                key={tag.slug}
              >
                {tag.name}
              </Link>
            ))}
          </nav>
        )}
      </article>
      <Link
        href={"/my-library/suggestions?article=" + article.id}
        className="ds-label w-fit underline"
      >
        Send a suggestion about this article
      </Link>
      {community}
      {(article.previous || article.next) && (
        <nav
          aria-label="Series articles"
          className="flex flex-wrap justify-between gap-4 border-t border-border pt-4"
        >
          {article.previous && (
            <Link href={"/articles/" + article.previous.slug}>
              Previous · {article.previous.title}
            </Link>
          )}
          {article.next && (
            <Link href={"/articles/" + article.next.slug}>
              Next · {article.next.title}
            </Link>
          )}
        </nav>
      )}
      {!!article.items.length && (
        <section className="grid gap-4">
          <h2 className="ds-editorial-heading">Related articles</h2>
          <CardGrid items={article.items} />
        </section>
      )}
    </div>
  );
}
