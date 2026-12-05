import type { ReactNode } from "react";
import type { ReaderAccount } from "@blogsy/shared";
import { AccountControls } from "./account-controls";
import { libraryDestinations } from "./library-destinations";
import { ShellLink } from "./navigation";
import { PublicHeader } from "./public-shell";
import { ReaderAccountMenu } from "./reader-account";

export function LibraryShell({
  children,
  account,
}: {
  children: ReactNode;
  account?: ReaderAccount;
}) {
  return (
    <>
      <PublicHeader
        account={
          account ? (
            <ReaderAccountMenu displayName={account.displayName} />
          ) : (
            <AccountControls />
          )
        }
      />
      <main
        id="main"
        tabIndex={-1}
        className="ds-container grid gap-6 scroll-mt-[var(--header-height)] py-8 [--layout-width:var(--library-width)] sm:py-12"
      >
        <div className="grid gap-2">
          <h1 className="ds-article-title">My Library</h1>
          <p className="ds-support">
            Your personal space for saved articles, conversations, and ideas.
          </p>
        </div>
        <nav
          aria-label="My Library"
          className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-1 border-b border-border pb-3 sm:flex sm:flex-wrap"
        >
          {libraryDestinations
            .filter(
              ({ section }) => !account || !section || section === "settings",
            )
            .map(({ section, label }) => (
              <ShellLink
                key={section}
                href={section ? `/my-library/${section}` : "/my-library"}
                className="min-w-0 [overflow-wrap:anywhere]"
              >
                {label}
              </ShellLink>
            ))}
        </nav>
        {children}
      </main>
    </>
  );
}
