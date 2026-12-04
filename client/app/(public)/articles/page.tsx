import { Discovery } from "@/components/experience/discovery";

export default async function Articles({
  searchParams,
}: PageProps<"/articles">) {
  if (process.env.NODE_ENV === "development") {
    const { articles } = await import("@/components/experience/articles");
    return <Discovery articles={articles} query={await searchParams} />;
  }
  return <Discovery />;
}
