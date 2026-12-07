import {
  TopicDetail,
  topicMetadata,
} from "@/components/experience/live-topics";
export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/tags/[slug]">) {
  return topicMetadata("tags", (await params).slug, (await searchParams).page);
}
export default async function Page({
  params,
  searchParams,
}: PageProps<"/tags/[slug]">) {
  return (
    <TopicDetail
      kind="tags"
      slug={(await params).slug}
      page={(await searchParams).page}
    />
  );
}
