import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { PublicReading } from "@/components/editorial/public-publication";
import { article, getPublic, origin } from "@/lib/publication";
import type { DiscussionPage } from "@blogsy/shared";
import { ArticleCommunity } from "@/components/editorial/article-community";
import { ArticleView } from "@/components/editorial/article-view";
import { publicationSettings } from "@/lib/publication";
import { publicMetadata } from "@/lib/public-metadata";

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
  const settings = await publicationSettings();
  const title = story.seoTitle || story.title || settings?.seoTitle;
  const description =
    story.seoDescription ||
    story.excerpt ||
    story.subtitle ||
    settings?.seoDescription;
  const image = canonicalImage(story.socialImage);
  const url = urlFor(story.slug);
  return publicMetadata("/articles/" + story.slug, {
    title,
    description,
    openGraph: {
      type: "article",
      title,
      description,
      url,
      publishedTime: story.publishedAt,
      modifiedTime: story.updatedAt,
      ...(image ? { images: [{ url: image }] } : {}),
    },
  });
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
  const query = await searchParams;
  if (result?.alias) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string") params.append(key, value);
      else for (const item of value ?? []) params.append(key, item);
    }
    const suffix = params.size ? "?" + params.toString() : "";
    permanentRedirect("/articles/" + result.canonicalSlug + suffix);
  }
  if (!result?.article) notFound();
  const story = result.article;
  const url = urlFor(story.slug);
  const { comment } = query;
  const focus =
    typeof comment === "string" && /^[a-f0-9]{24}$/i.test(comment)
      ? comment
      : "";
  const discussion = await getPublic<DiscussionPage>(
    "/articles/" + story.id + "/comments" + (focus ? "?focus=" + focus : ""),
  ).catch(() => null);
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
      <ArticleView key={story.id} id={story.id} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: json }}
      />
      <PublicReading
        article={story}
        url={url}
        community={
          <ArticleCommunity
            key={story.id + focus}
            id={story.id}
            slug={story.slug}
            initial={discussion}
          />
        }
      />
    </>
  );
}
