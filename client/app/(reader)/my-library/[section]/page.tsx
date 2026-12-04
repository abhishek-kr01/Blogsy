import { notFound } from "next/navigation";
import { libraryDestinations } from "@/components/shell/library-destinations";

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
  notFound();
}
