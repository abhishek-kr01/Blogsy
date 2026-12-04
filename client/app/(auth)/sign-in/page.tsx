import type { Metadata } from "next";
import { UnavailableIdentity } from "@/components/experience/unavailable-identity";

export const metadata: Metadata = { title: "Sign in" };

export default async function IdentityPage({
  searchParams,
}: PageProps<"/sign-in">) {
  if (process.env.NODE_ENV === "development") {
    const { IdentityForm } =
      await import("@/components/experience/identity-form");
    const { identityState } =
      await import("@/components/experience/identity-state");
    return (
      <IdentityForm
        mode="sign-in"
        state={identityState((await searchParams).specimen)}
      />
    );
  }
  return <UnavailableIdentity mode="sign-in" />;
}
