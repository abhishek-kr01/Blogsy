"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/fields";
import { PasswordInput } from "@/components/ui/password-input";
import {
  accountRequest,
  AuthRequestError,
  authError,
  authRequest,
} from "@/lib/auth-request";

export function CodeField({ recovery = false }: { recovery?: boolean }) {
  return (
    <Field
      id="studio-code"
      label={recovery ? "Recovery code" : "Authentication code"}
    >
      <Input
        id="studio-code"
        name="code"
        required
        type="text"
        inputMode={recovery ? "text" : "numeric"}
        autoComplete={recovery ? "off" : "one-time-code"}
        autoCapitalize="none"
        spellCheck={false}
        maxLength={recovery ? 22 : 6}
        pattern={recovery ? "[A-Za-z0-9_\\-]{22}" : "[0-9]{6}"}
      />
    </Field>
  );
}

export function RecoveryCodes({ codes }: { codes: string[] }) {
  const [saved, setSaved] = useState(false);
  return (
    <section aria-labelledby="recovery-heading" className="grid gap-4">
      <h2
        id="recovery-heading"
        className="ds-editorial-heading"
        tabIndex={-1}
        ref={(el) => el?.focus()}
      >
        Save your recovery codes
      </h2>
      <p className="ds-support">
        Store these single-use codes offline or in your password manager. This
        is the only time Blogsy will show them. You still need your Studio
        password to use one.
      </p>
      <ul className="ds-code grid gap-2 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <label className="ds-label flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={saved}
          onChange={(event) => setSaved(event.target.checked)}
        />
        I saved my recovery codes
      </label>
      <Button
        disabled={!saved}
        onClick={() => window.location.replace("/studio")}
      >
        Continue to Studio
      </Button>
    </section>
  );
}

export function AdminSignIn({ available }: { available: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const { next } = await authRequest<{
        next: "/studio/mfa/enroll" | "/studio/mfa";
      }>("login", {
        intent: "studio",
        email: fields.get("email"),
        password: fields.get("password"),
      });
      window.location.replace(next);
    } catch (cause) {
      setError(authError(cause));
      setPending(false);
    }
  }
  return (
    <section className="grid gap-5">
      <header>
        <h1 className="ds-editorial-heading">Sign in to Studio</h1>
        <p className="ds-support mt-2">
          Use your owner account and authenticator to access Studio.
        </p>
      </header>
      {available ? (
        <form method="post" className="grid gap-4" onSubmit={submit}>
          <Field id="studio-email" label="Email address">
            <Input
              id="studio-email"
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
            />
          </Field>
          <Field id="studio-password" label="Password">
            <PasswordInput
              id="studio-password"
              name="password"
              autoComplete="current-password"
              required
            />
          </Field>
          {error && <Alert tone="error" title={error} announce />}
          <Button type="submit" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      ) : (
        <Alert title="Studio sign-in is unavailable." />
      )}
      <p className="ds-support">
        If you lose access, follow the offline owner recovery procedure.
      </p>
    </section>
  );
}

