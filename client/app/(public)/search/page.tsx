import { Discovery } from "@/components/experience/discovery";

export default async function Search({ searchParams }: PageProps<"/search">) {
  if (process.env.NODE_ENV === "development") {
    const { articles } = await import("@/components/experience/articles");
    return <Discovery search articles={articles} query={await searchParams} />;
  }
  return <Discovery search />;
}
