import type { ReactNode } from "react";
import { PublicFooter, PublicHeader } from "@/components/shell/public-shell";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main
        id="main"
        tabIndex={-1}
        className="ds-container grow scroll-mt-[var(--header-height)] py-10 sm:py-16"
      >
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
