import { LiveDiscovery } from "@/components/experience/live-discovery";

export default async function Search({ searchParams }: PageProps<"/search">) {
  return <LiveDiscovery query={await searchParams} search />;
}
