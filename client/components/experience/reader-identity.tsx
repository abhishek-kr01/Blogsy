"use client";

import {
  emailInput,
  loginInput,
  registerInput,
  resetInput,
  safeReaderReturn,
  verificationToken,
  verifyInput,
} from "@blogsy/shared";
import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/fields";
import { Alert } from "@/components/ui/feedback";
import { PasswordInput } from "@/components/ui/password-input";
import { authError, authRequest } from "@/lib/auth-request";
import { CredentialsFields } from "./credentials-fields";
import styles from "./reader-identity.module.css";

type Mode =
  "sign-in" | "sign-up" | "verify-email" | "forgot-password" | "reset-password";
const headings: Record<Mode, string> = {
  "sign-in": "Sign in",
  "sign-up": "Create an account",
  "verify-email": "Verify your email",
  "forgot-password": "Forgot password",
  "reset-password": "Reset your password",
};
const titles: Record<Mode, string> = {
  "sign-in": "Sign in",
  "sign-up": "Create an account",
  "verify-email": "Verify email address",
  "forgot-password": "Request reset link",
  "reset-password": "Set new password",
};
const fieldIds: Record<string, string> = {
  displayName: "reader-name",
  email: "identity-email",
  password: "identity-password",
  newPassword: "identity-password",
};
const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};

