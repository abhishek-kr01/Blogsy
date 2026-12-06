import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeSelect } from "@/components/theme";
import { Wordmark } from "./wordmark";

function AuthHeader({ studio = false }: { studio?: boolean }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-[var(--gutter)] py-2">
      {!studio && (
        <div className="lg:hidden">
          <Wordmark />
        </div>
      )}
      <Link
        href="/"
        className="ds-label inline-flex min-h-11 items-center gap-2 text-foreground no-underline hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
        Return to Blogsy
      </Link>
      <ThemeSelect compact />
    </header>
  );
}

export function ReaderAuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-2">
      <aside
        className="hidden flex-col justify-between gap-14 border-e border-border bg-card p-[var(--gutter)] lg:flex"
        aria-label="About Blogsy"
      >
        <div>
          <Wordmark />
        </div>
        <div className="grid max-w-lg gap-4">
          <p className="ds-article-title">
            A little curiosity goes a long way.
          </p>
          <p className="ds-ui text-muted-foreground">
            Discover thoughtful ideas, save what matters, and be part of
            meaningful conversations.
          </p>
        </div>
        <p className="ds-caption">An independent personal publication</p>
      </aside>
      <div className="flex min-w-0 flex-col">
        <AuthHeader />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto grid w-full max-w-[var(--form-width)] grow content-center gap-5 px-[var(--gutter)] py-14"
        >
          {children}
        </main>
        <footer className="flex flex-wrap justify-center gap-x-4 px-[var(--gutter)] py-3">
          <Link
            className="ds-support inline-flex min-h-11 items-center"
            href="/privacy"
          >
            Privacy policy
          </Link>
          <Link
            className="ds-support inline-flex min-h-11 items-center"
            href="/terms"
          >
            Terms of use
          </Link>
        </footer>
      </div>
    </div>
  );
}

export function StudioAuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AuthHeader studio />
      <main
        id="main"
        tabIndex={-1}
        className="ds-container grid max-w-[var(--form-width)] grow content-center gap-5 py-12"
      >
        <div>
          <Wordmark studio href="/studio/sign-in" />
        </div>
        <div className="grid gap-3 rounded-lg border border-border bg-card p-5 sm:p-8">
          {children}
        </div>
      </main>
      <footer className="ds-caption px-[var(--gutter)] py-5 text-center">
        Blogsy Studio · Restricted workspace
      </footer>
    </div>
  );
}
