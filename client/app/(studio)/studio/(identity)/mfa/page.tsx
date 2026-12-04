import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Two-factor authentication" };

export default async function IdentityPage({
  searchParams,
}: PageProps<"/studio/mfa">) {
  if (process.env.NODE_ENV === "development") {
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
  notFound();
}
