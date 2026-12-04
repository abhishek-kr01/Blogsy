import { connection } from "next/server";
import type { ReactNode } from "react";
import { ReaderAuthShell } from "@/components/shell/auth-shell";

export default async function ReaderAuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  await connection();
  return <ReaderAuthShell>{children}</ReaderAuthShell>;
}
