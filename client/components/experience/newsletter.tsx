"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Choice, Field, Input, Select, Textarea } from "@/components/ui/fields";
import { Alert, EmptyState, Status } from "@/components/ui/feedback";
import { Dialog } from "@/components/ui/overlays";
import { accountRequest, authError } from "@/lib/auth-request";
import { WritingAssistant } from "@/components/editorial/writing-assistant";
import {
  CollectionState,
  label,
  Pages,
  useCollection,
  type Page,
} from "./feedback";

const base = "/admin/newsletter/campaigns";
type Content = {
  subject: string;
  message: string;
  article?: { title: string; excerpt?: string; href: string };
};
type Campaign = {
  id: string;
  subject: string;
  message: string;
  articleId?: string;
  status: string;
  version: number;
  cutoff?: string;
  eligibleCount?: number;
  preview?: Content;
  previewIssue?: string;
  latestTest?: { state: string; lastError?: string; version: number };
};
export function NewsletterNavigation() {
  return (
    <nav aria-label="Newsletter" className="flex flex-wrap gap-4">
      <Link className="underline" href="/studio/newsletter/campaigns">
        Campaigns
      </Link>
      <Link className="underline" href="/studio/newsletter/subscribers">
        Subscribers
      </Link>
    </nav>
  );
}

export function NewsletterPreferences() {
  const current = useCollection<{ status: string }>("/me/newsletter");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function change(action: "subscribe" | "unsubscribe") {
    setPending(true);
    setError("");
    setMessage("");
    try {
      await accountRequest(
        "/me/newsletter",
        "PATCH",
        action === "subscribe" ? { action, consent: true } : { action },
      );
      setMessage(
        action === "subscribe"
          ? "Check your verified email for a confirmation link."
          : "You’re unsubscribed.",
      );
      current.refresh();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setPending(false);
    }
  }
  const status = current.data?.status;
  return (
    <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
      <h2 className="ds-ui-heading">Newsletter subscription</h2>
      <p className="ds-support">
        Newsletter consent is separate from your account and notification
        preferences.
      </p>
      <CollectionState
        error={current.error}
        loading={!current.data}
        retry={current.refresh}
      />
      {status && <p className="ds-support">Status: {label(status)}</p>}
      {status === "UNVERIFIED" && (
        <Link href="/verify-email" className="underline">
          Verify your email to manage your subscription
        </Link>
      )}
      {(status === "ACTIVE" || status === "PENDING") && (
        <Button
          variant="outline"
          disabled={pending}
          className="w-fit"
          onClick={() => void change("unsubscribe")}
        >
          Unsubscribe
        </Button>
      )}
      {(status === "NONE" || status === "UNSUBSCRIBED") && (
        <form
          method="post"
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void change("subscribe");
          }}
        >
          <Choice required>
            I agree to receive Blogsy newsletters by email.
          </Choice>
          <Button className="w-fit" type="submit" disabled={pending}>
            Send confirmation link
          </Button>
        </form>
      )}
      {status === "SUPPRESSED" && (
        <p className="ds-support">
          Newsletter delivery is unavailable for this address.
        </p>
      )}
      {error && <Alert tone="error" title={error} announce />}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
