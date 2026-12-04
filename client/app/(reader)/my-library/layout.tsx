import type { ReactNode } from "react";

export default async function LibraryLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (process.env.NODE_ENV === "development" && !process.env.MONGODB_URI) {
    const { LibraryShell } = await import("@/components/shell/library-shell");
    return <LibraryShell>{children}</LibraryShell>;
  }
  return children;
}
