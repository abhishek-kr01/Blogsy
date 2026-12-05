import { notFound, redirect } from "next/navigation";
import { libraryDestinations } from "@/components/shell/library-destinations";
import { LibraryShell } from "@/components/shell/library-shell";
import {
  ReaderLibrary,
  ReaderNotifications,
} from "@/components/experience/reader-library";
import { Suggestions } from "@/components/experience/feedback";
import { currentReader } from "@/lib/current-reader";

export const metadata = {
  title: "My Library",
  robots: { index: false, follow: false },
};

export default async function LibrarySection({
  params,
  searchParams,
}: PageProps<"/my-library/[section]">) {
  if (process.env.NODE_ENV === "development" && !process.env.MONGODB_URI) {
    const { section } = await params;
    const destination = libraryDestinations.find(
      (item) => item.section === section,
    );
    if (!destination) notFound();
    if (section === "saved") {
      const { LibraryExperience } =
        await import("@/components/experience/workspaces");
      const { specimen } = await searchParams;
      return (
        <LibraryExperience
          saved
          state={typeof specimen === "string" ? specimen : undefined}
        />
      );
    }

    return (
      <section className="grid gap-2 rounded-lg border border-border bg-card p-5 sm:p-7">
        <h2 className="ds-editorial-heading">{destination.label}</h2>
        <p className="ds-support">
          Layout preview. Reader activity is unavailable.
        </p>
      </section>
    );
  }
  const { section } = await params;
  const destination = libraryDestinations.find(
    (item) => item.section === section,
  );
  if (!destination) notFound();
  const account = await currentReader();
  const { item, article } = await searchParams;
  const id = (value: unknown) =>
    typeof value === "string" && /^[a-f\d]{24}$/.test(value)
      ? value
      : undefined;
  if (!account)
    redirect(
      "/sign-in?returnTo=" + encodeURIComponent("/my-library/" + section),
    );
  return (
    <LibraryShell account={account}>
      {section === "notifications" ? (
        <ReaderNotifications />
      ) : section === "saved" ||
        section === "liked" ||
        section === "history" ||
        section === "discussions" ? (
        <ReaderLibrary section={section} label={destination.label} />
      ) : (
        <Suggestions item={id(item)} articleId={id(article)} />
      )}
    </LibraryShell>
  );
}
