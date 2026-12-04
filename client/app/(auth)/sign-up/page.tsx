import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Create an account" };

export default function SignUp() {
  return (
    <>
      <h1 className="ds-article-title">Create an account</h1>
      <p className="ds-ui text-muted-foreground">
        Reader registration is not available yet.
      </p>
      <Link href="/sign-in" className="ds-label w-fit py-2">
        Sign in
      </Link>
    </>
  );
}