export function Subscribers() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const params = new URLSearchParams({
    page: String(page),
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
  });
  const result = useCollection<
    Page<{
      id: string;
      email?: string;
      status: string;
      source: string;
      confirmedAt?: string;
    }>
  >("/admin/subscribers?" + params);
  return (
    <section className="grid gap-4">
      <h1 className="ds-studio-title">Newsletter subscribers</h1>
      <NewsletterNavigation />
      <form
        className="flex flex-wrap items-end gap-3"
        method="get"
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          setSearch(String(fields.get("email") ?? "").trim());
          setStatus(String(fields.get("status") ?? ""));
          setPage(1);
        }}
      >
        <Field id="subscriber-email" label="Find email address">
          <Input
            id="subscriber-email"
            type="email"
            name="email"
            maxLength={254}
          />
        </Field>
        <Field id="subscriber-status" label="Status">
          <Select id="subscriber-status" name="status">
            <option value="">All statuses</option>
            {["PENDING", "ACTIVE", "UNSUBSCRIBED", "SUPPRESSED"].map(
              (state) => (
                <option key={state} value={state}>
                  {label(state)}
                </option>
              ),
            )}
          </Select>
        </Field>
        <Button type="submit">Apply</Button>
      </form>
      <CollectionState
        error={result.error}
        loading={!result.data}
        retry={result.refresh}
      />
      {result.data && (
        <>
          <p className="ds-meta">{result.data.total} matching subscriptions</p>
          {!result.data.items.length && (
            <EmptyState title="No matching subscriptions" />
          )}
          <ul className="grid gap-2">
            {result.data.items.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-3 border-b border-border py-2"
              >
                <span className="break-all">
                  {row.email ?? "Address removed"}
                </span>
                <Status>{label(row.status)}</Status>
                <span className="ds-meta">
                  {row.confirmedAt
                    ? "Confirmed " + row.confirmedAt.slice(0, 10)
                    : "No active confirmation"}
                </span>
              </li>
            ))}
          </ul>
          <Pages page={page} total={result.data.total} choose={setPage} />
        </>
      )}
    </section>
  );
}
export function Campaigns() {
  const [page, setPage] = useState(1);
  const result = useCollection<Page<Campaign>>(base + "?page=" + page);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function create() {
    setBusy(true);
    setError("");
    try {
      const row = await accountRequest<Campaign>(base, "POST", {
        subject: "",
        message: "",
      });
      router.push("/studio/newsletter/campaigns/" + row.id);
    } catch (cause) {
      setError(authError(cause));
      setBusy(false);
    }
  }
  return (
    <section className="grid gap-4">
      <h1 className="ds-studio-title">Newsletter campaigns</h1>
      <NewsletterNavigation />
      <Button className="w-fit" disabled={busy} onClick={() => void create()}>
        New campaign draft
      </Button>
      {error && <Alert tone="error" title={error} announce />}
      <CollectionState
        error={result.error}
        loading={!result.data}
        retry={result.refresh}
      />
      {result.data && (
        <>
          {!result.data.items.length && (
            <EmptyState title="No campaigns yet">
              Create a private draft to preview and test a newsletter.
            </EmptyState>
          )}
          <ul className="grid gap-2">
            {result.data.items.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap gap-3 border-b border-border py-3"
              >
                <Link
                  href={"/studio/newsletter/campaigns/" + row.id}
                  className="underline break-words"
                >
                  {row.subject || "Untitled campaign"}
                </Link>
                <Status>{label(row.status)}</Status>
              </li>
            ))}
          </ul>
          <Pages page={page} total={result.data.total} choose={setPage} />
        </>
      )}
    </section>
  );
}

