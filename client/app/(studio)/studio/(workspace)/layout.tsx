import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { StudioShell } from "@/components/shell/studio-shell";
import { currentOwner } from "@/lib/current-owner";

export default async function StudioLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BLOGSY_ADMIN_ENABLED !== "1"
  )
    return <StudioShell>{children}</StudioShell>;
  const owner = await currentOwner();
  if (!owner) notFound();
  return <StudioShell owner={owner.displayName}>{children}</StudioShell>;
}
