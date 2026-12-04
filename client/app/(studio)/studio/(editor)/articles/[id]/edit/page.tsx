import { notFound } from "next/navigation";

export default async function EditArticle({
  params,
}: PageProps<"/studio/articles/[id]/edit">) {
  if (process.env.NODE_ENV === "development") {
    const { id } = await params;
    if (id !== "layout-example") notFound();
    const { EditorShell } = await import("@/components/shell/editor-shell");
    return <EditorShell mode="edit" />;
  }
  notFound();
}
