import { getPublicationName } from "@blogsy/server/foundation-query";
import Image from "next/image";
import { connection } from "next/server";
import { Suspense } from "react";
import blogIcon from "@/src/assets/blog_icon.png";

async function PublicationHeading() {
  await connection();
  return <h1 className="ds-masthead">{getPublicationName()}</h1>;
}

export default function Home() {
  return (
    <div className="grid max-w-[var(--reading-width)] gap-4 py-4 sm:py-10">
      <Image src={blogIcon} width={32} height={32} alt="" />
      <Suspense fallback={<p role="status">Loading Blogsy…</p>}>
        <PublicationHeading />
      </Suspense>
      <p className="ds-prose text-muted-foreground">
        A thoughtful space for technology, artificial intelligence, careers, and
        ideas worth exploring.
      </p>
    </div>
  );
}
