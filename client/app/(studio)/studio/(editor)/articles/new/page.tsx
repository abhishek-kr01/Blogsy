import { notFound } from "next/navigation";

export default async function NewArticle() {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BLOGSY_ADMIN_ENABLED !== "1"
  ) {
    const { EditorShell } = await import("@/components/shell/editor-shell");
    return <EditorShell mode="new" />;
  }
  notFound();
}
