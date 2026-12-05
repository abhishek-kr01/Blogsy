"use client";

import {
  BarChart3,
  BookOpen,
  FilePenLine,
  FolderTree,
  Image,
  LayoutDashboard,
  Mail,
  Menu,
  PanelLeft,
  Settings,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Breadcrumb } from "@/components/shared/navigation";
import { IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { ThemeSelect } from "@/components/theme";
import { cn } from "@/lib/utils";
import { AccountControls } from "./account-controls";
import { ShellLink } from "./navigation";
import { Wordmark } from "./wordmark";

const studioDestinations = [
  { label: "Overview", icon: LayoutDashboard, href: "/studio" },
  { label: "Publishing", icon: FilePenLine, href: "/studio/articles" },
  { label: "Organization", icon: FolderTree },
  { label: "Media", icon: Image },
  { label: "Community", icon: UsersRound },
  { label: "Newsletter", icon: Mail },
  { label: "Analytics", icon: BarChart3 },
  { label: "Settings", icon: Settings },
];

function StudioNavigation({
  collapsed = false,
  sidebar = false,
  owner = false,
}: {
  collapsed?: boolean;
  sidebar?: boolean;
  owner?: boolean;
}) {
  const labelClass = collapsed
    ? "sr-only"
    : sidebar
      ? "max-lg:sr-only"
      : undefined;
  const linkClass = collapsed
    ? "justify-center px-0"
    : sidebar
      ? "max-lg:justify-center max-lg:px-0"
      : undefined;
  return (
    <nav aria-label="Studio" className="grid gap-1">
      {studioDestinations.map(({ label, href: destination, icon: Icon }) => {
        const href =
          owner && label === "Settings"
            ? "/studio/settings"
            : owner && label === "Media"
              ? "/studio/media"
              : owner && label === "Organization"
                ? "/studio/content/categories"
                : owner && label === "Community"
                  ? "/studio/community/discussions"
                  : owner && label === "Newsletter"
                    ? "/studio/newsletter/campaigns"
                    : owner && label === "Analytics"
                      ? "/studio/analytics"
                      : destination;
        const content = (
          <>
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            <span className={labelClass}>{label}</span>
          </>
        );
        return href ? (
          <ShellLink
            key={label}
            href={href}
            prefetch={owner ? false : undefined}
            activeGroup={
              label === "Organization" && owner
                ? "/studio/content"
                : label === "Community" && owner
                  ? "/studio/community"
                  : label === "Newsletter" && owner
                    ? "/studio/newsletter"
                    : href !== "/studio"
            }
            title={sidebar ? label : undefined}
            className={cn("min-w-0", linkClass)}
          >
            {content}
          </ShellLink>
        ) : owner ? null : (
          <span
            key={label}
            title={`${label} · unavailable`}
            className={cn(
              "ds-control ds-label flex items-center gap-2 px-3 text-muted-foreground",
              linkClass,
            )}
          >
            {content}
            <span className="sr-only"> unavailable</span>
          </span>
        );
      })}
      <ShellLink
        href="/"
        title={sidebar ? "View public website" : undefined}
        className={cn("mt-3", linkClass)}
      >
        <BookOpen aria-hidden="true" className="size-4 shrink-0" />
        <span className={labelClass}>View public website</span>
      </ShellLink>
    </nav>
  );
}

export function StudioShell({
  children,
  owner,
}: {
  children: ReactNode;
  owner?: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const path = usePathname();
  const publishing =
    path.startsWith("/studio/articles") || path === "/studio/ideas";
  const breadcrumbs = publishing
    ? [{ label: "Studio", href: "/studio" }, { label: "Publishing" }]
    : path.startsWith("/studio/content/")
      ? [{ label: "Studio", href: "/studio" }, { label: "Organization" }]
      : path.startsWith("/studio/settings")
        ? [{ label: "Studio", href: "/studio" }, { label: "Settings" }]
        : path === "/studio/media"
          ? [{ label: "Studio", href: "/studio" }, { label: "Media" }]
          : path.startsWith("/studio/community/")
            ? [{ label: "Studio", href: "/studio" }, { label: "Community" }]
            : path.startsWith("/studio/newsletter/")
              ? [{ label: "Studio", href: "/studio" }, { label: "Newsletter" }]
              : path === "/studio/analytics"
                ? [{ label: "Studio", href: "/studio" }, { label: "Analytics" }]
                : [{ label: "Overview" }];

  return (
    <div className="flex min-h-dvh">
      <aside
        id="studio-sidebar"
        className={cn(
          "sticky top-0 hidden h-dvh w-[var(--sidebar-rail-width)] shrink-0 overflow-y-auto border-e border-border bg-card px-3 py-4 md:block",
          !collapsed && "lg:w-[var(--sidebar-width)]",
        )}
      >
        <div className="mb-5 px-1">
          <Link
            href="/studio"
            aria-label="Blogsy Studio"
            className={cn(
              "flex min-h-11 items-center justify-center font-serif text-2xl text-foreground no-underline",
              !collapsed && "lg:hidden",
            )}
          >
            b<span className="text-primary">.</span>
          </Link>
          {!collapsed && (
            <div className="hidden lg:block">
              <Wordmark studio />
            </div>
          )}
        </div>
        <StudioNavigation collapsed={collapsed} sidebar owner={!!owner} />
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex min-h-[var(--studio-topbar-height)] flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-[var(--gutter)] py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="lg:hidden">
              <Dialog
                trigger="Open Studio menu"
                triggerIcon={<Menu aria-hidden="true" />}
                title="Studio menu"
                description="Navigate the publishing workspace."
                variant="drawer"
              >
                <StudioNavigation owner={!!owner} />
              </Dialog>
            </div>
            <div className="md:hidden">
              <Wordmark studio />
            </div>
            <IconButton
              label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:inline-flex"
              variant="ghost"
              aria-controls="studio-sidebar"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeft aria-hidden="true" />
            </IconButton>
            <Breadcrumb items={breadcrumbs} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeSelect compact />
            <AccountControls studio owner={owner} />
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="scroll-mt-[var(--studio-topbar-height)] px-[var(--gutter)] py-8 sm:py-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
