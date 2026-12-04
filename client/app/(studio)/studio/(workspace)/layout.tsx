import { notFound } from "next/navigation";
import type { ReactNode } from "react";

export default async function StudioLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (process.env.NODE_ENV === "development") {
    const { StudioShell } = await import("@/components/shell/studio-shell");
    return <StudioShell>{children}</StudioShell>;
  }
  notFound();
}
