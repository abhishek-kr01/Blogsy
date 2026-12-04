import { getPublicationName } from "@blogsy/server/foundation-query";
import Image from "next/image";
import { connection } from "next/server";
import { Suspense } from "react";
import blogIcon from "@/src/assets/blog_icon.png";
import { PublicationHome } from "@/components/experience/publication";

async function HomeContent({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  await connection();
  const name = getPublicationName();
  if (process.env.NODE_ENV === "development") {
    if ((await searchParams).specimen === "populated") {
      const { articles } = await import("@/components/experience/articles");
      return (
        <PublicationHome
          name={name}
          articles={articles}
          series={{
            href: "/articles/quiet-systems",
            title: "Quiet systems notes",
            description:
              "Practical notes on making software easier to operate.",
            count: 1,
          }}
        />
      );
    }
  }
  return <PublicationHome name={name} />;
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="grid min-w-0 gap-3 py-4 sm:py-8">
      <Image src={blogIcon} width={32} height={32} alt="" />
      <Suspense fallback={<p role="status">Loading Blogsy…</p>}>
        <HomeContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
