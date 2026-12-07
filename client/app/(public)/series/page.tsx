import { TopicsIndex } from "@/components/experience/live-topics";
import { hasCollectionVariant, publicMetadata } from "@/lib/public-metadata";

export async function generateMetadata({ searchParams }: PageProps<"/series">) {
  return publicMetadata(
    "/series",
    {
      title: "Series",
      description: "Explore Blogsy’s article collections in reading order.",
    },
    !hasCollectionVariant(await searchParams, ["page"]),
  );
}

export default async function Series({ searchParams }: PageProps<"/series">) {
  return <TopicsIndex query={await searchParams} seriesOnly />;
}
