import Link from "next/link";

export function Wordmark({
  studio = false,
  href = studio ? "/studio" : "/",
}: {
  studio?: boolean;
  href?: string;
}) {
  return (
    <Link
      aria-label={studio ? "Blogsy Studio" : "Blogsy"}
      href={href}
      className="inline-flex min-h-11 shrink-0 flex-wrap items-baseline gap-x-2 py-2 text-foreground no-underline hover:text-foreground"
    >
      <span className="font-serif text-2xl leading-none font-semibold tracking-tight">
        blogsy<span className="text-primary">.</span>
      </span>
      {studio && <span className="ds-label text-muted-foreground">Studio</span>}
    </Link>
  );
}
