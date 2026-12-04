"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/fields";
import { Alert } from "@/components/ui/feedback";
import { CredentialsFields } from "./credentials-fields";

export type IdentityMode = "sign-in" | "sign-up" | "studio" | "mfa";
export type IdentityState =
  "normal" | "loading" | "failure" | "pending" | "expired" | "recovery";

export function IdentityForm({
  mode,
  state = "normal",
}: {
  mode: IdentityMode;
  state?: IdentityState;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const register = mode === "sign-up";
  const reader = register || mode === "sign-in";
  const challenge = mode === "mfa";
  const recovery = challenge && state === "recovery";
  const expired = challenge && state === "expired";
  const loading = state === "loading";
  const pending = register && state === "pending";
  const locked = loading || expired || pending;
  const heading = {
    "sign-in": "Sign in",
    "sign-up": "Create an account",
    studio: "Sign in to Studio",
    mfa: recovery ? "Use a recovery code" : "Two-factor authentication",
  }[mode];

  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    const form = event.currentTarget;
    const inputs = Array.from(form.querySelectorAll("input"));
    const nextErrors = Object.fromEntries(
      inputs
        .filter((input) => !input.validity.valid)
        .map((input) => [input.id, input.validationMessage]),
    );
    const confirm = inputs.find((input) => input.id === "confirm-password");
    if (
      confirm?.value &&
      confirm.value !==
        inputs.find((input) => input.id === "identity-password")?.value
    )
      nextErrors[confirm.id] = "Passwords do not match.";
    const firstInvalid = inputs.find((input) => nextErrors[input.id]);
    // Associate the validation message before moving keyboard focus.
    flushSync(() => {
      setErrors(nextErrors);
      setAttempted(!firstInvalid);
    });
    firstInvalid?.focus();
  }
  function attributes(id: string) {
    return {
      id,
      disabled: locked,
      required: true,
      "aria-invalid": Boolean(errors[id]),
      "aria-describedby": errors[id] ? id + "-error" : undefined,
    };
  }

  return (
    <div className="grid min-w-0 gap-4">
      <h1 className={reader ? "ds-article-title" : "ds-editorial-heading"}>
        {heading}
      </h1>
      <p className="ds-support">
        Development specimen. Use example values. This form does not send
        account information.
      </p>
      {challenge && !expired && (
        <p className="ds-support">
          {recovery
            ? "Enter an example recovery code."
            : "Enter an example six-digit code."}
        </p>
      )}
      {state === "failure" && (
        <Alert
          tone="error"
          title={
            challenge
              ? "The code was invalid or expired"
              : "We could not complete the request"
          }
        >
          Check your details and try again.
        </Alert>
      )}
      {expired && (
        <Alert tone="warning" title="Verification expired">
          <Link href="/studio/sign-in">Return to Studio sign-in</Link>
        </Alert>
      )}
      {pending && (
        <Alert tone="success" title="Verification pending">
          This specimen shows the check-your-email state. No account or email
          was created.
        </Alert>
      )}
      {reader && !pending && (
        <Button variant="outline" disabled>
          Continue with Google
        </Button>
      )}
      {!expired && !pending && (
        <form className="grid min-w-0 gap-4" noValidate onSubmit={validate}>
          {challenge ? (
            <Field
              id="verification-code"
              label={recovery ? "Recovery code" : "Authentication code"}
              error={errors["verification-code"]}
            >
              <Input
                {...attributes("verification-code")}
                inputMode={recovery ? "text" : "numeric"}
                autoComplete="one-time-code"
                pattern={recovery ? undefined : "[0-9]{6}"}
                maxLength={recovery ? undefined : 6}
              />
            </Field>
          ) : (
            <CredentialsFields
              register={register}
              disabled={locked}
              errors={errors}
            />
          )}
          <Button type="submit" disabled={locked} loading={loading}>
            {challenge ? "Verify code" : heading}
          </Button>
          {loading && (
            <p role="status" className="ds-support">
              Checking details…
            </p>
          )}
          {attempted && (
            <Alert tone="info" announce title="Form fields checked">
              Account actions are unavailable in this specimen.
            </Alert>
          )}
        </form>
      )}
      {reader &&
        (register ? (
          <Link href="/sign-in" className="ds-label w-fit">
            Sign in
          </Link>
        ) : (
          <Link href="/sign-up" className="ds-label w-fit">
            Create an account
          </Link>
        ))}
      {challenge && !expired && (
        <Link
          className="ds-label w-fit"
          href={recovery ? "/studio/mfa" : "/studio/mfa?specimen=recovery"}
        >
          {recovery ? "Use an authenticator code" : "Use a recovery code"}
        </Link>
      )}
    </div>
  );
}
