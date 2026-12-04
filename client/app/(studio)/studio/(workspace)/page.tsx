import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Blogsy Studio" };

export default async function Studio({ searchParams }: PageProps<"/studio">) {
  if (process.env.NODE_ENV === "development") {
    const { StudioOverview } =
      await import("@/components/experience/workspaces");
    return (
      <StudioOverview
        populated={(await searchParams).specimen === "populated"}
      />
    );
  }
  notFound();
}
