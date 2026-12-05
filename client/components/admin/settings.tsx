"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Alert, Status } from "@/components/ui/feedback";
import { Field, Select } from "@/components/ui/fields";
import { PasswordInput } from "@/components/ui/password-input";
import { accountRequest, authError } from "@/lib/auth-request";
import { CodeField, RecoveryCodes } from "./identity";

const actions = {
  "admin-password": { label: "Change password", path: "/admin/password" },
  "admin-logout-all": {
    label: "Sign out everywhere",
    path: "/admin/logout-all",
  },
  "admin-recovery-codes": {
    label: "Replace recovery codes",
    path: "/auth/mfa/recovery-codes",
  },
  "admin-re-enroll": {
    label: "Set up a new authenticator",
    path: "/auth/mfa/re-enroll",
  },
} as const;
type Operation = keyof typeof actions;
type Session = {
  id: string;
  current: boolean;
  lastSeenAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
};
type SessionPage = { more: boolean; sessions: Session[] };
const time = (value: string) => new Date(value).toLocaleString();

export function AdminSettings({
  owner,
}: {
  owner: { displayName: string; email: string };
}) {
  const [operation, setOperation] = useState<Operation>("admin-password");
  const [codes, setCodes] = useState<string[]>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [sessions, setSessions] = useState<SessionPage>();
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    void accountRequest<SessionPage>(
      "/admin/sessions?page=" + page,
      "GET",
    ).then(
      (value) => {
        if (active) setSessions(value);
      },
      (cause) => {
        if (active) setError(authError(cause));
      },
    );
    return () => {
      active = false;
    };
  }, [page, refresh]);

  async function revoke(row: Session) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      await accountRequest<void>("/admin/sessions/" + row.id, "DELETE");
      if (row.current) window.location.replace("/studio/sign-in");
      else {
        setRefresh((value) => value + 1);
        setMessage("Session revoked.");
      }
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setPending(true);
    setError("");
    setMessage("");
    try {
      const { proof } = await accountRequest<{ proof: string }>(
        "/admin/reauth",
        "POST",
        {
          operation,
          password: fields.get("password"),
          code: fields.get("code"),
        },
      );
      const result = await accountRequest<{ codes?: string[]; next?: string }>(
        actions[operation].path,
        "POST",
        {
          proof,
          ...(operation === "admin-password"
            ? { newPassword: fields.get("newPassword") }
            : {}),
        },
      );
      form.reset();
      if (result?.codes) setCodes(result.codes);
      else window.location.replace(result?.next ?? "/studio/sign-in");
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setPending(false);
    }
  }

  if (codes) return <RecoveryCodes codes={codes} />;
  return (
    <div className="grid max-w-4xl gap-6">
      <header>
        <h1 className="ds-studio-title">Owner account and security</h1>
        <p className="ds-support mt-2">
          {owner.displayName} · {owner.email}
        </p>
      </header>
      <Status tone="success">Authenticator enrolled</Status>
      {error && <Alert tone="error" title={error} announce />}
      {message && <Alert tone="success" title={message} announce />}
      <section
        aria-labelledby="owner-sessions"
        className="grid gap-3 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="owner-sessions" className="ds-ui-heading">
          Active sessions
        </h2>
        {!sessions && !error && (
          <p className="ds-support" role="status">
            Loading active sessions…
          </p>
        )}
        {sessions && (
          <ul className="grid divide-y divide-border">
            {sessions.sessions.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="grid gap-1">
                  <p className="ds-label">
                    {row.current ? "Current browser" : "Other session"}
                  </p>
                  <p className="ds-support">
                    Last active {time(row.lastSeenAt)}
                  </p>
                  <p className="ds-support">
                    Expires{" "}
                    {time(
                      new Date(
                        Math.min(
                          Date.parse(row.idleExpiresAt),
                          Date.parse(row.absoluteExpiresAt),
                        ),
                      ).toISOString(),
                    )}
                  </p>
                </div>
                <Button
                  variant="outline"
                  disabled={pending}
                  onClick={() => void revoke(row)}
                >
                  {row.current ? "Sign out" : "Revoke session"}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {(page > 1 || sessions?.more) && (
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={page === 1 || pending}
              onClick={() => {
                setSessions(undefined);
                setPage(page - 1);
              }}
            >
              Previous page
            </Button>
            <Button
              disabled={!sessions?.more || pending}
              onClick={() => {
                setSessions(undefined);
                setPage(page + 1);
              }}
            >
              Next page
            </Button>
          </div>
        )}
      </section>
      <section
        aria-labelledby="owner-actions"
        className="grid gap-3 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="owner-actions" className="ds-ui-heading">
          Security actions
        </h2>
        <p id="studio-proof-note" className="ds-support">
          Enter your current password and a fresh authenticator code. If you
          just used a code to sign in, wait for the next one.
        </p>
        <form method="post" onSubmit={submit} className="grid max-w-md gap-4">
          <Field id="studio-operation" label="Action">
            <Select
              id="studio-operation"
              value={operation}
              disabled={pending}
              onChange={(event) =>
                setOperation(event.target.value as Operation)
              }
            >
              {Object.entries(actions).map(([value, action]) => (
                <option value={value} key={value}>
                  {action.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="owner-current-password" label="Current password">
            <PasswordInput
              id="owner-current-password"
              name="password"
              required
              autoComplete="current-password"
            />
          </Field>
          {operation === "admin-password" && (
            <Field
              id="owner-new-password"
              label="New password"
              hint="Use at least 12 characters."
            >
              <PasswordInput
                id="owner-new-password"
                name="newPassword"
                autoComplete="new-password"
                aria-describedby="owner-new-password-hint"
                minLength={12}
                required
              />
            </Field>
          )}
          <CodeField />
          {operation === "admin-re-enroll" && (
            <Alert
              tone="warning"
              title="This ends all Studio sessions and invalidates your old authenticator and recovery codes."
            />
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Verifying…" : actions[operation].label}
          </Button>
        </form>
      </section>
    </div>
  );
}
