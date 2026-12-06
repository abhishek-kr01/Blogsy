"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/fields";
import { Alert, EmptyState, Status } from "@/components/ui/feedback";
import { accountRequest, authError } from "@/lib/auth-request";

export const label = (value: string) =>
  value ? value[0] + value.slice(1).toLowerCase().replaceAll("_", " ") : "";
export function useCollection<T>(url: string | null) {
  const [result, setResult] = useState<{
    url: string;
    version: number;
    data?: T;
    error?: string;
  }>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!url) return;
    let active = true;
    void accountRequest<T>(url, "GET").then(
      (data) => {
        if (active) setResult({ url, version, data });
      },
      (cause) => {
        if (active)
          setResult((previous) => ({
            url,
            version,
            data: previous?.url === url ? previous.data : undefined,
            error: authError(cause),
          }));
      },
    );
    return () => {
      active = false;
    };
  }, [url, version]);
  const current = result?.url === url ? result : undefined;
  return {
    data: current?.data,
    error: current?.version === version ? current.error : undefined,
    refresh: () => setVersion((n) => n + 1),
  };
}
export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};
export function CollectionState({
  error,
  loading,
  retry,
}: {
  error?: string;
  loading: boolean;
  retry: () => void;
}) {
  return error ? (
    <Alert tone="error" title={error} announce>
      <Button variant="outline" onClick={retry}>
        Retry
      </Button>
    </Alert>
  ) : loading ? (
    <p role="status" className="ds-support">
      Loading…
    </p>
  ) : null;
}
export function Pages({
  page,
  total,
  choose,
  limit = 20,
}: {
  page: number;
  total: number;
  choose: (page: number) => void;
  limit?: number;
}) {
  if (page === 1 && total <= limit) return null;
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        disabled={page === 1}
        onClick={() => choose(page - 1)}
      >
        Previous page
      </Button>
      <span className="ds-meta">Page {page}</span>
      <Button
        variant="outline"
        disabled={page * limit >= total || page >= 250}
        onClick={() => choose(page + 1)}
      >
        Next page
      </Button>
    </nav>
  );
}
const kinds = [
  "ARTICLE_REQUEST",
  "CORRECTION",
  "CONTENT_IMPROVEMENT",
  "FEATURE_REQUEST",
  "BUG",
  "GENERAL",
];
const statuses = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "ACCEPTED",
  "IN_PROGRESS",
  "RESOLVED",
  "DECLINED",
];
type Suggestion = {
  id: string;
  type: string;
  title: string;
  message: string;
  status: string;
  version: number;
  articleId?: string;
  articleUnavailable?: boolean;
  ideaId?: string;
  responses: { message: string; date: string }[];
};
type Contact = {
  id: string;
  subject: string;
  message: string;
  email: string;
  name?: string;
  kind: string;
  status: string;
  createdAt: string;
};
function SuggestionDetail({ item }: { item: Suggestion }) {
  return (
    <>
      <p className="ds-meta">{label(item.type)}</p>
      <p className="whitespace-pre-wrap break-words">{item.message}</p>
      {item.articleId && (
        <p className="ds-support">
          {item.articleUnavailable
            ? "The linked article is unavailable."
            : "Linked to an article when submitted."}
        </p>
      )}
      <Status>{label(item.status)}</Status>
      {item.responses.length > 0 && (
        <ol aria-label="Private author responses" className="grid gap-3">
          {item.responses.map((response, index) => (
            <li
              key={response.date + index}
              className="border-s-2 border-border ps-3"
            >
              <p className="ds-label">Author response</p>
              <p className="whitespace-pre-wrap break-words">
                {response.message}
              </p>
              <time className="ds-meta" dateTime={response.date}>
                {response.date.slice(0, 10)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
export function Suggestions({
  item,
  articleId,
}: {
  item?: string;
  articleId?: string;
}) {
  const [page, setPage] = useState(1);
  const list = useCollection<Page<Suggestion>>(
    "/me/library/suggestions?page=" + page,
  );
  const selected = useCollection<Suggestion>(
    item ? "/me/suggestions/" + item : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await accountRequest("/feedback", "POST", {
        type: fields.get("type"),
        title: fields.get("title"),
        message: fields.get("message"),
        ...(articleId ? { articleId } : {}),
      });
      form.reset();
      setMessage("Suggestion submitted privately.");
      setPage(1);
      list.refresh();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="grid gap-5">
      <h2 className="ds-editorial-heading">My suggestions</h2>
      {item && (
        <section className="grid min-w-0 gap-2 rounded-lg border border-border bg-card p-4">
          <CollectionState
            error={selected.error}
            loading={!selected.data}
            retry={selected.refresh}
          />
          {selected.data && (
            <>
              <h3 className="ds-ui-heading">{selected.data.title}</h3>
              <SuggestionDetail item={selected.data} />
            </>
          )}
          <Link href="/my-library/suggestions" className="underline">
            Back to my suggestions
          </Link>
        </section>
      )}
      <form className="grid max-w-lg gap-3" onSubmit={submit} method="post">
        <h3 className="ds-ui-heading">
          {articleId
            ? "Send a suggestion about this article"
            : "Send a private suggestion"}
        </h3>
        <Field id="suggestion-type" label="Type">
          <Select id="suggestion-type" name="type">
            {kinds.map((kind) => (
              <option key={kind} value={kind}>
                {label(kind)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="suggestion-title" label="Title">
          <Input id="suggestion-title" name="title" maxLength={160} required />
        </Field>
        <Field id="suggestion-message" label="Suggestion">
          <Textarea
            id="suggestion-message"
            name="message"
            rows={4}
            maxLength={4000}
            required
          />
        </Field>
        <Button type="submit" disabled={busy} className="w-fit">
          {busy ? "Submitting…" : "Submit suggestion"}
        </Button>
        {error && <Alert tone="error" title={error} announce />}
        {message && <p role="status">{message}</p>}
      </form>
      <CollectionState
        error={list.error}
        loading={!list.data}
        retry={list.refresh}
      />
      {list.data && (
        <>
          {!list.data.items.length && (
            <EmptyState title="No suggestions yet">
              Your submissions and author responses appear here.
            </EmptyState>
          )}
          <ul className="grid gap-2">
            {list.data.items.map((row) => (
              <li
                key={row.id}
                className="grid gap-2 border-b border-border py-3"
              >
                <Link
                  className="underline"
                  href={"/my-library/suggestions?item=" + row.id}
                >
                  {row.title}
                </Link>
                <Status>{label(row.status)}</Status>
              </li>
            ))}
          </ul>
          <Pages page={page} total={list.data.total} choose={setPage} />
        </>
      )}
    </section>
  );
}
export function StudioFeedback({
  item,
  contact = false,
}: {
  item?: string;
  contact?: boolean;
}) {
  const base = contact ? "/admin/contact" : "/admin/feedback";
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const filter = new URLSearchParams({
    page: String(page),
    ...(status ? { status } : {}),
    ...(kind && !contact ? { type: kind } : {}),
    ...(item && contact ? { item } : {}),
  });
  const rows = useCollection<Page<Suggestion | Contact>>(base + "?" + filter);
  const [open, setOpen] = useState(item ?? "");
  const selected = useCollection<Suggestion>(
    open && !contact ? base + "/" + open : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function update(id: string, body: object) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await accountRequest(base + "/" + id, "PATCH", body);
      setMessage("Update saved.");
      rows.refresh();
      selected.refresh();
      return true;
    } catch (cause) {
      setError(authError(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function createIdea(id: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await accountRequest(base + "/" + id + "/convert", "POST", {});
      setMessage("Private idea created.");
      selected.refresh();
      rows.refresh();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  const feedback = selected.data;
  return (
    <section className="grid gap-5">
      <h1 className="ds-studio-title">
        {contact ? "Contact inbox" : "Suggestions and feedback"}
      </h1>
      <div className="flex flex-wrap items-end gap-3">
        <Field id="message-status" label="Status">
          <Select
            id="message-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {(contact ? ["NEW", "READ", "RESOLVED"] : statuses).map((value) => (
              <option key={value} value={value}>
                {label(value)}
              </option>
            ))}
          </Select>
        </Field>
        {!contact && (
          <Field id="message-kind" label="Type">
            <Select
              id="message-kind"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              {kinds.map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {contact && item && (
          <Link href="/studio/community/contact" className="underline">
            Show all messages
          </Link>
        )}
      </div>
      {error && <Alert tone="error" title={error} announce />}
      {message && <p role="status">{message}</p>}
      {open && !contact && (
        <CollectionState
          error={selected.error}
          loading={!feedback}
          retry={selected.refresh}
        />
      )}
      {feedback && (
        <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
          <h2 className="ds-ui-heading break-words">{feedback.title}</h2>
          <SuggestionDetail item={feedback} />
          {feedback.ideaId ? (
            <Link
              href="/studio/ideas"
              prefetch={false}
              className="w-fit underline"
            >
              Open Ideas workspace
            </Link>
          ) : (
            feedback.status === "ACCEPTED" &&
            feedback.type === "ARTICLE_REQUEST" && (
              <Button
                type="button"
                variant="outline"
                className="w-fit"
                disabled={busy}
                onClick={() => void createIdea(feedback.id)}
              >
                Create private idea
              </Button>
            )
          )}
          <form
            method="post"
            className="grid max-w-lg gap-3"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const fields = new FormData(form);
              const next = String(fields.get("status") ?? "");
              const authorResponse = String(
                fields.get("response") ?? "",
              ).trim();
              const reason = String(fields.get("reason") ?? "").trim();
              if (
                await update(feedback.id, {
                  expectedVersion: feedback.version,
                  ...(next ? { status: next } : {}),
                  ...(authorResponse ? { authorResponse } : {}),
                  ...(reason ? { reason } : {}),
                })
              )
                form.reset();
            }}
          >
            <Field id="feedback-next" label="Change status">
              <Select id="feedback-next" name="status">
                <option value="">Keep current status</option>
                {(
                  {
                    SUBMITTED: [
                      "UNDER_REVIEW",
                      ...(feedback.type === "CORRECTION" ? ["RESOLVED"] : []),
                    ],
                    UNDER_REVIEW: [
                      "ACCEPTED",
                      "DECLINED",
                      ...(feedback.type === "CORRECTION" ? ["RESOLVED"] : []),
                    ],
                    ACCEPTED: ["IN_PROGRESS"],
                    IN_PROGRESS: ["RESOLVED"],
                    RESOLVED: ["UNDER_REVIEW"],
                    DECLINED: ["UNDER_REVIEW"],
                  }[feedback.status] ?? []
                ).map((value) => (
                  <option key={value} value={value}>
                    {label(value)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="feedback-response" label="Private author response">
              <Textarea
                id="feedback-response"
                name="response"
                rows={4}
                maxLength={3000}
              />
            </Field>
            {["RESOLVED", "DECLINED"].includes(feedback.status) && (
              <Field id="feedback-reopen" label="Reason if reopening">
                <Input id="feedback-reopen" name="reason" maxLength={300} />
              </Field>
            )}
            <Button type="submit" disabled={busy} className="w-fit">
              Save feedback update
            </Button>
          </form>
        </section>
      )}
      <CollectionState
        error={rows.error}
        loading={!rows.data}
        retry={rows.refresh}
      />
      {rows.data && (
        <>
          {!rows.data.items.length && (
            <EmptyState
              title={contact ? "No messages match" : "No suggestions match"}
            />
          )}
          <ul className="grid gap-3">
            {rows.data.items.map((row) => (
              <li
                key={row.id}
                className="grid min-w-0 gap-3 rounded-lg border border-border bg-card p-4"
              >
                {"subject" in row ? (
                  <>
                    <h2 className="ds-ui-heading break-words">{row.subject}</h2>
                    <p className="ds-meta break-all">
                      {row.name ? row.name + " · " : ""}
                      {row.email} · {label(row.kind)}
                    </p>
                    <Status>{label(row.status)}</Status>
                    <p className="whitespace-pre-wrap break-words">
                      {row.message}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {row.status === "NEW" && (
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void update(row.id, { status: "READ" })
                          }
                        >
                          Mark read
                        </Button>
                      )}
                      {row.status !== "RESOLVED" && (
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void update(row.id, { status: "RESOLVED" })
                          }
                        >
                          Resolve
                        </Button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      className="w-fit max-w-full justify-start whitespace-normal text-start"
                      onClick={() => setOpen(row.id)}
                    >
                      {row.title}
                    </Button>
                    <Status>{label(row.status)}</Status>
                  </>
                )}
              </li>
            ))}
          </ul>
          <Pages page={page} total={rows.data.total} choose={setPage} />
        </>
      )}
    </section>
  );
}
