import { notFound } from "next/navigation";
import { currentOwner } from "@/lib/current-owner";
import { CampaignEditor } from "@/components/experience/newsletter";
export const metadata = { title: "Newsletter campaign" };
export default async function Page({
  params,
}: PageProps<"/studio/newsletter/campaigns/[id]">) {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id) || !(await currentOwner())) notFound();
  return <CampaignEditor id={id} />;
}
