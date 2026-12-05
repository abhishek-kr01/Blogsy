import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { PublicReading } from "@/components/editorial/public-publication";
import { article, origin } from "@/lib/publication";

const urlFor = (slug: string) => origin() + "/articles/" + slug;
function canonicalImage(path?: string) {
  return path && origin() ? new URL(path, origin()).href : undefined;
}
export async function generateMetadata({
  params,
}: PageProps<"/articles/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const result = await article(slug);
  const story = result?.article;
  if (!story) return { robots: { index: false, follow: false } };
  const title = story.seoTitle || story.title;
  const description = story.seoDescription || story.excerpt || story.subtitle;
  const image = canonicalImage(story.socialImage);
  const url = urlFor(story.slug);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title,
      description,
      url,
      publishedTime: story.publishedAt,
      modifiedTime: story.updatedAt,
      ...(image ? { images: [{ url: image }] } : {}),
    },
  };
}

export default async function ArticlePage({
  params,
  searchParams,
}: PageProps<"/articles/[slug]">) {
  const { slug } = await params;
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BLOGSY_PUBLIC_CONFIGURED !== "1"
  ) {
    const { articles } = await import("@/components/experience/articles");
    const specimen = articles.find((item) => item.slug === slug);
    if (!specimen) notFound();
    const { Reading } = await import("@/components/experience/reading");
    const { discussion } = await searchParams;
    return (
      <Reading
        article={specimen}
        discussion={typeof discussion === "string" ? discussion : undefined}
      />
    );
  }
  const result = await article(slug);
  if (result?.alias) permanentRedirect("/articles/" + result.canonicalSlug);
  if (!result?.article) notFound();
  const story = result.article;
  const url = urlFor(story.slug);
  const schema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: story.title,
    description: story.seoDescription || story.excerpt,
    datePublished: story.publishedAt,
    dateModified: story.updatedAt,
    author: { "@type": "Person", name: story.author },
    mainEntityOfPage: url,
    image: canonicalImage(story.socialImage),
  };
  const json = JSON.stringify(schema)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: json }}
      />
      <PublicReading article={story} url={url} />
    </>
  );
}
