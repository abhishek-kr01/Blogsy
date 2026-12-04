import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LibraryShell } from "@/components/shell/library-shell";
import { EmptyState } from "@/components/ui/feedback";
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
      <EmptyState title="Your library is empty">
        Saved articles and other reader activity will appear here when those
        features are available.
      </EmptyState>
    </LibraryShell>
  );
}
