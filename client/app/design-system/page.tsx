import { notFound } from "next/navigation";
import Link from "next/link";

export default async function DesignSystemPage() {
  if (process.env.NODE_ENV === "development") {
    const { DesignShowcase } =
      await import("@/components/design-preview/showcase");
    const { ThemeSelect } = await import("@/components/theme");
    return (
      <>
        <header className="ds-container flex flex-wrap items-center justify-between gap-2 py-4">
          <Link href="/design-system/experience">Experience specimens</Link>
          <ThemeSelect />
        </header>
        <main id="main" tabIndex={-1} className="py-8">
          <DesignShowcase />
        </main>
      </>
    );
  }
  notFound();
}
