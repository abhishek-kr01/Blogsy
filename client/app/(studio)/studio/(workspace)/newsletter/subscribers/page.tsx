import { notFound } from "next/navigation";
import { currentOwner } from "@/lib/current-owner";
import { Subscribers } from "@/components/experience/newsletter";
export const metadata = { title: "Newsletter subscribers" };
export default async function Page() {
  if (!(await currentOwner())) notFound();
  return <Subscribers />;
}
