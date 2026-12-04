import { notFound } from "next/navigation";
import {
  legalDestinations,
  publicationDestinations,
  resourceDestinations,
} from "@/components/shell/public-destinations";

const sections = [
  ...publicationDestinations,
  ...resourceDestinations,
  ...legalDestinations,
  { href: "/search", label: "Search" },
];

export default async function PublicSection({
  params,
}: PageProps<"/[section]">) {
  const { section } = await params;
  const destination = sections.find(({ href }) => href === `/${section}`);
  if (!destination) notFound();

  return (
    <div className="grid max-w-[var(--reading-width)] gap-3">
      <h1 className="ds-masthead">{destination.label}</h1>
      <p className="ds-ui text-muted-foreground">
        {section === "search"
          ? "Search is not available yet."
          : "This section is not available yet."}
      </p>
    </div>
  );
}
