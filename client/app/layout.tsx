import "@fontsource-variable/source-serif-4";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { APP_NAME } from "@blogsy/shared";
import { BlogsyTheme } from "@/components/theme";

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
          <a href="#main" className="skip-link">
            Skip to content
          </a>
          {children}
        </BlogsyTheme>
      </body>
    </html>
  );
}
