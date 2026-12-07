import { getPublicationName } from "@blogsy/server/foundation-query";
import Image from "next/image";
import { connection } from "next/server";
import type { Metadata } from "next";
import blogIcon from "@/src/assets/blog_icon.png";
import {
  PublicationAuthor,
  PublicationHome,
} from "@/components/experience/publication";
import Link from "next/link";
import {
  CardGrid,
  PublishedCard,
  PublicationUnavailable,
  TopicGrid,
} from "@/components/editorial/public-publication";
import {
  articles as published,
  getPublic,
  homepageTopics,
  publicationSettings,
  terms,
} from "@/lib/publication";
import { PublicCommunicationForm } from "@/components/experience/public-communication";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { publicMetadata } from "@/lib/public-metadata";

const publicationDescription =
  "An independent publication about building software, making sense of technology and AI, and learning throughout a career.";

const editorialInterests = [
  [
    "Technology & AI",
    "How tools change the way we work, and where they fall short.",
  ],
  [
    "Software engineering",
    "Practical lessons from building and maintaining software.",
  ],
  [
    "Careers & learning",
    "How we build skills, make decisions, and keep learning on the job.",
  ],
];

export async function generateMetadata(): Promise<Metadata> {
  const settings = await publicationSettings();
  return publicMetadata("/", {
    ...(settings?.configured && {
      title: { absolute: settings.seoTitle || settings.name },
    }),
    description:
      settings?.seoDescription ||
      settings?.description ||
      publicationDescription,
  });
}

