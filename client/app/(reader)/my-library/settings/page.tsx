import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { AccountSettings } from "@/components/experience/account-settings";
import { LibraryShell } from "@/components/shell/library-shell";
import { currentReader } from "@/lib/current-reader";
import { CommunityPreferencesPanel } from "@/components/experience/reader-library";
import { NewsletterPreferences } from "@/components/experience/newsletter";

export const metadata = {
  title: "Account settings",
  robots: { index: false, follow: false },
};

export default async function Settings({
  searchParams,
}: PageProps<"/my-library/settings">) {
  const account = await currentReader();
  if (!account) {
    if (process.env.NODE_ENV === "development" && !process.env.MONGODB_URI) {
      return (
        <section className="grid gap-2 rounded-lg border border-border bg-card p-5">
          <h2 className="ds-editorial-heading">Account settings</h2>
          <p>Layout preview. Reader activity is unavailable.</p>
        </section>
      );
    }
    redirect("/sign-in?returnTo=%2Fmy-library%2Fsettings");
  }
  const { google, operation } = await searchParams;
  const proofCookie =
    process.env.APP_ENV === "prod"
      ? "__Host-blogsy_proof"
      : "blogsy_proof_local";
  const hasProof = (await cookies()).has(proofCookie);
  return (
    <LibraryShell account={account}>
      <AccountSettings
        account={account}
        googleEnabled={
          !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
        }
        googleOutcome={typeof google === "string" ? google : undefined}
        confirmed={
          typeof operation === "string" && google === "confirmed" && hasProof
            ? operation
            : undefined
        }
      />
      <CommunityPreferencesPanel />
      <NewsletterPreferences />
    </LibraryShell>
  );
}