export function ReaderIdentity({
  mode,
  returnTo,
  googleEnabled = false,
  googleOutcome,
}: {
  mode: Mode;
  returnTo?: string;
  googleEnabled?: boolean;
  googleOutcome?: string;
}) {
  const fragment = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );
  const token = new URLSearchParams(fragment.slice(1)).get("token") ?? "";
  const hasToken = verificationToken.safeParse(token).success;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submissionFeedback, setFeedback] = useState<{
    fragment: string;
    success: boolean;
    message: string;
  }>();
  const feedback =
    submissionFeedback?.fragment === fragment ? submissionFeedback : undefined;
  const [pending, setPending] = useState(false);
  const signIn = mode === "sign-in";
  const signUp = mode === "sign-up";
  const verify = mode === "verify-email";
  const reset = mode === "reset-password";
  const tokenAction = (verify || reset) && hasToken;
  const completed = feedback?.success === true;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const value = (id: string) =>
      form.querySelector<HTMLInputElement>("#" + id)?.value ?? "";
    const email = value("identity-email");
    const password = value("identity-password");
    const parsed = signIn
      ? loginInput.safeParse({ email, password, returnTo })
      : signUp
        ? registerInput.safeParse({
            email,
            password,
            displayName: value("reader-name"),
          })
        : reset
          ? resetInput.safeParse({ token, newPassword: password })
          : tokenAction
            ? verifyInput.safeParse({ token, password })
            : emailInput.safeParse({ email });
    const invalid: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const id = fieldIds[String(issue.path[0])];
        if (id && !invalid[id]) invalid[id] = issue.message;
      }
    }
    if ((signUp || reset) && password !== value("confirm-password"))
      invalid["confirm-password"] = "Passwords do not match.";
    if (
      signUp &&
      !form.querySelector<HTMLInputElement>("#accept-terms")?.checked
    )
      invalid["accept-terms"] = "Agree to the terms to continue.";
    const firstInvalid = [
      ...form.querySelectorAll<HTMLInputElement>("input"),
    ].find((input) => invalid[input.id]);
    flushSync(() => {
      setErrors(invalid);
      setFeedback(undefined);
    });
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }
    if (!parsed.success || pending) return;
    setPending(true);
    try {
      if (signIn) {
        const login = await authRequest<{ returnTo: string }>(
          "login",
          parsed.data,
        );
        window.location.assign(safeReaderReturn(login.returnTo));
        return;
      }
      const action = signUp
        ? "register"
        : verify && !hasToken
          ? "resend-verification"
          : mode;
      await authRequest(action, parsed.data);
      if (window.location.hash !== fragment) return;
      if (tokenAction) {
        window.history.replaceState(null, "", window.location.pathname);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }
      const message =
        signUp || (verify && !hasToken)
          ? "If this address can be verified, we’ll send a link to confirm it."
          : verify
            ? "Your email is verified. You can sign in."
            : reset
              ? "Your password was reset and existing sessions were signed out."
              : "If an eligible account exists, we’ll send a password reset link.";
      setFeedback({
        fragment: tokenAction ? "" : fragment,
        success: true,
        message,
      });
    } catch (error) {
      setFeedback({ fragment, success: false, message: authError(error) });
    } finally {
      setPending(false);
    }
  }

  function attributes(id: string, hint?: string) {
    return {
      id,
      required: true,
      disabled: pending,
      "aria-invalid": errors[id] ? true : undefined,
      "aria-describedby":
        [hint, errors[id] && id + "-error"].filter(Boolean).join(" ") ||
        undefined,
    };
  }

  return (
    <div className="grid min-w-0 gap-4">
      <h1 className="ds-article-title">{headings[mode]}</h1>
      {signIn && (
        <p className="ds-support">
          Use your verified email address to sign in.
        </p>
      )}
      {(signIn || signUp) &&
        (googleEnabled ? (
          <form action="/api/v1/auth/google/start" method="get">
            <input
              type="hidden"
              name="returnTo"
              value={safeReaderReturn(returnTo)}
            />
            <Button
              type="submit"
              variant="outline"
              className={`${styles.googleButton} w-full border-[#747775] bg-white px-3 text-[#1f1f1f] hover:bg-[#f2f2f2] dark:border-[#8e918f] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#262627] [&>span]:gap-2.5`}
            >
              <Image
                src="/google-signin-g.png"
                alt=""
                width={18}
                height={18}
                className="size-[18px] shrink-0 object-contain"
                unoptimized
              />
              Continue with Google
            </Button>
          </form>
        ) : (
          <p className="ds-support">
            Google sign-in is unavailable. You can use email and password.
          </p>
        ))}
      {googleOutcome === "linked" && (
        <Alert tone="success">
          Google is linked. Sign in again to continue.
        </Alert>
      )}
      {googleOutcome === "deleted" && (
        <Alert tone="success">
          You’ve been signed out. Your deletion request was accepted and account
          cleanup is in progress.
        </Alert>
      )}
      {googleOutcome === "cancelled" && (
        <Alert tone="info">
          Google sign-in was cancelled. You can try again.
        </Alert>
      )}
      {googleOutcome &&
        ["failed", "unavailable", "invalid"].includes(googleOutcome) && (
          <Alert tone="error">
            Google sign-in could not finish. Try again or use email and
            password.
          </Alert>
        )}
      {verify && !completed && (
        <p className="ds-support">
          {hasToken
            ? "Enter the password you chose when you registered."
            : "Request a new verification link if you haven’t received one."}
        </p>
      )}
      {verify && token && !hasToken && !completed && (
        <Alert tone="warning" title="Verification link is invalid">
          Request a new link to verify your address.
        </Alert>
      )}
      {mode === "forgot-password" && !completed && (
        <p className="ds-support">
          Enter the email address you use for Blogsy.
        </p>
      )}
      {reset && !hasToken && !completed && (
        <Alert tone="warning" title="Reset link needed">
          Use the link from your email or request a new one.
        </Alert>
      )}
      {feedback && (
        <Alert announce tone={feedback.success ? "success" : "error"}>
          {feedback.message}
        </Alert>
      )}
      {!completed && (!reset || hasToken) && (
        <form method="post" noValidate className="grid gap-4" onSubmit={submit}>
          {signIn || signUp ? (
            <CredentialsFields
              register={signUp}
              disabled={pending}
              errors={errors}
              live
            />
          ) : reset ? (
            <>
              <Field
                id="identity-password"
                label="New password"
                hint="Use 12 to 128 characters."
                error={errors["identity-password"]}
              >
                <PasswordInput
                  {...attributes("identity-password", "identity-password-hint")}
                  autoComplete="new-password"
                />
              </Field>
              <Field
                id="confirm-password"
                label="Confirm new password"
                error={errors["confirm-password"]}
              >
                <PasswordInput
                  {...attributes("confirm-password")}
                  autoComplete="new-password"
                />
              </Field>
            </>
          ) : tokenAction ? (
            <Field
              id="identity-password"
              label="Registration password"
              error={errors["identity-password"]}
            >
              <PasswordInput
                {...attributes("identity-password")}
                autoComplete="current-password"
              />
            </Field>
          ) : (
            <Field
              id="identity-email"
              label="Email address"
              error={errors["identity-email"]}
            >
              <Input
                {...attributes("identity-email")}
                autoComplete="email"
                type="email"
              />
            </Field>
          )}
          <Button type="submit" loading={pending} disabled={pending}>
            {verify && !hasToken ? "Send verification link" : titles[mode]}
          </Button>
          {pending && (
            <p role="status" className="ds-support">
              Submitting…
            </p>
          )}
        </form>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {signIn ? (
          <>
            <Link className="ds-label underline" href="/sign-up">
              Create an account
            </Link>
            <Link className="ds-label underline" href="/forgot-password">
              Forgot password?
            </Link>
          </>
        ) : (
          <Link className="ds-label underline" href="/sign-in">
            Sign in
          </Link>
        )}
        {(signIn || (signUp && completed)) && (
          <Link className="ds-label underline" href="/verify-email">
            Resend verification
          </Link>
        )}
        {reset && !completed && (
          <Link className="ds-label underline" href="/forgot-password">
            Request a new reset link
          </Link>
        )}
        {verify && tokenAction && !completed && (
          <Link
            className="ds-label underline"
            href="/verify-email"
            onClick={() => {
              window.history.replaceState(null, "", window.location.pathname);
              window.dispatchEvent(new HashChangeEvent("hashchange"));
              setFeedback(undefined);
            }}
          >
            Request a new verification link
          </Link>
        )}
        {verify && tokenAction && !completed && (
          <Link className="ds-label underline" href="/forgot-password">
            Reset your password
          </Link>
        )}
      </div>
    </div>
  );
}
