import Image, { type ImageProps } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Cover = Pick<ImageProps, "src" | "alt" | "unoptimized">;
type ArticleCardProps = {
  href: string;
  title: string;
  excerpt?: string;
  metadata?: ReactNode;
  topic?: ReactNode;
  cover?: Cover;
  variant?: "featured" | "standard" | "horizontal" | "compact" | "text";
  action?: ReactNode;
  heading?: "h2" | "h3" | "h4";
};

export function ArticleCard({
  href,
  title,
  excerpt,
  metadata,
  topic,
  cover,
  variant = "standard",
  action,
  heading: Heading = "h3",
}: ArticleCardProps) {
  const wide = variant === "featured" || variant === "horizontal";
  const framed = variant === "featured" || variant === "standard";
  return (
    <article
      className={cn(
        "grid min-w-0 gap-4 border-border",
        framed ? "rounded-xl border bg-card p-4" : "border-b pb-5",
        wide && cover && "sm:grid-cols-2 sm:items-center",
        variant === "compact" &&
          cover &&
          "grid-cols-[4rem_minmax(0,1fr)] items-start",
      )}
    >
      {cover && variant !== "text" && (
        <div
          className={cn(
            "relative overflow-hidden rounded-lg bg-muted",
            variant === "featured" ? "aspect-[4/3]" : "aspect-[8/5]",
            variant === "compact" && "aspect-square",
          )}
        >
          <Image
            {...cover}
            fill
            sizes={
              variant === "compact"
                ? "64px"
                : wide
                  ? "(max-width: 640px) 100vw, 50vw"
                  : "(max-width: 640px) 100vw, 400px"
            }
            className="object-cover"
          />
        </div>
      )}
      <div className="grid min-w-0 content-start gap-2 break-words">
        {topic && <div className="ds-meta">{topic}</div>}
        <Heading
          className={cn(
            "ds-card-title",
            variant === "featured" && "ds-editorial-heading",
          )}
        >
          <Link
            href={href}
            className="text-foreground no-underline hover:underline"
          >
            {title}
          </Link>
        </Heading>
        {excerpt && <p className="ds-support">{excerpt}</p>}
        {metadata}
        {action && <div>{action}</div>}
      </div>
    </article>
  );
}

export function SeriesCard({
  href,
  title,
  description,
  count,
}: {
  href: string;
  title: string;
  description: string;
  count: number;
}) {
  return (
    <article className="grid gap-2 rounded-lg border border-border bg-card p-4">
      <p className="ds-meta ds-numeric">
        {count} {count === 1 ? "article" : "articles"}
      </p>
      <h3 className="ds-card-title">
        <Link href={href} className="text-foreground">
          {title}
        </Link>
      </h3>
      <p className="ds-support">{description}</p>
    </article>
  );
}

export function ArticleMetadata({
  date,
  dateIso,
  minutes,
}: {
  date: string;
  dateIso: string;
  minutes: number;
}) {
  return (
    <p className="ds-meta ds-numeric">
      <time dateTime={dateIso}>{date}</time>
      <span aria-hidden="true"> · </span>
      <span>{minutes} min read</span>
    </p>
  );
}

export function TopicLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="ds-control ds-label inline-flex w-fit max-w-full items-center rounded-lg bg-accent px-2.5 text-accent-foreground"
    >
      {children}
    </Link>
  );
}
