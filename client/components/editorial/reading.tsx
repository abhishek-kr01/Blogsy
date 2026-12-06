import Image, { type ImageProps } from "next/image";
import type { ReactNode } from "react";
import { Alert, Progress } from "@/components/ui/feedback";

export function EditorialProse({ children }: { children: ReactNode }) {
  return <div className="ds-prose min-w-0">{children}</div>;
}

export function Quote({
  children,
  source,
}: {
  children: ReactNode;
  source?: string;
}) {
  return (
    <figure className="border-s-2 border-primary ps-4">
      <blockquote className="italic">{children}</blockquote>
      {source && (
        <figcaption className="ds-caption mt-2 font-sans">{source}</figcaption>
      )}
    </figure>
  );
}

export function CodeBlock({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <pre
      tabIndex={0}
      aria-label={label}
      className="ds-code overflow-x-auto rounded-lg bg-code-background p-4 text-code-foreground"
    >
      <code>{children}</code>
    </pre>
  );
}

export function EditorialFigure({
  caption,
  ...image
}: ImageProps & { caption: string }) {
  return (
    <figure className="grid gap-2">
      <Image {...image} className="h-auto max-w-full rounded-lg" />
      <figcaption className="ds-caption font-sans">{caption}</figcaption>
    </figure>
  );
}

export function EditorialCallout({
  title,
  type = "note",
  children,
}: {
  title: string;
  type?: "note" | "tip" | "warning" | "info";
  children: ReactNode;
}) {
  return (
    <Alert
      title={title}
      tone={
        { note: "neutral", tip: "success", warning: "warning", info: "info" }[
          type
        ] as "neutral" | "success" | "warning" | "info"
      }
    >
      {children}
    </Alert>
  );
}

export function Contents({
  items,
  initiallyOpen = true,
}: {
  items: readonly { id: string; label: string; active?: boolean }[];
  initiallyOpen?: boolean;
}) {
  return (
    <details
      open={initiallyOpen}
      className="ds-ui rounded-lg border border-border bg-card p-4"
    >
      <summary className="ds-control ds-label cursor-pointer content-center">
        Contents
      </summary>
      <nav aria-label="Table of contents">
        <ol className="mt-2 grid gap-1">
          {items.map((item) => (
            <li key={item.id}>
              <a
                className="ds-control inline-flex items-center"
                aria-current={item.active ? "location" : undefined}
                href={"#" + item.id}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </details>
  );
}

export function ReadingProgress({ value }: { value: number }) {
  return <Progress label="Reading progress" value={value} />;
}

export function EngagementBar({ children }: { children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label="Article actions"
      className="flex flex-wrap items-center gap-2 border-y border-border py-2"
    >
      {children}
    </div>
  );
}
