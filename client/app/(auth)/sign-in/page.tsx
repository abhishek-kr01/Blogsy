import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Sign in" };

export default function SignIn() {
  return (
    <>
      <h1 className="ds-article-title">Sign in</h1>
      <p className="ds-ui text-muted-foreground">
        Reader sign-in is not available yet.
      </p>
      <Link href="/sign-up" className="ds-label w-fit py-2">
        Create an account
      </Link>
    </>
  );
}
