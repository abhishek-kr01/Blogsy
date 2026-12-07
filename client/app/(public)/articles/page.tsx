import { LiveDiscovery } from "@/components/experience/live-discovery";
import { hasCollectionVariant, publicMetadata } from "@/lib/public-metadata";

export async function generateMetadata({
  searchParams,
}: PageProps<"/articles">) {
  const variant = hasCollectionVariant(
    await searchParams,
    ["page"],
    ["q", "category", "tag", "series", "sort"],
  );
  return publicMetadata(
    "/articles",
    {
      title: "Articles",
      description: "Explore published articles from Blogsy.",
    },
    !variant,
  );
}

export default async function Articles({
  searchParams,
}: PageProps<"/articles">) {
  return <LiveDiscovery query={await searchParams} />;
}
