import { notFound } from "next/navigation";
import { currentOwner } from "@/lib/current-owner";
import { CommunityModeration } from "@/components/experience/community-moderation";
import { ReaderManagement } from "@/components/admin/operations";
import { StudioFeedback } from "@/components/experience/feedback";
import Link from "next/link";

export const metadata = {
  title: "Community moderation",
  robots: { index: false, follow: false },
};

export default async function CommunityPage({
  params,
  searchParams,
}: PageProps<"/studio/community/[section]">) {
  const { section } = await params;
  if (
    section !== "discussions" &&
    section !== "reports" &&
    section !== "readers" &&
    section !== "feedback" &&
    section !== "contact"
  )
    notFound();
  if (!(await currentOwner())) notFound();
  const { comment, item } = await searchParams;
  const selected =
    typeof item === "string" && /^[a-f0-9]{24}$/.test(item) ? item : undefined;
  return (
    <div className="grid gap-5">
      <nav aria-label="Studio community" className="flex flex-wrap gap-3">
        {Object.entries({
          discussions: "Discussions",
          reports: "Reports",
          readers: "Readers",
          feedback: "Feedback",
          contact: "Contact inbox",
        }).map(([key, label]) => (
          <Link
            key={key}
            href={"/studio/community/" + key}
            aria-current={key === section ? "page" : undefined}
            className="underline"
          >
            {label}
          </Link>
        ))}
      </nav>
      {section === "feedback" || section === "contact" ? (
        <StudioFeedback
          key={section + selected}
          contact={section === "contact"}
          item={selected}
        />
      ) : section === "readers" ? (
        <ReaderManagement />
      ) : (
        <CommunityModeration
          key={section + String(comment)}
          section={section}
          comment={
            typeof comment === "string" && /^[a-f0-9]{24}$/i.test(comment)
              ? comment
              : undefined
          }
        />
      )}
    </div>
  );
}
