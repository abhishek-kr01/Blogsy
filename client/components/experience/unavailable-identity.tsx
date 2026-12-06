import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CredentialsFields } from "./credentials-fields";

export function UnavailableIdentity({
  mode,
}: {
  mode: "sign-in" | "sign-up" | "studio";
}) {
  const register = mode === "sign-up";
  const studio = mode === "studio";
  const title = register
    ? "Create an account"
    : studio
      ? "Sign in to Studio"
      : "Sign in";
  return (
    <div className="grid min-w-0 gap-4">
      <h1 className={studio ? "ds-editorial-heading" : "ds-article-title"}>
        {title}
      </h1>
      <p className="ds-support">
        {register
          ? "Reader registration is not available yet."
          : studio
            ? "Administrator sign-in is not available yet."
            : "Reader sign-in is not available yet."}
      </p>
      {!studio && (
        <Button variant="outline" disabled>
          Continue with Google
        </Button>
      )}
      <CredentialsFields register={register} disabled />
      <Button disabled>{title}</Button>
      {!studio &&
        (register ? (
          <Link href="/sign-in" className="ds-label w-fit">
            Sign in
          </Link>
        ) : (
          <Link href="/sign-up" className="ds-label w-fit">
            Create an account
          </Link>
        ))}
    </div>
  );
}
