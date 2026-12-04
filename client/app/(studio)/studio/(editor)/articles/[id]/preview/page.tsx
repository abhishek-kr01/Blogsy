import { notFound } from "next/navigation";

export default async function PreviewArticle({
  params,
}: PageProps<"/studio/articles/[id]/preview">) {
  if (process.env.NODE_ENV === "development") {
    const { id } = await params;
    if (id !== "layout-example") notFound();
    const { PreviewShell } = await import("@/components/shell/preview-shell");
    return (
      <PreviewShell>
        <h1 className="ds-article-title">Article preview</h1>
        <p className="ds-prose mt-4">
          No draft is loaded in this layout preview.
        </p>
      </PreviewShell>
    );
  }
  notFound();
}
