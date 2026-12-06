import type { Metadata } from "next";
import { ReaderIdentity } from "@/components/experience/reader-identity";

export const metadata: Metadata = { title: "Create an account" };

export default async function IdentityPage({
  searchParams,
}: PageProps<"/sign-up">) {
  const { specimen, returnTo } = await searchParams;
  if (process.env.NODE_ENV === "development" && typeof specimen === "string") {
    const { IdentityForm } =
      await import("@/components/experience/identity-form");
    const { identityState } =
      await import("@/components/experience/identity-state");
    return <IdentityForm mode="sign-up" state={identityState(specimen)} />;
  }
  return (
    <ReaderIdentity
      mode="sign-up"
      googleEnabled={
        !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
      }
      returnTo={typeof returnTo === "string" ? returnTo : undefined}
    />
  );
}
