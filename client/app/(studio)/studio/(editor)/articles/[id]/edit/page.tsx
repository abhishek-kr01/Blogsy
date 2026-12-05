import { notFound } from "next/navigation";
import { EditDraft } from "@/components/editorial/draft-editor";
import { currentOwner } from "@/lib/current-owner";

export default async function EditArticle({
  params,
  searchParams,
}: PageProps<"/studio/articles/[id]/edit">) {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BLOGSY_ADMIN_ENABLED !== "1"
  ) {
    const { id } = await params;
    if (id !== "layout-example") notFound();
    const { EditorShell } = await import("@/components/shell/editor-shell");
    const { EditorialProse } = await import("@/components/editorial/reading");
    const { articles } = await import("@/components/experience/articles");
    const { specimen } = await searchParams;
    return (
      <EditorShell
        mode="edit"
        published={specimen === "published"}
        saveState={
          specimen === "saving"
            ? "saving"
            : specimen === "saved"
              ? "saved"
              : "unsaved"
        }
      >
        <EditorialProse>
          <h2 className="ds-editorial-heading">{articles[0].title}</h2>
          <p>{articles[0].excerpt}</p>
        </EditorialProse>
      </EditorShell>
    );
  }
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id) || !(await currentOwner())) notFound();
  return <EditDraft key={id} id={id} />;
}