export function AdminMfa({ enroll = false }: { enroll?: boolean }) {
  const [stage, setStage] = useState<
    "loading" | "ready" | "closed" | "unavailable"
  >("loading");
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [setup, setSetup] = useState<{ image: string; secret: string }>();
  const [codes, setCodes] = useState<string[]>();
  const [recovery, setRecovery] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void accountRequest<{ phase: string; setupIssued: boolean }>(
      "/auth/mfa/status",
      "GET",
    ).then(
      (status) => {
        if (!active) return;
        if (
          status.phase !== (enroll ? "enroll" : "verify") ||
          (enroll && status.setupIssued)
        ) {
          setStage("closed");
          return;
        }
        setStage("ready");
      },
      (cause: unknown) => {
        if (!active) return;
        setStage(
          cause instanceof AuthRequestError &&
            cause.code === "MFA_CHALLENGE_REQUIRED"
            ? "closed"
            : "unavailable",
        );
      },
    );
    return () => {
      active = false;
    };
  }, [enroll, statusAttempt]);

  async function start() {
    setPending(true);
    setError("");
    try {
      setSetup(
        await authRequest<{ image: string; secret: string }>("mfa/enroll", {}),
      );
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setPending(false);
    }
  }

  async function cancel() {
    setPending(true);
    setError("");
    try {
      await authRequest("mfa/cancel", {});
      window.location.replace("/studio/sign-in");
    } catch (cause) {
      setError(authError(cause));
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    setPending(true);
    setError("");
    try {
      const result = await authRequest<{ codes?: string[] }>(
        enroll ? "mfa/confirm" : "mfa/verify",
        { code, ...(recovery ? { recovery: true } : {}) },
      );
      if (result.codes) {
        setSetup(undefined);
        setCodes(result.codes);
      } else window.location.replace("/studio");
    } catch (cause) {
      if (
        cause instanceof AuthRequestError &&
        cause.code === "MFA_CHALLENGE_REQUIRED"
      ) {
        setStage("closed");
      } else {
        setError(
          recovery &&
            cause instanceof AuthRequestError &&
            cause.code === "INVALID_MFA"
            ? "That recovery code could not be accepted. Try another unused code."
            : authError(cause),
        );
      }
    } finally {
      setPending(false);
    }
  }

  if (codes) return <RecoveryCodes codes={codes} />;
  return (
    <section className="grid gap-5">
      <header>
        <h1 className="ds-editorial-heading">
          {enroll
            ? "Set up two-factor authentication"
            : "Two-factor authentication"}
        </h1>
        <p className="ds-support mt-2">
          {enroll
            ? "Scan the setup QR or enter the manual key in your authenticator app."
            : recovery
              ? "Enter one of the recovery codes you saved. Each code works once."
              : "Enter the current six-digit code from your authenticator app."}
        </p>
      </header>
      {stage === "loading" && (
        <p role="status" className="ds-support">
          Checking verification…
        </p>
      )}
      {stage === "closed" && (
        <Alert
          title={
            enroll
              ? "Setup is no longer available. Sign in again to restart."
              : "This verification session has expired. Sign in again to restart."
          }
          announce
        />
      )}
      {stage === "unavailable" && (
        <Alert
          tone="error"
          title="Could not check your verification session."
          announce
        >
          <Button
            variant="outline"
            onClick={() => {
              setStage("loading");
              setStatusAttempt((attempt) => attempt + 1);
            }}
          >
            Try again
          </Button>
        </Alert>
      )}
      {stage === "ready" && enroll && !setup && (
        <Button disabled={pending} onClick={() => void start()}>
          {pending ? "Preparing…" : "Show setup key"}
        </Button>
      )}
      {setup && (
        <div className="grid gap-3">
          <Image
            src={setup.image}
            width={280}
            height={280}
            unoptimized
            alt="Authenticator setup QR code"
            className="h-auto w-full max-w-64 rounded bg-white"
          />
          <p className="ds-support">Manual setup key</p>
          <code className="break-all rounded border border-border bg-card p-3">
            {setup.secret}
          </code>
        </div>
      )}
      {stage === "ready" && (!enroll || setup) && (
        <form method="post" className="grid gap-4" onSubmit={submit}>
          <CodeField key={String(recovery)} recovery={recovery} />
          <Button type="submit" disabled={pending}>
            {pending
              ? "Verifying…"
              : recovery
                ? "Verify recovery code"
                : "Verify"}
          </Button>
        </form>
      )}
      {error && <Alert tone="error" title={error} announce />}
      <div className="flex flex-wrap items-center gap-3">
        {stage === "ready" && !enroll && (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setRecovery(!recovery);
              setError("");
            }}
          >
            {recovery ? "Use authenticator code" : "Use recovery code"}
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() => void cancel()}
        >
          Back to sign in
        </Button>
      </div>
    </section>
  );
}
