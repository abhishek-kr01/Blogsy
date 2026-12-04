import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "My Library" };

export default async function MyLibrary({
  searchParams,
}: PageProps<"/my-library">) {
  if (process.env.NODE_ENV === "development") {
    const { LibraryExperience } =
      await import("@/components/experience/workspaces");
    const { specimen } = await searchParams;
    return (
      <LibraryExperience
        state={typeof specimen === "string" ? specimen : undefined}
      />
    );
  }
  notFound();
}
