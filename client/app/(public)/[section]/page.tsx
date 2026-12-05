import { notFound } from "next/navigation";
import Link from "next/link";
import { PublicCommunicationForm } from "@/components/experience/public-communication";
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
    "Receive new essays and publication updates by email when the author sends a newsletter.",
  support:
    "You can support the publication by reading and sharing an article you found useful.",
  contact: "Send a private inquiry or bug report to the author.",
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
  const supportUrl =
    section === "support" && process.env.BLOGSY_SUPPORT_URL
      ? URL.parse(process.env.BLOGSY_SUPPORT_URL)
      : null;
  const contribution =
    supportUrl?.protocol === "https:" &&
    !supportUrl.username &&
    !supportUrl.password
      ? supportUrl
      : null;

  return (
    <div className="grid max-w-[var(--reading-width)] gap-3">
      <h1 className="ds-masthead">{destination.label}</h1>
      <p className="ds-ui text-muted-foreground">{copy}</p>
      {(section === "newsletter" || section === "contact") && (
        <PublicCommunicationForm contact={section === "contact"} />
      )}
      {section === "support" && (
        <ul className="grid gap-3">
          <li>
            <Link href="/newsletter" className="underline">
              Subscribe to the newsletter
            </Link>
          </li>
          <li>
            <a
              href="mailto:?subject=Blogsy&body=I%20thought%20you%20might%20enjoy%20Blogsy."
              className="underline"
            >
              Recommend Blogsy by email
            </a>
          </li>
          <li>
            <Link href="/contact" className="underline">
              Send a note to the author
            </Link>
          </li>
          {contribution && (
            <li>
              <a
                href={contribution.href}
                rel="noopener noreferrer"
                className="underline"
              >
                Support the author on {contribution.hostname} (external site)
              </a>
            </li>
          )}
        </ul>
      )}
      {section === "help" && (
        <div className="grid gap-3">
          <details>
            <summary className="cursor-pointer">
              How do I manage email updates?
            </summary>
            <p>
              Manage notifications in{" "}
              <Link href="/my-library/settings">account settings</Link>. You can
              unsubscribe from the link in each newsletter.
            </p>
          </details>
          <details>
            <summary className="cursor-pointer">
              How do I report a problem?
            </summary>
            <p>
              Use the <Link href="/contact">contact form</Link> and choose Bug
              report. The message goes privately to the author.
            </p>
          </details>
        </div>
      )}
      <Link href="/articles" className="ds-label w-fit underline">
        Browse articles
      </Link>
    </div>
  );
}
