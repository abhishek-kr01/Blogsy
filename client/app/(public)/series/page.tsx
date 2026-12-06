import { TopicsIndex } from "@/components/experience/live-topics";
export default async function Series({ searchParams }: PageProps<"/series">) {
  return <TopicsIndex query={await searchParams} seriesOnly />;
}
