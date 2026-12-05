import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminMfa } from "@/components/admin/identity";
import { hasStudioChallenge } from "@/lib/current-owner";

export const metadata: Metadata = { title: "Set up two-factor authentication" };

export default async function EnrollmentPage() {
  if (!(await hasStudioChallenge())) notFound();
  return <AdminMfa enroll />;
}
