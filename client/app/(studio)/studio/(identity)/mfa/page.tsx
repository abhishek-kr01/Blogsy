import Link from "next/link";
import { notFound } from "next/navigation";

export default function StudioMfa() {
  if (process.env.NODE_ENV === "development") {
    return (
      <>
        <h1 className="ds-editorial-heading">Two-factor authentication</h1>
        <p className="ds-ui text-muted-foreground">
          Verification requires an administrator sign-in.
        </p>
        <Link href="/studio/sign-in" className="ds-label w-fit py-2">
          Back to Studio sign-in
        </Link>
      </>
    );
  }
  notFound();
}
