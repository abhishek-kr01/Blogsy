import Link from "next/link";
import { SavedArticleRow } from "@/components/shared/community";
import { Metric } from "@/components/ui/data";
import { Alert, EmptyState, Status } from "@/components/ui/feedback";
import { articles } from "./articles";
import { CollectionLoading } from "./discovery";

export function LibraryExperience({
  saved = false,
  state,
}: {
  saved?: boolean;
  state?: string;
}) {
  const title = saved ? "Saved articles" : "Overview";
  return (
    <section className="grid min-w-0 gap-4 rounded-lg border border-border bg-card p-5 sm:p-7">
      <h2 className="ds-editorial-heading">{title}</h2>
      <p className="ds-support">
        Layout preview. Reader activity is unavailable.
      </p>
      {state === "loading" ? (
        <CollectionLoading label="Loading saved articles" />
      ) : state === "error" ? (
        <Alert tone="error" title="Could not load saved articles">
          <Link href="/my-library/saved">Try again</Link>
        </Alert>
      ) : state === "empty" ? (
        <EmptyState
          title="Nothing saved yet"
          action={<Link href="/articles">Browse articles</Link>}
        >
          Saved articles will appear here.
        </EmptyState>
      ) : (
        <>
          {!saved && (
            <Link className="w-fit" href="/my-library/saved">
              View saved articles
            </Link>
          )}
          <div>
            {articles.map((article) => (
              <SavedArticleRow
                key={article.slug}
                href={`/articles/${article.slug}`}
                title={article.title}
                detail={`${article.topic} · ${article.minutes} min read`}
              />
            ))}
            {state === "unavailable" && (
              <SavedArticleRow
                title="Article unavailable"
                detail="This illustrative saved item is no longer accessible."
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function StudioOverview({ populated }: { populated: boolean }) {
  return (
    <div className="grid min-w-0 gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-2">
          <h1 className="ds-studio-title">Overview</h1>
          <p className="ds-support">
            Studio layout preview. Publishing activity is unavailable.
          </p>
        </div>
        <Link
          className="ds-label inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-primary-foreground no-underline hover:bg-primary-hover hover:text-primary-foreground"
          href="/studio/articles/new"
        >
          New article layout
        </Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Metric
          label="Published articles"
          value={populated ? 1 : 0}
          context={
            populated ? "Illustrative count" : "Fresh workspace specimen"
          }
        />
        <Metric
          label="Drafts"
          value={populated ? 1 : 0}
          context={
            populated ? "Illustrative count" : "Fresh workspace specimen"
          }
        />
        <Metric
          label="Publication activity"
          value={null}
          context="Analytics are unavailable in this specimen"
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="grid content-start gap-3">
          <h2 className="ds-ui-heading">Recent articles</h2>
          {populated ? (
            <>
              <SavedArticleRow
                href="/studio/articles/layout-example/edit"
                title={articles[0].title}
                detail="Illustrative draft"
                action={<Status tone="warning">Draft</Status>}
              />
              <SavedArticleRow
                href="/studio/articles/layout-example/preview?version=live"
                title={articles[0].title}
                detail="Illustrative published version"
                action={<Status tone="success">Published</Status>}
              />
            </>
          ) : (
            <EmptyState title="No articles yet">
              New drafts and published articles will appear here.
            </EmptyState>
          )}
          <Link className="ds-label w-fit py-2" href="/studio/articles">
            Explore the publishing layout
          </Link>
        </section>
        <section className="grid content-start gap-3">
          <h2 className="ds-ui-heading">Needs attention</h2>
          {populated ? (
            <Alert title="Draft review">
              One illustrative draft is ready for review.
            </Alert>
          ) : (
            <EmptyState title="Nothing needs attention yet">
              Workspace alerts will appear here.
            </EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}
