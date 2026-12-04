import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeSelect } from "@/components/theme";
import { Status } from "@/components/ui/feedback";

export function PreviewShell({
  children,
  live = false,
}: {
  children: ReactNode;
  live?: boolean;
}) {
  return (
    <>
      <header className="border-b border-border bg-card">
        <div className="ds-container flex min-h-[var(--studio-topbar-height)] flex-wrap items-center justify-between gap-2 py-2 [--layout-width:var(--article-width)]">
          <Link
            href="/studio/articles/layout-example/edit"
            className="ds-label inline-flex min-h-11 items-center gap-2 text-foreground no-underline hover:underline"
          >
            <ArrowLeft aria-hidden="true" className="size-4 shrink-0" /> Return
            to editor
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Status tone="neutral">Private preview</Status>
            <Status tone={live ? "success" : "warning"}>
              {live ? "Illustrative published version" : "Illustrative draft"}
            </Status>
            <ThemeSelect compact />
          </div>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="ds-container py-10 [--layout-width:var(--article-width)] sm:py-16"
      >
        <div className="mx-auto max-w-[var(--reading-width)]">{children}</div>
      </main>
    </>
  );
}
