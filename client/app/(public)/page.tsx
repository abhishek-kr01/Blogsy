import { getPublicationName } from "@blogsy/server/foundation-query";
import Image from "next/image";
import { connection } from "next/server";
import { Suspense } from "react";
import blogIcon from "@/src/assets/blog_icon.png";

async function PublicationHeading() {
  await connection();
  return <h1 className="font-serif text-4xl">{getPublicationName()}</h1>;
}

export default function Home() {
  return (
    <>
      <Image src={blogIcon} width={32} height={32} alt="" />
      <Suspense fallback={<p role="status">Loading Blogsy…</p>}>
        <PublicationHeading />
      </Suspense>
    </>
  );
}
