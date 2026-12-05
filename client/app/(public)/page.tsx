import { getPublicationName } from "@blogsy/server/foundation-query";
import Image from "next/image";
import { connection } from "next/server";
import type { Metadata } from "next";
import blogIcon from "@/src/assets/blog_icon.png";
import { PublicationHome } from "@/components/experience/publication";
import Link from "next/link";
import { PublicationHeading } from "@/components/experience/publication";
import {
  CardGrid,
  PublishedCard,
  PublicationUnavailable,
  TopicGrid,
} from "@/components/editorial/public-publication";
import {
  articles as published,
  getPublic,
  publicationSettings,
  terms,
} from "@/lib/publication";
import { PublicCommunicationForm } from "@/components/experience/public-communication";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await publicationSettings();
  return settings?.configured
    ? {
        title: { absolute: settings.seoTitle || settings.name },
        description:
          settings.seoDescription || settings.description || undefined,
      }
    : {};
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
  const result = await Promise.all([
    published("?limit=7"),
    published("?limit=1&featured=true"),
    terms("categories", "?limit=6"),
    terms("series", "?limit=3"),
  ]).catch(() => null);
  if (!result) return <PublicationUnavailable route="/" />;
  const [latest, featured, topics, series] = result;
  const popular = await getPublic<{
    items: { slug: string; title: string; views: number }[];
  }>("/publication/popular").catch(() => null);
  if (!latest?.items.length)
    return (
      <PublicationHome
        name={name}
        description={settings?.description}
        newsletterAvailable={!!latest?.available}
      />
    );
  const lead = featured?.items[0];
  const recent = latest.items
    .filter((item) => item.id !== lead?.id)
    .slice(0, 6);
  return (
    <div className="grid gap-10 sm:gap-14">
      <PublicationHeading title={name}>
        {settings?.description ||
          "A thoughtful space for technology, artificial intelligence, careers, and ideas worth exploring."}
      </PublicationHeading>
      {lead && <PublishedCard story={lead} featured />}
      {!!recent.length && (
        <section className="grid gap-4">
          <h2 className="ds-editorial-heading">Latest articles</h2>
          <CardGrid items={recent} />
          <Link href="/articles" className="underline">
            Browse all articles
          </Link>
        </section>
      )}
      {!!topics?.items.length && (
        <section className="grid gap-4">
          <h2 className="ds-editorial-heading">Explore topics</h2>
          <TopicGrid items={topics.items} />
        </section>
      )}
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
      <section className="grid gap-3">
        <h2 className="ds-editorial-heading">Newsletter</h2>
        <PublicCommunicationForm />
      </section>
    </div>
  );
}

export default async function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="grid min-w-0 gap-3 py-4 sm:py-8">
      <Image src={blogIcon} width={32} height={32} alt="" />
      {await HomeContent({ searchParams })}
    </div>
  );
}
