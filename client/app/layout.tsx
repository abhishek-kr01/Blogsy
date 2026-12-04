import "@fontsource-variable/source-serif-4";
import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { APP_NAME } from "@blogsy/shared";
import { BlogsyTheme, ThemeSelect } from "@/components/theme";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  icons: { icon: "/favicon.svg" },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <BlogsyTheme>
          <a href="#main" className="sr-only focus:not-sr-only">
            Skip to content
          </a>
          <header className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4 px-6 py-4">
            <nav aria-label="Foundation" className="flex flex-wrap gap-4">
              <Link href="/">Blogsy</Link>
              <Link href="/sign-in">Sign in</Link>
              <Link href="/my-library">My Library</Link>
              <Link href="/studio" prefetch={false}>
                Studio
              </Link>
            </nav>
            <ThemeSelect />
          </header>
          <main
            id="main"
            className="mx-auto max-w-3xl px-4 py-8 sm:px-6 has-[.design-showcase]:max-w-none has-[.design-showcase]:px-0"
          >
            {children}
          </main>
        </BlogsyTheme>
      </body>
    </html>
  );
}
