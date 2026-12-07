import {
  TopicDetail,
  topicMetadata,
} from "@/components/experience/live-topics";
export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/categories/[slug]">) {
  return topicMetadata(
    "categories",
    (await params).slug,
    (await searchParams).page,
  );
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
