import { notFound } from "next/navigation";

export default async function ArticlePage({
  params,
  searchParams,
}: PageProps<"/articles/[slug]">) {
  if (process.env.NODE_ENV === "development") {
    const { slug } = await params;
    const { articles } = await import("@/components/experience/articles");
    const article = articles.find((item) => item.slug === slug);
    if (!article) notFound();
    const { Reading } = await import("@/components/experience/reading");
    const { discussion } = await searchParams;
    return (
      <Reading
        article={article}
        discussion={typeof discussion === "string" ? discussion : undefined}
      />
    );
  }
  notFound();
}
