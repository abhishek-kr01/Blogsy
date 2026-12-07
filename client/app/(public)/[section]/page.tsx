import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { publicationSettings } from "@/lib/publication";
import { publicMetadata } from "@/lib/public-metadata";
import { PublicCommunicationForm } from "@/components/experience/public-communication";
import { PublicationAuthor } from "@/components/experience/publication";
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
    "Blogsy is an independent publication about building software, making sense of technology and AI, and learning throughout a career. It shares practical lessons from experience and makes room for thoughtful discussion about what works and what to try next.",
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

export async function generateMetadata({ params }: PageProps<"/[section]">) {
  if ((await params).section !== "about") return {};
  return publicMetadata("/about", {
    title: "About",
    description: sectionCopy.about,
  });
}

export default async function PublicSection({
  params,
}: PageProps<"/[section]">) {
  const { section } = await params;
  const destination = sections.find(({ href }) => href === `/${section}`);
  if (!destination || !Object.hasOwn(sectionCopy, section)) notFound();
  const settings = await publicationSettings();
  const copy = settings?.pages[section] || sectionCopy[section];
  const configuredLink = settings?.configured
    ? settings.supportUrl
    : process.env.BLOGSY_SUPPORT_URL;
  const supportUrl =
    section === "support" && configuredLink ? URL.parse(configuredLink) : null;
  const contribution =
    supportUrl?.protocol === "https:" &&
    !supportUrl.username &&
    !supportUrl.password
      ? supportUrl
      : null;

  return (
    <div className="grid max-w-[var(--reading-width)] gap-3">
      <h1 className="ds-masthead">{destination.label}</h1>
      <p className="ds-ui whitespace-pre-wrap break-words text-muted-foreground">
        {copy}
      </p>
      {section === "about" && settings?.brandImage && (
        <Image
          src={settings.brandImage}
          alt={settings.brandAlt}
          width={480}
          height={240}
          unoptimized
          className="h-auto max-h-48 w-auto max-w-full object-contain object-left"
        />
      )}
      {section === "about" && (settings?.authorName || settings?.authorBio) && (
        <section className="grid gap-2">
          <h2 className="ds-editorial-heading">Meet the author</h2>
          <PublicationAuthor
            name={settings.authorName}
            bio={settings.authorBio}
          />
        </section>
      )}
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
