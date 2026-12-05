import { notFound } from "next/navigation";
import { RevisionHistory } from "@/components/editorial/advanced-workspaces";

export const metadata = {
  title: "Revision history",
  robots: { index: false, follow: false },
};

export default async function ArticleRevisions({
  params,
}: PageProps<"/studio/articles/[id]/revisions">) {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id)) notFound();
  return <RevisionHistory id={id} />;
}
