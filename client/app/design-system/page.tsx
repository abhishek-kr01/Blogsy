import { notFound } from "next/navigation";

export default async function DesignSystemPage() {
  if (process.env.NODE_ENV === "development") {
    const { DesignShowcase } =
      await import("@/components/design-preview/showcase");
    const { ThemeSelect } = await import("@/components/theme");
    return (
      <>
        <header className="ds-container flex justify-end py-4">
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
