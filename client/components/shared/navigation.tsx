import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function NavLink({
  active = false,
  className,
  ...props
}: ComponentProps<typeof Link> & { active?: boolean }) {
  return (
    <Link
      {...props}
      aria-current={active ? "page" : undefined}
      className={cn(
        "ds-control ds-label inline-flex items-center gap-2 rounded-md px-3 text-foreground no-underline hover:bg-hover-surface hover:text-foreground",
        active &&
          "border-s-2 border-primary bg-accent font-semibold text-accent-foreground",
        className,
      )}
    />
  );
}

export function Breadcrumb({
  items,
  canNavigate,
}: {
  items: readonly { label: string; href?: string }[];
  canNavigate?: () => boolean;
}) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="ds-meta flex flex-wrap items-center gap-2">
        {items.map(({ label, href }, i) => (
          <li
            key={i}
            className="flex min-w-0 items-center gap-2 [overflow-wrap:anywhere]"
          >
            {i > 0 && (
              <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
            )}
            {i === items.length - 1 ? (
              <span aria-current="page" className="text-foreground">
                {label}
              </span>
            ) : href ? (
              <Link
                href={href}
                prefetch={canNavigate ? false : undefined}
                onNavigate={
                  canNavigate
                    ? (event) => {
                        if (!canNavigate()) event.preventDefault();
                      }
                    : undefined
                }
              >
                {label}
              </Link>
            ) : (
              <span>{label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Avatar({
  initials,
  className,
}: {
  initials: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "ds-label grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground",
        className,
      )}
    >
      {initials}
    </span>
  );
}
