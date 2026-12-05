import { notFound } from "next/navigation";
import Link from "next/link";
import {
  legalDestinations,
  publicationDestinations,
  resourceDestinations,
} from "@/components/shell/public-destinations";

const sections = [
  ...publicationDestinations,
  ...resourceDestinations,
  ...legalDestinations,
];

const sectionCopy: Record<string, string> = {
  about:
    "Blogsy is an independent publication about software, artificial intelligence, and craft.",
  newsletter:
    "Newsletter subscriptions are not open yet. In the meantime, you can read all published articles here.",
  support:
    "You can support the publication by reading and sharing an article you found useful.",
  contact: "The contact form is not open yet.",
  help: "You can read without an account. Sign in to save articles, join discussions, and manage your reading history.",
  privacy: "The publication’s privacy policy has not been published yet.",
  terms: "The publication’s terms of use have not been published yet.",
  "community-guidelines":
    "The publication’s community guidelines have not been published yet.",
};

export default async function PublicSection({
  params,
}: PageProps<"/[section]">) {
  const { section } = await params;
  const destination = sections.find(({ href }) => href === `/${section}`);
  const copy = sectionCopy[section];
  if (!destination || !copy) notFound();

  return (
    <div className="grid max-w-[var(--reading-width)] gap-3">
      <h1 className="ds-masthead">{destination.label}</h1>
      <p className="ds-ui text-muted-foreground">{copy}</p>
      <Link href="/articles" className="ds-label w-fit underline">
        Browse articles
      </Link>
    </div>
  );
}
