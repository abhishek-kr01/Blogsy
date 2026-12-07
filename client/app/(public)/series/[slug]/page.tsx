import {
  TopicDetail,
  topicMetadata,
} from "@/components/experience/live-topics";
export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/series/[slug]">) {
  return topicMetadata(
    "series",
    (await params).slug,
    (await searchParams).page,
  );
}
export default async function Page({
  params,
  searchParams,
}: PageProps<"/series/[slug]">) {
  return (
    <TopicDetail
      kind="series"
      slug={(await params).slug}
      page={(await searchParams).page}
    />
  );
}
