import Link from "next/link";
import { notFound } from "next/navigation";

export default async function ExperiencePage() {
  if (process.env.NODE_ENV === "development") {
    const { ExperienceSpecimens } =
      await import("@/components/experience/specimens");
    return (
      <main id="main" tabIndex={-1} className="ds-container grid gap-6 py-12">
        <Link href="/design-system" className="w-fit">
          Design system
        </Link>
        <ExperienceSpecimens />
      </main>
    );
  }
  notFound();
}
