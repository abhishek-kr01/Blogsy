import { notFound } from "next/navigation";

export default async function PreviewArticle({
  params,
  searchParams,
}: PageProps<"/studio/articles/[id]/preview">) {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BLOGSY_ADMIN_ENABLED !== "1"
  ) {
    const { id } = await params;
    if (id !== "layout-example") notFound();
    const { PreviewShell } = await import("@/components/shell/preview-shell");
    const { articles } = await import("@/components/experience/articles");
    const { EditorialProse } = await import("@/components/editorial/reading");
    const live = (await searchParams).version === "live";
    const article = articles[0];
    return (
      <PreviewShell live={live}>
        <div className="grid gap-4">
          <h1 className="ds-article-title">Article preview</h1>
          <EditorialProse>
            <h2 className="ds-editorial-heading">{article.title}</h2>
            <p>
              {live
                ? "Build software that is easier to operate when dependencies slow down."
                : article.excerpt}
            </p>
            <p>
              This is illustrative preview content. No saved draft or live
              article has been loaded.
            </p>
          </EditorialProse>
          <a
            className="ds-label w-fit"
            href={
              live ? "/studio/articles/layout-example/preview" : "?version=live"
            }
          >
            {live ? "Show draft specimen" : "Show published-version specimen"}
          </a>
        </div>
      </PreviewShell>
    );
  }
  notFound();
}
