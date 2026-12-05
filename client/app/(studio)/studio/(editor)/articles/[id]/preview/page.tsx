import { notFound } from "next/navigation";
import {
  PrivatePreview,
  type PreviewDraft,
} from "@/components/editorial/private-preview";
import { currentOwner, ownerQuery } from "@/lib/current-owner";
import { PreviewShell } from "@/components/shell/preview-shell";
import { Alert } from "@/components/ui/feedback";

export const metadata = {
  title: "Private article preview",
  robots: { index: false, follow: false },
};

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
    const { articles } = await import("@/components/experience/articles");
    const { EditorialProse } = await import("@/components/editorial/reading");
    const live = (await searchParams).version === "live";
    const article = articles[0];
    return (
      <PreviewShell
        editorHref="/studio/articles/layout-example/edit"
        versionLabel={
          live ? "Illustrative published version" : "Illustrative draft"
        }
        tone={live ? "success" : "warning"}
      >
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
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id) || !(await currentOwner())) notFound();
  const { revision } = await searchParams;
  if (
    revision !== undefined &&
    (typeof revision !== "string" || !/^[a-f0-9]{24}$/.test(revision))
  )
    notFound();
  const preview = await ownerQuery<PreviewDraft>(
    "articles/" + id + (revision ? "/revisions/" + revision : "/preview"),
  );
  if (!preview) {
    if (revision) notFound();
    const draft = await ownerQuery<{ draftVersion: number }>("articles/" + id);
    if (!draft) notFound();
    return (
      <PreviewShell
        editorHref={"/studio/articles/" + id + "/edit"}
        versionLabel={"Saved draft · Version " + draft.draftVersion}
      >
        <Alert
          tone="error"
          title="Preview unavailable"
          children="A saved image or draft could not be loaded. Return to the editor to review it."
        />
      </PreviewShell>
    );
  }
  return <PrivatePreview draft={preview} />;
}