function DraftFields({
  row,
  onSave,
}: {
  row: Campaign;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [query, setQuery] = useState("");
  const [body, setBody] = useState(row.message);
  const [chosen, setChosen] = useState({
    id: row.articleId ?? "",
    title: row.preview?.article?.title ?? "Current article",
  });
  const articles = useCollection<{ items: { id: string; title: string }[] }>(
    row.status === "DRAFT"
      ? "/articles?limit=20" + (query ? "&q=" + encodeURIComponent(query) : "")
      : null,
  );
  return (
    <form method="post" onSubmit={onSave} className="grid max-w-xl gap-3">
      <Field id="campaign-subject" label="Subject">
        <Input
          id="campaign-subject"
          name="subject"
          defaultValue={row.subject}
          maxLength={160}
          required
        />
      </Field>
      <details open={!!row.articleId} className="grid gap-2">
        <summary className="ds-control ds-label w-fit cursor-pointer">
          Include a published article
        </summary>
        <div className="grid gap-2">
          <Field id="campaign-article-search" label="Search published articles">
            <Input
              id="campaign-article-search"
              type="search"
              maxLength={100}
              onChange={(event) => setQuery(event.target.value)}
            />
          </Field>
          <Field id="campaign-article" label="Published article">
            <Select
              id="campaign-article"
              name="articleId"
              value={chosen.id}
              onChange={(event) =>
                setChosen({
                  id: event.target.value,
                  title:
                    event.target.selectedOptions[0]?.textContent ??
                    "Selected article",
                })
              }
            >
              <option value="">Custom message only</option>
              {chosen.id && <option value={chosen.id}>{chosen.title}</option>}
              {articles.data?.items
                .filter(({ id }) => id !== chosen.id)
                .map((article) => (
                  <option key={article.id} value={article.id}>
                    {article.title}
                  </option>
                ))}
            </Select>
          </Field>
          {articles.error && (
            <CollectionState
              error={articles.error}
              loading={false}
              retry={articles.refresh}
            />
          )}
        </div>
      </details>
      <Field id="campaign-message" label="Message">
        <Textarea
          id="campaign-message"
          name="message"
          rows={7}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={12000}
        />
      </Field>
      <div>
        <WritingAssistant
          tasks={["NEWSLETTER_EXCERPT", "SHORTEN", "SUMMARY"]}
          capture={() => ({ stamp: body, context: "" })}
          apply={(_task, items, source) => {
            if (body !== source.stamp)
              throw Error(
                "The campaign draft changed. Reopen the assistant to review the current text.",
              );
            const next = [body, items[0]].filter(Boolean).join("\n\n");
            if (next.length > 12_000)
              throw Error("The generated text will not fit in this campaign.");
            setBody(next);
          }}
        />
      </div>
      <Button className="w-fit" type="submit">
        Save campaign draft
      </Button>
    </form>
  );
}

export function CampaignEditor({ id }: { id: string }) {
  const path = base + "/" + id;
  const campaign = useCollection<Campaign>(path);
  const row = campaign.data;
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const results = useCollection<
    Page<{
      id: string;
      status: string;
      attempts: number;
      lastError?: string;
    }> & { counts: Record<string, number> }
  >(
    row && row.status !== "DRAFT"
      ? path +
          "/deliveries?" +
          new URLSearchParams({
            page: String(page),
            ...(status ? { status } : {}),
          })
      : null,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const dispatchKey = useRef<{ version: number; key: string } | null>(null);
  const testKey = useRef<{
    version: number;
    recipient: string;
    key: string;
  } | null>(null);
  async function change(
    suffix: string,
    method: "PATCH" | "POST",
    input: object,
    done: string,
  ) {
    if (pending) return false;
    setPending(true);
    setError("");
    setMessage("");
    try {
      await accountRequest(path + suffix, method, input);
      setMessage(done);
      campaign.refresh();
      results.refresh();
      return true;
    } catch (cause) {
      setError(authError(cause));
      return false;
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="grid gap-5">
      <h1 className="ds-studio-title">Newsletter campaign</h1>
      <NewsletterNavigation />
      <CollectionState
        error={campaign.error}
        loading={!row}
        retry={campaign.refresh}
      />
      {error && <Alert tone="error" title={error} announce />}
      {message && <p role="status">{message}</p>}
      {row && (
        <>
          <div className="flex flex-wrap gap-3">
            <Status>{label(row.status)}</Status>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                campaign.refresh();
                results.refresh();
              }}
            >
              Refresh status
            </Button>
          </div>
          {row.status === "DRAFT" && (
            <fieldset disabled={pending} className="grid min-w-0">
              <DraftFields
                key={row.version}
                row={row}
                onSave={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const articleId = data.get("articleId");
                  void change(
                    "",
                    "PATCH",
                    {
                      expectedVersion: row.version,
                      subject: data.get("subject"),
                      message: data.get("message"),
                      ...(articleId ? { articleId } : {}),
                    },
                    "Campaign draft saved.",
                  );
                }}
              />
            </fieldset>
          )}
          <section className="grid max-w-xl gap-3 rounded-lg border border-border bg-card p-4">
            <h2 className="ds-ui-heading">
              {row.status === "DRAFT"
                ? "Saved draft preview"
                : "Dispatched content"}
            </h2>
            {row.previewIssue && (
              <p className="ds-support">{row.previewIssue}</p>
            )}
            {row.preview && (
              <>
                <h3 className="ds-ui-heading break-words">
                  {row.preview.subject}
                </h3>
                <p className="whitespace-pre-wrap break-words">
                  {row.preview.message}
                </p>
                {row.preview.article && (
                  <div>
                    <Link href={row.preview.article.href} className="underline">
                      {row.preview.article.title}
                    </Link>
                    <p className="ds-support">{row.preview.article.excerpt}</p>
                  </div>
                )}
                <p className="ds-meta">
                  Campaign emails include an unsubscribe link.
                </p>
              </>
            )}
          </section>
          {row.status === "DRAFT" && row.preview && (
            <>
              <form
                className="flex flex-wrap items-end gap-3"
                method="post"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const recipient = String(
                    new FormData(event.currentTarget).get("recipient") ?? "",
                  )
                    .trim()
                    .toLowerCase();
                  if (
                    testKey.current?.version !== row.version ||
                    testKey.current.recipient !== recipient
                  )
                    testKey.current = {
                      version: row.version,
                      recipient,
                      key: crypto.randomUUID(),
                    };
                  if (
                    await change(
                      "/test",
                      "POST",
                      {
                        expectedVersion: row.version,
                        recipient,
                        requestKey: testKey.current.key,
                      },
                      "Test email queued. Refresh status to see the result.",
                    )
                  )
                    testKey.current = null;
                }}
              >
                <Field id="test-recipient" label="Approved test email address">
                  <Input
                    id="test-recipient"
                    name="recipient"
                    type="email"
                    maxLength={254}
                    required
                  />
                </Field>
                <Button variant="outline" type="submit" disabled={pending}>
                  Send test email
                </Button>
              </form>
              {row.latestTest && (
                <p className="ds-support">
                  Latest test for draft {row.latestTest.version}:{" "}
                  {row.latestTest.state === "SUCCEEDED"
                    ? "Accepted by transport"
                    : label(row.latestTest.state)}
                  .
                </p>
              )}
              <div className="w-fit">
                <Dialog
                  trigger="Review dispatch"
                  title="Dispatch this newsletter?"
                  description={
                    "Currently eligible: " +
                    (row.eligibleCount ?? 0) +
                    ". Dispatch freezes the saved content and audience cutoff. Consent is checked again before sending."
                  }
                  triggerDisabled={pending}
                  confirm={{
                    label: "Dispatch newsletter",
                    onConfirm: () => {
                      if (dispatchKey.current?.version !== row.version)
                        dispatchKey.current = {
                          version: row.version,
                          key: crypto.randomUUID(),
                        };
                      void change(
                        "/dispatch",
                        "POST",
                        {
                          expectedVersion: row.version,
                          requestKey: dispatchKey.current.key,
                          confirm: true,
                        },
                        "Campaign dispatch queued.",
                      );
                    },
                  }}
                />
              </div>
            </>
          )}
          {["QUEUED", "SENDING"].includes(row.status) && (
            <div className="w-fit">
              <Dialog
                trigger="Cancel unsent delivery"
                title="Cancel unsent delivery?"
                description="Messages already accepted or in flight may still be delivered."
                variant="alertdialog"
                triggerDisabled={pending}
                confirm={{
                  label: "Cancel unsent delivery",
                  destructive: true,
                  onConfirm: () =>
                    void change(
                      "/cancel",
                      "POST",
                      { confirm: true },
                      "Unsent delivery cancelled.",
                    ),
                }}
              />
            </div>
          )}
          {row.status !== "DRAFT" && (
            <section className="grid gap-3">
              <h2 className="ds-ui-heading">Delivery results</h2>
              {row.cutoff && (
                <p className="ds-meta">
                  Audience cutoff:{" "}
                  <time dateTime={row.cutoff}>
                    {row.cutoff.replace("T", " ").replace(/\.\d+Z$/, " UTC")}
                  </time>
                </p>
              )}
              <p className="ds-support">
                Provider acceptance does not establish delivery. Unknown
                outcomes are reviewed against provider events before further
                action.
              </p>
              <Field id="delivery-status" label="Filter status">
                <Select
                  id="delivery-status"
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All statuses</option>
                  {[
                    "QUEUED",
                    "SENDING",
                    "ACCEPTED",
                    "DELIVERED",
                    "FAILED",
                    "SKIPPED",
                    "UNKNOWN",
                  ].map((state) => (
                    <option key={state} value={state}>
                      {label(state)}
                    </option>
                  ))}
                </Select>
              </Field>
              <CollectionState
                error={results.error}
                loading={!results.data}
                retry={results.refresh}
              />
              {results.data && (
                <>
                  <ul
                    aria-label="Delivery totals"
                    className="flex flex-wrap gap-3"
                  >
                    {Object.entries(results.data.counts).map(
                      ([state, count]) => (
                        <li key={state}>
                          <Status>
                            {label(state)}: {count}
                          </Status>
                        </li>
                      ),
                    )}
                  </ul>
                  {!results.data.items.length && (
                    <EmptyState title="No delivery records match" />
                  )}
                  <ol className="grid gap-2">
                    {results.data.items.map((delivery) => (
                      <li
                        key={delivery.id}
                        className="flex flex-wrap gap-3 border-b border-border py-2"
                      >
                        <Status>{label(delivery.status)}</Status>
                        <span className="ds-support">
                          {delivery.attempts} attempts
                        </span>
                        {delivery.lastError && (
                          <span className="ds-support">
                            {label(delivery.lastError)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                  <Pages
                    page={page}
                    total={results.data.total}
                    choose={setPage}
                  />
                </>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