async function HomeContent({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  await connection();
  const settings = await publicationSettings();
  const name = settings?.name ?? getPublicationName();
  if (process.env.NODE_ENV === "development") {
    if ((await searchParams).specimen === "populated") {
      const { articles } = await import("@/components/experience/articles");
      return (
        <PublicationHome
          name={name}
          articles={articles}
          series={{
            href: "/articles/quiet-systems",
            title: "Quiet systems notes",
            description:
              "Practical notes on making software easier to operate.",
            count: 1,
          }}
        />
      );
    }
  }
  const [latest, featured, topics, series, popular] = await Promise.all([
    published("?limit=7").catch(() => null),
    published("?limit=1&featured=true").catch(() => null),
    homepageTopics().catch(() => null),
    terms("series", "?limit=3").catch(() => null),
    getPublic<{ items: { slug: string; title: string }[] }>(
      "/publication/popular",
    ).catch(() => null),
  ]);
  const lead = featured?.items[0];
  const recent = (latest?.items ?? [])
    .filter((item) => item.id !== lead?.id)
    .slice(0, 6);
  return (
    <div className="grid gap-12 sm:gap-16">
      <section aria-labelledby="home-title" className="grid gap-5 pb-4 sm:pb-7">
        <p className="ds-label flex items-center gap-3">
          <Image
            src={blogIcon}
            width={32}
            height={32}
            alt=""
            className="shrink-0 dark:invert"
          />
          <span className="min-w-0 break-words">{name}</span>
        </p>
        <h1 id="home-title" className="ds-masthead max-w-[19ch]">
          Ideas worth putting into practice.
        </h1>
        <p className="ds-prose max-w-[var(--reading-width)] text-muted-foreground">
          {settings?.description || publicationDescription}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/articles"
            className={buttonVariants({ className: "no-underline" })}
          >
            Explore Articles
          </Link>
          <Link
            href="/about"
            className={buttonVariants({
              variant: "outline",
              className: "no-underline",
            })}
          >
            About Blogsy
          </Link>
        </div>
      </section>
      <section
        aria-labelledby="home-topics"
        className="grid gap-5 border-t border-border pt-7"
      >
        <h2 id="home-topics" className="ds-editorial-heading">
          Explore topics
        </h2>
        <ul className="grid gap-5 sm:grid-cols-3">
          {topics?.items.length
            ? topics.items.map(({ name, href, description }) => (
                <li key={href} className="grid content-start gap-2">
                  <Link
                    href={href}
                    className="ds-ui-heading break-words underline"
                  >
                    {name}
                  </Link>
                  {description && (
                    <p className="ds-ui break-words text-muted-foreground">
                      {description}
                    </p>
                  )}
                </li>
              ))
            : editorialInterests.map(([title, description]) => (
                <li key={title} className="grid content-start gap-2">
                  <h3 className="ds-ui-heading">{title}</h3>
                  <p className="ds-ui text-muted-foreground">{description}</p>
                </li>
              ))}
        </ul>
        <Link href="/topics" className="ds-label w-fit underline">
          Browse all topics
        </Link>
      </section>
      <div className="grid gap-8 border-t border-border pt-7">
        {lead && (
          <section aria-labelledby="home-featured" className="grid gap-4">
            <h2 id="home-featured" className="ds-editorial-heading">
              Featured article
            </h2>
            <PublishedCard story={lead} heading="h3" featured />
          </section>
        )}
        {(!lead || !latest || recent.length > 0) && (
          <section aria-labelledby="home-latest" className="grid gap-4">
            <h2 id="home-latest" className="ds-editorial-heading">
              Latest articles
            </h2>
            {!latest ? (
              <PublicationUnavailable route="/" />
            ) : recent.length ? (
              <CardGrid items={recent} heading="h3" />
            ) : (
              <EmptyState title="No articles published yet">
                The first essays will appear here. In the meantime, explore the
                topics that will shape the publication.
              </EmptyState>
            )}
          </section>
        )}
        <Link href="/articles" className="ds-label w-fit underline">
          Browse all articles
        </Link>
      </div>
      {!!series?.items.length && (
        <section className="grid gap-4">
          <h2 className="ds-editorial-heading">Series</h2>
          <TopicGrid items={series.items} />
        </section>
      )}
      {!!popular?.items.length && (
        <section className="grid gap-3">
          <h2 className="ds-editorial-heading">
            Popular over the last 30 days
          </h2>
          <ul className="grid gap-2">
            {popular.items.map(({ slug, title }) => (
              <li key={slug}>
                <Link
                  className="break-words underline"
                  href={"/articles/" + slug}
                >
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section
        aria-labelledby="home-purpose"
        className="grid max-w-[var(--reading-width)] gap-4"
      >
        <h2 id="home-purpose" className="ds-editorial-heading">
          Why Blogsy?
        </h2>
        <p className="ds-prose text-muted-foreground">
          Blogsy shares lessons from building and using technology, including
          the trade-offs that rarely make it into tutorials. It’s a place to ask
          better questions about software, AI, and careers, share what we’ve
          learned, and keep the discussion open.
        </p>
      </section>
      <div className="grid gap-8 border-t border-border pt-7 md:grid-cols-2 md:gap-12">
        <section
          aria-labelledby="home-author"
          className="grid min-w-0 content-start gap-3"
        >
          <h2 id="home-author" className="ds-editorial-heading">
            Meet the author
          </h2>
          <PublicationAuthor
            name={settings?.authorName}
            bio={settings?.authorBio}
            brief
          />
          <Link href="/about" className="ds-label w-fit underline">
            More about Blogsy
          </Link>
        </section>
        <section
          aria-labelledby="home-newsletter"
          className="grid min-w-0 content-start gap-4 rounded-lg border border-border bg-card p-5 sm:p-6"
        >
          <h2 id="home-newsletter" className="ds-editorial-heading">
            Newsletter
          </h2>
          <p className="ds-ui text-muted-foreground">
            Receive selected essays and publication updates when the author
            sends an issue.
          </p>
          {settings || latest?.available ? (
            <PublicCommunicationForm />
          ) : (
            <p className="ds-support">
              Subscriptions are temporarily unavailable.{" "}
              <Link href="/newsletter" className="underline">
                Newsletter information
              </Link>
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

export default async function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="grid min-w-0">{await HomeContent({ searchParams })}</div>
  );
}
