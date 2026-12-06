import Link from "next/link";

export function Wordmark({
  studio = false,
  name = "Blogsy",
  href = studio ? "/studio" : "/",
}: {
  studio?: boolean;
  name?: string;
  href?: string;
}) {
  return (
    <Link
      aria-label={studio ? name + " Studio" : name}
      href={href}
      className="inline-flex min-h-11 shrink-0 flex-wrap items-baseline gap-x-2 py-2 text-foreground no-underline hover:text-foreground"
    >
      <span className="font-serif text-2xl leading-none font-semibold tracking-tight">
        {name === "Blogsy" ? "blogsy" : name}
        <span className="text-primary">.</span>
      </span>
      {studio && <span className="ds-label text-muted-foreground">Studio</span>}
    </Link>
  );
}
