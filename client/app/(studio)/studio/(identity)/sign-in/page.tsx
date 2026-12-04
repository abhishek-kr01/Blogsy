import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sign in to Studio" };

export default function StudioSignIn() {
  return (
    <>
      <h1 className="ds-editorial-heading">Sign in to Studio</h1>
      <p className="ds-ui text-muted-foreground">
        Administrator sign-in is not available yet.
      </p>
    </>
  );
}
