import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminMfa } from "@/components/admin/identity";
import { hasStudioChallenge } from "@/lib/current-owner";

export const metadata: Metadata = { title: "Two-factor authentication" };

export default async function IdentityPage({
  searchParams,
}: PageProps<"/studio/mfa">) {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BLOGSY_ADMIN_ENABLED !== "1"
  ) {
    const { IdentityForm } =
      await import("@/components/experience/identity-form");
    const { identityState } =
      await import("@/components/experience/identity-state");
    return (
      <IdentityForm
        mode="mfa"
        state={identityState((await searchParams).specimen)}
      />
    );
  }
  if (!(await hasStudioChallenge())) notFound();
  return <AdminMfa />;
}
