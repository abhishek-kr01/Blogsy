import { articles, terms } from "@/lib/publication";
import { PublicDiscovery } from "@/components/editorial/public-publication";
import { Discovery } from "./discovery";

export async function LiveDiscovery({
  query,
  search = false,
}: {
  query: Record<string, string | string[] | undefined>;
  search?: boolean;
}) {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BLOGSY_PUBLIC_CONFIGURED !== "1"
  ) {
    const { articles: specimens } = await import("./articles");
    return <Discovery query={query} search={search} articles={specimens} />;
  }
  const values = new URLSearchParams();
  for (const key of ["q", "category", "tag", "series", "sort", "page"]) {
    const value = query[key];
    if (typeof value !== "string" || !value.trim()) continue;
    if (
      key === "page" &&
      !/^(?:[1-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|250)$/.test(value)
    )
      continue;
    if (
      key === "sort" &&
      !["latest", "oldest", "updated", "relevance"].includes(value)
    )
      continue;
    if (
      ["category", "tag", "series"].includes(key) &&
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
    )
      continue;
    values.set(key, value.trim().slice(0, 100));
  }
  const [result, categories, tags, series] = await Promise.all([
    articles("?" + values).catch(() => null),
    terms("categories", "?limit=50").catch(() => null),
    terms("tags", "?limit=50").catch(() => null),
    terms("series", "?limit=50").catch(() => null),
  ]);
  return (
    <PublicDiscovery
      result={result}
      values={values}
      search={search}
      selections={[
        {
          label: "Category",
          key: "category",
          options: categories?.items ?? null,
        },
        { label: "Tag", key: "tag", options: tags?.items ?? null },
        { label: "Series", key: "series", options: series?.items ?? null },
      ]}
    />
  );
}
