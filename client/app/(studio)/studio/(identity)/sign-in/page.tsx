import type { Metadata } from "next";
import { AdminSignIn } from "@/components/admin/identity";

export const metadata: Metadata = { title: "Sign in to Studio" };

export default async function IdentityPage({
  searchParams,
}: PageProps<"/studio/sign-in">) {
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
        mode="studio"
        state={identityState((await searchParams).specimen)}
      />
    );
  }
  return <AdminSignIn available={process.env.BLOGSY_ADMIN_ENABLED === "1"} />;
}
