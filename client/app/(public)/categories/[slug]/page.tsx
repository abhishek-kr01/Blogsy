import {
  TopicDetail,
  topicMetadata,
} from "@/components/experience/live-topics";
export async function generateMetadata({
  params,
}: PageProps<"/categories/[slug]">) {
  return topicMetadata("categories", (await params).slug);
}
export default async function Page({
  params,
  searchParams,
}: PageProps<"/categories/[slug]">) {
  return (
    <TopicDetail
      kind="categories"
      slug={(await params).slug}
      page={(await searchParams).page}
    />
  );
}
