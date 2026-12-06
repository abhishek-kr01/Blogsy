import { connection } from "next/server";
import type { ReactNode } from "react";
import { StudioAuthShell } from "@/components/shell/auth-shell";

export default async function StudioIdentityLayout({
  children,
}: {
  children: ReactNode;
}) {
  await connection();
  return <StudioAuthShell>{children}</StudioAuthShell>;
}
