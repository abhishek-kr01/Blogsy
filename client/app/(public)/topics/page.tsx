import { TopicsIndex } from "@/components/experience/live-topics";
export default async function Topics({ searchParams }: PageProps<"/topics">) {
  return <TopicsIndex query={await searchParams} />;
}
