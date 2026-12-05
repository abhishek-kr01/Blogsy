import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LibraryShell } from "@/components/shell/library-shell";
import Link from "next/link";
import { currentReader } from "@/lib/current-reader";

export const metadata: Metadata = {
  title: "My Library",
  robots: { index: false, follow: false },
};

export default async function MyLibrary({
  searchParams,
}: PageProps<"/my-library">) {
  if (process.env.NODE_ENV === "development" && !process.env.MONGODB_URI) {
    const { LibraryExperience } =
      await import("@/components/experience/workspaces");
    const { specimen } = await searchParams;
    return (
      <LibraryExperience
        state={typeof specimen === "string" ? specimen : undefined}
      />
    );
  }
  const account = await currentReader();
  if (!account) redirect("/sign-in?returnTo=%2Fmy-library");
  return (
    <LibraryShell account={account}>
      <section className="grid gap-3 rounded-lg border border-border bg-card p-5">
        <h2 className="ds-editorial-heading">Your reading space</h2>
        <p className="ds-support">
          Return to something you saved or continue an article from your private
          reading history.
        </p>
        <div className="flex flex-wrap gap-4">
          <Link className="ds-label underline" href="/my-library/saved">
            Saved articles
          </Link>
          <Link className="ds-label underline" href="/my-library/history">
            Continue reading
          </Link>
          <Link className="ds-label underline" href="/articles">
            Browse articles
          </Link>
        </div>
      </section>
    </LibraryShell>
  );
}
