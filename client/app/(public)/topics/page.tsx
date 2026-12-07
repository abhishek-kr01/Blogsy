import { TopicsIndex } from "@/components/experience/live-topics";
import { hasCollectionVariant, publicMetadata } from "@/lib/public-metadata";

export async function generateMetadata({ searchParams }: PageProps<"/topics">) {
  return publicMetadata(
    "/topics",
    {
      title: "Topics",
      description: "Browse Blogsy’s published writing by category or tag.",
    },
    !hasCollectionVariant(await searchParams, ["categoryPage", "tagPage"]),
  );
}

export default async function Topics({ searchParams }: PageProps<"/topics">) {
  return <TopicsIndex query={await searchParams} />;
}
