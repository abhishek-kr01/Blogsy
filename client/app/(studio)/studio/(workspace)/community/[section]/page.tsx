import { notFound } from "next/navigation";
import { currentOwner } from "@/lib/current-owner";
import { CommunityModeration } from "@/components/experience/community-moderation";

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
    section !== "readers"
  )
    notFound();
  if (!(await currentOwner())) notFound();
  const { comment } = await searchParams;
  return (
    <CommunityModeration
      key={section + String(comment)}
      section={section}
      comment={
        typeof comment === "string" && /^[a-f0-9]{24}$/i.test(comment)
          ? comment
          : undefined
      }
    />
  );
}
