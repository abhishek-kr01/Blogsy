import { Menu, Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeSelect } from "@/components/theme";
import { Dialog } from "@/components/ui/overlays";
import { ShellLink } from "./navigation";
import {
  legalDestinations,
  publicationDestinations,
  resourceDestinations,
} from "./public-destinations";
import { Wordmark } from "./wordmark";
import { publicationSettings } from "@/lib/publication";
import { currentReader } from "@/lib/current-reader";
import { ReaderAccountMenu } from "./reader-account";

function PublicationLinks() {
  return publicationDestinations.map(({ href, label }) => (
    <ShellLink key={href} href={href} activeGroup={href !== "/about"}>
      {label}
    </ShellLink>
  ));
}

export async function PublicHeader({ account }: { account?: ReactNode }) {
  const [reader, settings] = await Promise.all([
    account ? null : currentReader(),
    publicationSettings(),
  ]);
  const controls =
    account ??
    (reader ? <ReaderAccountMenu displayName={reader.displayName} /> : null);
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background">
      <div className="ds-container flex min-h-[var(--header-height)] flex-wrap items-center justify-between gap-x-3">
        <Wordmark name={settings?.name} />
        <nav aria-label="Publication" className="hidden items-center md:flex">
          <PublicationLinks />
        </nav>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          <ShellLink
            href="/search"
            aria-label="Search"
            className="w-11 shrink-0 justify-center px-0"
          >
            <Search aria-hidden="true" className="size-4" />
          </ShellLink>
          <div className="hidden md:block">
            <ThemeSelect compact />
          </div>
          {controls ?? (
            <ShellLink
              href="/sign-in"
              className="hidden shrink-0 md:inline-flex"
            >
              Sign in
            </ShellLink>
          )}
          <div className="md:hidden">
            <Dialog
              trigger="Open publication menu"
              triggerIcon={<Menu aria-hidden="true" />}
              title="Publication menu"
              description="Browse Blogsy and change your theme."
              variant="drawer"
            >
              <nav aria-label="Publication" className="grid gap-1">
                <PublicationLinks />
                {!controls && <ShellLink href="/sign-in">Sign in</ShellLink>}
              </nav>
              <ThemeSelect />
            </Dialog>
          </div>
        </div>
      </div>
    </header>
  );
}

const footerGroups = [
  { label: "Publication", links: publicationDestinations },
  { label: "Resources", links: resourceDestinations },
  { label: "Legal", links: legalDestinations },
] as const;

export async function PublicFooter() {
  const settings = await publicationSettings();
  return (
    <footer className="border-t border-border bg-card">
      <div className="ds-container py-8 sm:py-12">
        <div className="grid gap-7 lg:grid-cols-4">
          <div>
            <Wordmark name={settings?.name} />
            <p className="ds-support max-w-64">
              An independent publication about software, artificial
              intelligence, and craft.
            </p>
          </div>
          <nav
            aria-label="Footer"
            className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-5 md:grid-cols-3 lg:col-span-3"
          >
            {footerGroups.map(({ label, links }) => (
              <section key={label}>
                <h2 className="ds-label">{label}</h2>
                <ul className="mt-1">
                  {links.map(({ href, label: item }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className="ds-support inline-flex min-h-11 items-center break-words no-underline hover:underline"
                      >
                        {item}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </nav>
        </div>
        <p className="ds-caption mt-6 border-t border-border pt-5">
          © {new Date().getUTCFullYear()} Blogsy
        </p>
      </div>
    </footer>
  );
}
