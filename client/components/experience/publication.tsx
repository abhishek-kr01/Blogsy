import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArticleCard,
  ArticleMetadata,
  SeriesCard,
  TopicLink,
} from "@/components/editorial/article-card";
import { Identity } from "@/components/shared/community";
import { EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/fields";
import type { ArticleSummary } from "./articles";
import { PublicCommunicationForm } from "./public-communication";

export function PublicationHeading({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid max-w-[var(--reading-width)] gap-3">
      <h1 className="ds-masthead">{title}</h1>
      <p className="ds-prose text-muted-foreground">{children}</p>
    </div>
  );
}

export function PublicationAuthor({
  name,
  bio,
  brief = false,
}: {
  name?: string;
  bio?: string;
  brief?: boolean;
}) {
  return (
    <>
      {name && <p className="ds-ui-heading break-words">{name}</p>}
      {(bio || !name) && (
        <p
          className={`ds-ui whitespace-pre-wrap break-words text-muted-foreground${brief ? " line-clamp-4" : ""}`}
        >
          {bio || "Blogsy is written and edited by one author."}
        </p>
      )}
    </>
  );
}

export function StoryCard({
  article,
  featured = false,
}: {
  article: ArticleSummary;
  featured?: boolean;
}) {
  return (
    <ArticleCard
      href={`/articles/${article.slug}`}
      title={article.title}
      excerpt={article.excerpt}
      topic={article.topic}
      cover={article.cover && { src: article.cover, alt: "" }}
      variant={featured ? "featured" : "standard"}
      heading={featured ? "h2" : "h3"}
      metadata={
        <ArticleMetadata
          date={article.date}
          dateIso={article.dateIso}
          minutes={article.minutes}
        />
      }
    />
  );
}

export function PublicationHome({
  name,
  description,
  articles = [],
  series,
  newsletterAvailable = false,
}: {
  name: string;
  description?: string;
  articles?: readonly ArticleSummary[];
  series?: { href: string; title: string; description: string; count: number };
  newsletterAvailable?: boolean;
}) {
  const [featured, ...latest] = articles;
  return (
    <div className="grid gap-10 sm:gap-14">
      <PublicationHeading title={name}>
        {description ||
          "A thoughtful space for technology, artificial intelligence, careers, and ideas worth exploring."}
      </PublicationHeading>
      {featured ? (
        <>
          <section aria-label="Featured article">
            <StoryCard article={featured} featured />
          </section>
          {latest.length > 0 && (
            <section className="grid gap-4">
              <h2 className="ds-editorial-heading">Latest articles</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {latest.map((article) => (
                  <StoryCard key={article.slug} article={article} />
                ))}
              </div>
            </section>
          )}
          <section className="grid gap-4">
            <h2 className="ds-editorial-heading">Explore topics</h2>
            <div className="flex flex-wrap gap-2">
              {[...new Set(articles.map(({ topic }) => topic))].map((topic) => (
                <TopicLink
                  key={topic}
                  href={`/articles?topic=${encodeURIComponent(topic)}`}
                >
                  {topic}
                </TopicLink>
              ))}
            </div>
          </section>
          {series && (
            <section className="grid gap-4">
              <h2 className="ds-editorial-heading">Series</h2>
              <SeriesCard {...series} />
            </section>
          )}
        </>
      ) : (
        <section className="grid max-w-[var(--reading-width)] gap-4">
          <h2 className="ds-editorial-heading">Latest articles</h2>
          <EmptyState title="No articles published yet">
            New writing will appear here when it is published.
          </EmptyState>
        </section>
      )}
      <div className="grid gap-7 border-t border-border pt-7 sm:grid-cols-2">
        <section className="grid content-start gap-3">
          <h2 className="ds-editorial-heading">About the publication</h2>
          <Identity
            name="Abhishek Kumar"
            initials="AK"
            detail="Author of Blogsy"
          />
          <p className="ds-support">
            An independent personal publication about software, learning, and
            craft.
          </p>
        </section>
        <section className="grid content-start gap-3 rounded-lg border border-border bg-card p-5">
          <h2 className="ds-editorial-heading">Stay curious</h2>
          {newsletterAvailable ? (
            <PublicCommunicationForm />
          ) : (
            <>
              <p className="ds-support">
                Newsletter subscriptions are unavailable for now.
              </p>
              <Field id="newsletter-preview-email" label="Email address">
                <Input id="newsletter-preview-email" type="email" disabled />
              </Field>
              <div className="flex flex-wrap items-center gap-3">
                <Button disabled>Subscribe</Button>
                <Link className="ds-label w-fit" href="/newsletter">
                  Newsletter information
                </Link>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
