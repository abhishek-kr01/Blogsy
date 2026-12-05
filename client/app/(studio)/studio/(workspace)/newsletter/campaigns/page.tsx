import { notFound } from "next/navigation";
import { currentOwner } from "@/lib/current-owner";
import { Campaigns } from "@/components/experience/newsletter";
export const metadata = { title: "Newsletter campaigns" };
export default async function Page() {
  if (!(await currentOwner())) notFound();
  return <Campaigns />;
}
