"use client";

import type { ReaderAccount } from "@blogsy/shared";
import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/fields";
import { PasswordInput } from "@/components/ui/password-input";
import {
  accountRequest,
  authError,
  AuthRequestError,
} from "@/lib/auth-request";

type MethodInfo = { password: boolean; google: { email: string } | null };
type SessionList = {
  more: boolean;
  sessions: {
    id: string;
    current: boolean;
    issuedAt: string;
    lastSeenAt: string;
    idleExpiresAt: string;
    absoluteExpiresAt: string;
  }[];
};
type Operation = "email" | "delete" | "link" | "logout-all";
const time = (value: string) => new Date(value).toLocaleString();

function Panel({
  title,
  id,
  children,
}: {
  title: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="grid gap-4 rounded-lg border border-border bg-card p-5 sm:p-7"
    >
      <h2 className="ds-editorial-heading">{title}</h2>
      {children}
    </section>
  );
}

function SettingsForm({
  label,
  onSubmit,
  children,
  destructive,
}: {
  label: string;
  onSubmit: (fields: FormData) => Promise<string | void>;
  children?: ReactNode;
  destructive?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    error: boolean;
  }>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setFeedback(undefined);
    try {
      const message = await onSubmit(fields);
      for (const field of form.querySelectorAll<HTMLInputElement>(
        "input[type=password]",
      ))
        field.value = "";
      if (message) setFeedback({ message, error: false });
    } catch (error) {
      setFeedback({ message: authError(error), error: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      method="post"
      onSubmit={submit}
      className="grid gap-3"
      autoComplete="off"
    >
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        {children}
        <Button
          type="submit"
          variant={destructive ? "destructive" : "outline"}
          loading={busy}
          className="w-fit"
        >
          {label}
        </Button>
      </fieldset>
      {feedback && (
        <Alert announce tone={feedback.error ? "error" : "success"}>
          {feedback.message}
        </Alert>
      )}
    </form>
  );
}

function PasswordField({
  id,
  label,
  name,
  fresh = false,
}: {
  id: string;
  label: string;
  name: string;
  fresh?: boolean;
}) {
  return (
    <Field
      id={id}
      label={label}
      hint={fresh ? "Use 12 to 128 characters." : undefined}
    >
      <PasswordInput
        id={id}
        name={name}
        required
        autoComplete={fresh ? "new-password" : "current-password"}
        aria-describedby={fresh ? id + "-hint" : undefined}
        minLength={fresh ? 12 : undefined}
      />
    </Field>
  );
}
const field = (fields: FormData, name: string) =>
  String(fields.get(name) ?? "");

export function AccountSettings({
  account,
  googleEnabled,
  googleOutcome,
  confirmed,
}: {
  account: ReaderAccount;
  googleEnabled: boolean;
  googleOutcome?: string;
  confirmed?: string;
}) {
  const [name, setName] = useState(account.displayName);
  const [methods, setMethods] = useState<MethodInfo>();
  const [sessions, setSessions] = useState<SessionList>();
  const [failure, setFailure] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    let active = true;
    void accountRequest<MethodInfo>("/me/auth-methods", "GET")
      .then((value) => {
        if (active) setMethods(value);
      })
      .catch((error) => {
        if (active) setFailure(authError(error));
      });
    void accountRequest<SessionList>("/me/sessions?page=" + page, "GET")
      .then((value) => {
        if (active) setSessions(value);
      })
      .catch((error) => {
        if (active) setFailure(authError(error));
      });
    return () => {
      active = false;
    };
  }, [page]);

  async function proofFor(operation: Operation, fields: FormData) {
    if (confirmed === operation && methods?.google) return {};
    const proof = await accountRequest<{ proof: string }>(
      "/me/reauth",
      "POST",
      { operation, password: field(fields, "proofPassword") },
    );
    return { proof: proof.proof };
  }
  function confirmation(operation: Operation) {
    if (confirmed === operation && methods?.google)
      return (
        <p className="ds-support">
          Google identity confirmed for this action. Complete it before the
          confirmation expires.
        </p>
      );
    if (methods?.password)
      return (
        <PasswordField
          id={operation + "-proof"}
          label="Current password"
          name="proofPassword"
        />
      );
    return null;
  }
  function googleProof(operation: Operation) {
    if (
      !googleEnabled ||
      !methods?.google ||
      methods.password ||
      confirmed === operation
    )
      return null;
    return (
      <SettingsForm
        label="Confirm identity with Google"
        onSubmit={async () => {
          const result = await accountRequest<{ url: string }>(
            "/me/reauth",
            "POST",
            { operation },
          );
          window.location.assign(result.url);
        }}
      />
    );
  }
  const canConfirm = (operation: Operation) =>
    !!methods?.password || (!!methods?.google && confirmed === operation);

  return (
    <div className="grid gap-6">
      <Panel title="Account settings">
        <span
          aria-hidden="true"
          className="grid size-12 place-items-center rounded-full bg-muted font-semibold"
        >
          {name
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => Array.from(part)[0])
            .join("")
            .toUpperCase()}
        </span>
        <p className="ds-support wrap-anywhere">{account.email} · Verified</p>
        <SettingsForm
          label="Save profile"
          onSubmit={async (fields) => {
            const saved = await accountRequest<ReaderAccount>("/me", "PATCH", {
              displayName: field(fields, "displayName"),
              bio: field(fields, "bio"),
            });
            setName(saved.displayName);
            return "Profile saved.";
          }}
        >
          <Field id="profile-name" label="Display name">
            <Input
              id="profile-name"
              name="displayName"
              defaultValue={account.displayName}
              required
              maxLength={80}
            />
          </Field>
          <Field id="profile-bio" label="Bio">
            <Textarea
              id="profile-bio"
              name="bio"
              defaultValue={account.bio ?? ""}
              maxLength={500}
            />
          </Field>
        </SettingsForm>
        <p className="ds-support">
          Avatar uploads, reading history, and notification and newsletter
          preferences are unavailable here.
        </p>
      </Panel>

      {failure && (
        <Alert announce tone="error">
          {failure}
        </Alert>
      )}
      <Panel title="Sign-in methods" id="google">
        {!methods && !failure && <p role="status">Loading sign-in methods…</p>}
        {methods && (
          <p className="ds-support wrap-anywhere">
            {methods.password
              ? "Password enabled."
              : "This account uses Google for password management."}{" "}
            {methods.google
              ? "Google linked as " + methods.google.email + "."
              : "Google is not linked."}
          </p>
        )}
        {googleOutcome &&
          ["cancelled", "failed", "invalid", "unavailable"].includes(
            googleOutcome,
          ) && (
            <Alert announce tone="error">
              Google confirmation did not finish. Try again from this page.
            </Alert>
          )}
        {googleEnabled && methods?.password && !methods.google && (
          <SettingsForm
            label="Link Google sign-in"
            onSubmit={async (fields) => {
              const result = await accountRequest<{ url: string }>(
                "/auth/google/link/start",
                "POST",
                await proofFor("link", fields),
              );
              window.location.assign(result.url);
            }}
          >
            {confirmation("link")}
          </SettingsForm>
        )}
        {!googleEnabled && (
          <p className="ds-support">
            Google sign-in is unavailable in this environment.
          </p>
        )}
        {methods?.password && (
          <SettingsForm
            label="Change password"
            onSubmit={async (fields) => {
              await accountRequest("/me/password", "POST", {
                currentPassword: field(fields, "currentPassword"),
                newPassword: field(fields, "newPassword"),
              });
              window.location.assign("/sign-in");
            }}
          >
            <PasswordField
              id="password-current"
              name="currentPassword"
              label="Current password"
            />
            <PasswordField
              id="password-new"
              name="newPassword"
              label="New password"
              fresh
            />
          </SettingsForm>
        )}
      </Panel>

      <Panel title="Email address">
        <p className="ds-support">
          Your current email stays active until you confirm the new address.
        </p>
        {googleProof("email")}
        {canConfirm("email") && (
          <SettingsForm
            label="Request email change"
            onSubmit={async (fields) => {
              await accountRequest("/me/email/change", "POST", {
                newEmail: field(fields, "newEmail"),
                ...(await proofFor("email", fields)),
              });
              return "Check the new address for a confirmation link.";
            }}
          >
            <Field id="new-email" label="New email address">
              <Input
                id="new-email"
                name="newEmail"
                type="email"
                autoComplete="email"
                required
              />
            </Field>
            {confirmation("email")}
          </SettingsForm>
        )}
      </Panel>

      <Panel title="Active sessions">
        {!sessions && !failure && <p role="status">Loading sessions…</p>}
        {sessions && (
          <ul className="grid gap-3">
            {sessions.sessions.map((session) => (
              <li
                key={session.id}
                className="grid gap-2 rounded-md border border-border p-3"
              >
                <p className="ds-label">
                  {session.current ? "Current session" : "Other session"}
                </p>
                <p className="ds-support">
                  Created {time(session.issuedAt)} · Last active{" "}
                  {time(session.lastSeenAt)} · Expires{" "}
                  {time(session.idleExpiresAt)}
                </p>
                <SettingsForm
                  label={
                    session.current
                      ? "Sign out of this session"
                      : "Revoke session"
                  }
                  onSubmit={async () => {
                    await accountRequest(
                      "/me/sessions/" + session.id,
                      "DELETE",
                    );
                    if (session.current) window.location.assign("/sign-in");
                    else
                      setSessions(
                        await accountRequest<SessionList>(
                          "/me/sessions?page=" + page,
                          "GET",
                        ),
                      );
                  }}
                />
              </li>
            ))}
          </ul>
        )}
        {(page > 1 || sessions?.more) && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous page
            </Button>
            <Button
              variant="outline"
              disabled={!sessions?.more}
              onClick={() => setPage(page + 1)}
            >
              Next page
            </Button>
          </div>
        )}
        {googleProof("logout-all")}
        {canConfirm("logout-all") && (
          <SettingsForm
            label="Sign out everywhere"
            onSubmit={async (fields) => {
              await accountRequest(
                "/auth/logout-all",
                "POST",
                await proofFor("logout-all", fields),
              );
              window.location.assign("/sign-in");
            }}
          >
            {confirmation("logout-all")}
          </SettingsForm>
        )}
      </Panel>

      <Panel title="Delete account">
        <p className="ds-support">
          Deletion signs out all sessions immediately and queues account
          cleanup. Backups follow the service retention process.
        </p>
        {googleProof("delete")}
        {canConfirm("delete") && (
          <SettingsForm
            label="Request account deletion"
            destructive
            onSubmit={async (fields) => {
              await accountRequest("/me", "DELETE", {
                confirmation: field(fields, "confirmation"),
                ...(await proofFor("delete", fields)),
              });
              window.location.assign("/sign-in?google=deleted");
            }}
          >
            <Field id="delete-confirmation" label="Type DELETE to confirm">
              <Input
                id="delete-confirmation"
                name="confirmation"
                pattern="DELETE"
                required
              />
            </Field>
            {confirmation("delete")}
          </SettingsForm>
        )}
      </Panel>
    </div>
  );
}

export function ConfirmEmailChange() {
  const [done, setDone] = useState(false);
  return (
    <section className="grid gap-4">
      <h1 className="ds-article-title">Confirm email change</h1>
      {done ? (
        <Alert tone="success" announce>
          Email changed. Sign in again using your new address.
        </Alert>
      ) : (
        <SettingsForm
          label="Confirm new email address"
          onSubmit={async () => {
            const token = new URLSearchParams(
              window.location.hash.slice(1),
            ).get("token");
            if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token))
              throw new AuthRequestError(
                "INVALID_LINK",
                "Open the confirmation link sent to your new address.",
              );
            await accountRequest("/me/email/confirm", "POST", { token });
            window.history.replaceState(null, "", window.location.pathname);
            setDone(true);
          }}
        />
      )}
      <Link className="ds-label underline" href="/sign-in">
        Sign in
      </Link>
    </section>
  );
}
