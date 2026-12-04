import { notFound } from "next/navigation";

export default async function DesignSystemPage() {
  if (process.env.NODE_ENV === "development") {
    const { DesignShowcase } =
      await import("@/components/design-preview/showcase");
    return <DesignShowcase />;
  }
  notFound();
}
