import type { Metadata } from "next";
import { ReaderIdentity } from "@/components/experience/reader-identity";

export const metadata: Metadata = { title: "Sign in" };

export default async function IdentityPage({
  searchParams,
}: PageProps<"/sign-in">) {
  const { specimen, returnTo, google } = await searchParams;
  if (process.env.NODE_ENV === "development" && typeof specimen === "string") {
    const { IdentityForm } =
      await import("@/components/experience/identity-form");
    const { identityState } =
      await import("@/components/experience/identity-state");
    return <IdentityForm mode="sign-in" state={identityState(specimen)} />;
  }
  return (
    <ReaderIdentity
      mode="sign-in"
      googleEnabled={
        !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
      }
      googleOutcome={typeof google === "string" ? google : undefined}
      returnTo={typeof returnTo === "string" ? returnTo : undefined}
    />
  );
}
