import Link from "next/link";
import { currentReader } from "@/lib/current-reader";

export const metadata = {
  title: "Link Google sign-in",
  robots: { index: false, follow: false },
};

export default async function LinkAccount() {
  const reader = await currentReader();
  return (
    <section className="grid gap-4">
      <h1 className="ds-article-title">Link Google sign-in</h1>
      <p>
        Confirm ownership of your existing Blogsy account before linking Google.
        Matching email addresses alone cannot link accounts.
      </p>
      <Link
        className="ds-label underline"
        href={
          reader
            ? "/my-library/settings#google"
            : "/sign-in?returnTo=%2Fmy-library%2Fsettings"
        }
      >
        {reader
          ? "Continue in account settings"
          : "Sign in to confirm ownership"}
      </Link>
      <Link className="ds-label underline" href="/sign-up">
        Create and verify a Blogsy account
      </Link>
      <Link className="ds-label underline" href="/forgot-password">
        Recover your Blogsy account
      </Link>
      <Link className="ds-label underline" href="/">
        Return to Blogsy
      </Link>
    </section>
  );
}
