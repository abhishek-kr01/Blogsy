import { LiveDiscovery } from "@/components/experience/live-discovery";

export default async function Articles({
  searchParams,
}: PageProps<"/articles">) {
  return <LiveDiscovery query={await searchParams} />;
}
