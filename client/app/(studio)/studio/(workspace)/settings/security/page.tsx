import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminSettings } from "@/components/admin/settings";
import { currentOwner } from "@/lib/current-owner";

export const metadata: Metadata = { title: "Owner account and security" };

export default async function SecurityPage() {
  const owner = await currentOwner();
  if (!owner) notFound();
  return (
    <AdminSettings
      owner={{ displayName: owner.displayName, email: owner.email }}
    />
  );
}
