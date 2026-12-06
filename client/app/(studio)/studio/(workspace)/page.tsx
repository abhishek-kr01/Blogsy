import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentOwner } from "@/lib/current-owner";
import { StudioSummary } from "@/components/admin/operations";

export const metadata: Metadata = { title: "Blogsy Studio" };

export default async function Studio({ searchParams }: PageProps<"/studio">) {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BLOGSY_ADMIN_ENABLED !== "1"
  ) {
    const { StudioOverview } =
      await import("@/components/experience/workspaces");
    return (
      <StudioOverview
        populated={(await searchParams).specimen === "populated"}
      />
    );
  }
  const owner = await currentOwner();
  if (!owner) notFound();
  return (
    <div className="grid max-w-3xl gap-6">
      <header>
        <h1 className="ds-studio-title">Studio overview</h1>
        <p className="ds-support mt-2">Signed in as {owner.displayName}.</p>
      </header>
      <StudioSummary />
    </div>
  );
}
