import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { currentOwner } from "@/lib/current-owner";
import { EditorialCounts } from "@/components/editorial/article-management";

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
      <section className="grid gap-3 rounded-lg border border-border bg-card p-5">
        <h2 className="ds-ui-heading">Publication workspace</h2>
        <EditorialCounts />
        <p className="ds-support">
          Write and organize private drafts. Public publishing is unavailable.
        </p>
        <Link
          href="/studio/articles"
          prefetch={false}
          className="ds-label w-fit underline"
        >
          Manage articles
        </Link>
        <Link
          href="/studio/settings/security"
          prefetch={false}
          className="ds-label w-fit underline"
        >
          Owner account and security
        </Link>
      </section>
    </div>
  );
}
