"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/fields";
import { Alert, Status } from "@/components/ui/feedback";
import { Dialog } from "@/components/ui/overlays";
import {
  CollectionState,
  Pages,
  label,
  useCollection,
  type Page,
} from "@/components/experience/feedback";
import { accountRequest, authError } from "@/lib/auth-request";

function Decision({
  path,
  title,
  description,
  operation,
  expectedUpdatedAt,
  changed,
}: {
  path: string;
  title: string;
  description: string;
  operation?: "reader-status" | "retry-job";
  expectedUpdatedAt?: string;
  changed: () => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setError("");
    try {
      let proof: string | undefined;
      if (operation) {
        ({ proof } = await accountRequest<{ proof: string }>(
          "/admin/reauth",
          "POST",
          {
            operation,
            password: values.get("password"),
            code: values.get("code"),
          },
        ));
        form.reset();
      }
      await accountRequest(path, "POST", {
        reason: values.get("reason"),
        ...(operation ? { confirm: true, proof } : {}),
        ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
      });
      form.closest("dialog")?.close();
      changed();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog trigger={title} title={title + "?"} description={description} lazy>
      <form
        method="post"
        className="grid gap-3"
        onSubmit={(event) => void apply(event)}
      >
        <Field id={id + "-reason"} label="Reason">
          {operation ? (
            <Select id={id + "-reason"} name="reason" required defaultValue="">
              <option value="" disabled>
                Choose a reason
              </option>
              <option value="POLICY_REVIEW">Policy review</option>
              <option value="CORRECTION">Correction</option>
              <option value="RECOVERY">Recovery</option>
            </Select>
          ) : (
            <Textarea
              id={id + "-reason"}
              name="reason"
              required
              minLength={3}
              maxLength={300}
            />
          )}
        </Field>
        {operation && (
          <>
            <Field id={id + "-password"} label="Studio password">
              <Input
                id={id + "-password"}
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            <Field id={id + "-code"} label="Authentication code">
              <Input
                id={id + "-code"}
                name="code"
                pattern="[0-9]{6}"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
              />
            </Field>
          </>
        )}
        {error && <Alert tone="error" title={error} announce />}
        <Button type="submit" className="w-fit" disabled={busy}>
          {busy ? "Saving…" : "Confirm " + title.toLowerCase()}
        </Button>
      </form>
    </Dialog>
  );
}

type Reader = {
  id: string;
  name: string;
  email: string;
  status: "ACTIVE" | "SUSPENDED";
  verified: boolean;
  trusted: boolean;
  restricted: boolean;
  createdAt: string;
  comments?: Record<string, number>;
};
export function ReaderManagement() {
  const [filters, setFilters] = useState({ q: "", filter: "all" });
  const [page, setPage] = useState(1);
  const [selected, select] = useState("");
  const [message, setMessage] = useState("");
  const path = "/admin/readers";
  const listing = useCollection<Page<Reader>>(
    path + "?" + new URLSearchParams({ ...filters, page: String(page) }),
  );
  const detail = useCollection<Reader>(selected ? path + "/" + selected : null);
  const row = detail.data;
  function changed() {
    setMessage("Reader permissions updated.");
    listing.refresh();
    detail.refresh();
  }
  return (
    <section className="grid gap-5">
      <h1 className="ds-studio-title">Readers</h1>
      <form
        method="post"
        className="grid max-w-3xl items-end gap-3 sm:grid-cols-[2fr_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setFilters({
            q: String(data.get("q")),
            filter: String(data.get("filter")),
          });
          setPage(1);
        }}
      >
        <Field
          id="reader-search"
          label="Search readers"
          hint="Search by the start of a display name or by exact email address."
        >
          <Input
            id="reader-search"
            aria-describedby="reader-search-hint"
            name="q"
            type="search"
            maxLength={120}
          />
        </Field>
        <Field id="reader-filter" label="Reader status">
          <Select name="filter" id="reader-filter">
            {[
              ["all", "All"],
              ["active", "Active"],
              ["suspended", "Suspended"],
              ["restricted", "Comment restricted"],
              ["trusted", "Trusted commenters"],
            ].map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" variant="outline">
          Apply filters
        </Button>
      </form>
      {message && <p role="status">{message}</p>}
      {selected && (
        <CollectionState
          error={detail.error}
          loading={!row}
          retry={detail.refresh}
        />
      )}
      {row && (
        <section
          className="grid gap-3 rounded-lg border border-border bg-card p-4"
          aria-label="Reader details"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="ds-ui-heading break-words">{row.name}</h2>
              <p className="break-all">{row.email}</p>
            </div>
            <Button variant="ghost" onClick={() => select("")}>
              Close reader details
            </Button>
          </div>
          <p className="ds-support">
            {label(row.status)} ·{" "}
            {row.verified ? "Email verified" : "Verification pending"} · Joined{" "}
            {new Date(row.createdAt).toLocaleDateString()}
          </p>
          <p className="ds-support">
            {row.restricted ? "Commenting restricted" : "Commenting allowed"} ·{" "}
            {row.trusted ? "Trusted commenter" : "Standard moderation"}
          </p>
          <p className="ds-support">
            {row.comments?.APPROVED ?? 0} approved ·{" "}
            {row.comments?.PENDING ?? 0} pending ·{" "}
            {(row.comments?.REJECTED ?? 0) + (row.comments?.REMOVED ?? 0)}{" "}
            rejected or removed comments
          </p>
          <div className="flex flex-wrap gap-2">
            <Decision
              path={
                path +
                "/" +
                row.id +
                (row.status === "ACTIVE" ? "/suspend" : "/restore")
              }
              title={
                row.status === "ACTIVE" ? "Suspend reader" : "Restore reader"
              }
              operation="reader-status"
              changed={changed}
              description={
                row.status === "ACTIVE"
                  ? "This revokes active sessions and blocks account access. Published articles remain public."
                  : "The reader can sign in again. Previous sessions and moderation settings retain their state."
              }
            />
            {row.status === "ACTIVE" && (
              <>
                <Decision
                  path={
                    path +
                    "/" +
                    row.id +
                    (row.restricted ? "/allow-comments" : "/restrict-comments")
                  }
                  title={
                    row.restricted ? "Allow commenting" : "Restrict commenting"
                  }
                  description="This changes the reader’s discussion permissions."
                  changed={changed}
                />
                {row.trusted && (
                  <Decision
                    path={path + "/" + row.id + "/revoke-trust"}
                    title="Revoke commenter trust"
                    description="New comments from this reader return to moderation."
                    changed={changed}
                  />
                )}
              </>
            )}
          </div>
        </section>
      )}
      <CollectionState
        error={listing.error}
        loading={!listing.data}
        retry={listing.refresh}
      />
      {listing.data?.total === 0 && (
        <p className="ds-support">No matching readers.</p>
      )}
      {!!listing.data?.items.length && (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {listing.data.items.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0 break-words">
                <h2 className="ds-ui-heading">{entry.name}</h2>
                <p className="ds-support break-all">{entry.email}</p>
                <Status>{label(entry.status)}</Status>
              </div>
              <Button
                variant="outline"
                aria-label={"View reader " + entry.name}
                onClick={() => {
                  select(entry.id);
                  setMessage("");
                }}
              >
                View reader
              </Button>
            </li>
          ))}
        </ul>
      )}
      {listing.data && (
        <Pages page={page} choose={setPage} total={listing.data.total} />
      )}
    </section>
  );
}

type Activity = {
  id: string;
  actor: string;
  action: string;
  entityType: string;
  createdAt: string;
};
function ActivityItems({ items }: { items: Activity[] }) {
  if (!items.length)
    return <p className="ds-support">No activity in this view.</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.id} className="grid gap-1 py-3">
          <p className="ds-label">{label(item.action)}</p>
          <p className="ds-meta">
            {item.actor} · {label(item.entityType)} ·{" "}
            <time dateTime={item.createdAt}>
              {new Date(item.createdAt).toLocaleString()}
            </time>
          </p>
        </li>
      ))}
    </ul>
  );
}
export function ActivityLog() {
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const events = useCollection<Page<Activity>>(
    "/admin/activity?" +
      new URLSearchParams({
        page: String(page),
        ...(filter ? { entity: filter } : {}),
      }),
  );
  return (
    <section className="grid max-w-4xl gap-4">
      <h1 className="ds-studio-title">Administrative activity</h1>
      <div className="max-w-xs">
        <Field id="activity-type" label="Entity type">
          <Select
            id="activity-type"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All activity</option>
            {["USER", "ARTICLE", "TAXONOMY", "COMMENT", "READER", "REPORT"].map(
              (entity) => (
                <option key={entity} value={entity}>
                  {label(entity)}
                </option>
              ),
            )}
          </Select>
        </Field>
      </div>
      <CollectionState
        error={events.error}
        loading={!events.data}
        retry={events.refresh}
      />
      {events.data && (
        <>
          <ActivityItems items={events.data.items} />
          <Pages page={page} choose={setPage} total={events.data.total} />
        </>
      )}
    </section>
  );
}

const jobLabels: Record<string, string> = {
  ARTICLE_PUBLISH: "Scheduled publication",
  ACCOUNT_DELETE: "Account deletion",
  MEDIA_CLEANUP: "Media cleanup",
  MAIL_AUTH: "Account email",
  M5_TEST: "Newsletter test email",
  M5_CONFIRM: "Newsletter confirmation",
  M5_NOTICE: "Optional notification email",
  M5_EXPAND: "Newsletter audience preparation",
  M5_PUBLICATION: "Publication notification",
};
type Job = {
  id: string;
  type: string;
  state: string;
  runAt: string;
  updatedAt: string;
  attempts: number;
  maxAttempts: number;
  summary?: string;
  retryable: boolean;
};
export function JobManagement() {
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const jobs = useCollection<Page<Job> & { uncertain: number }>(
    "/admin/jobs?" +
      new URLSearchParams({
        page: String(page),
        ...(filter ? { state: filter } : {}),
      }),
  );
  async function reconcile() {
    setError("");
    setNote("");
    setWorking(true);
    try {
      await accountRequest("/admin/jobs/reconcile", "POST", { confirm: true });
      jobs.refresh();
      setNote(
        "Checked recorded provider events. Remaining uncertain deliveries still need review.",
      );
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setWorking(false);
    }
  }
  return (
    <section className="grid max-w-5xl gap-4">
      <h1 className="ds-studio-title">Jobs</h1>
      <div className="max-w-xs">
        <Field id="jobs-state" label="Job state">
          <Select
            id="jobs-state"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All states</option>
            {[
              "READY",
              "RUNNING",
              "RETRY",
              "SUCCEEDED",
              "DEAD",
              "NEEDS_REVIEW",
              "CANCELLED",
            ].map((state) => (
              <option key={state} value={state}>
                {label(state)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {note && <p role="status">{note}</p>}
      {error && <Alert tone="error" title={error} announce />}
      <CollectionState
        error={jobs.error}
        loading={!jobs.data}
        retry={jobs.refresh}
      />
      {jobs.data && (
        <>
          <section className="grid gap-2">
            <h2 className="ds-ui-heading">Delivery reconciliation</h2>
            <p className="ds-support">
              {jobs.data.uncertain} newsletter deliveries with uncertain
              outcomes.
            </p>
            <Dialog
              trigger="Check provider events"
              title="Check recorded provider events?"
              description="Apply verified delivery events received by Blogsy. Checking events does not resend email."
              triggerDisabled={working}
              confirm={{
                label: "Check events",
                onConfirm: () => void reconcile(),
              }}
            />
          </section>
          {!jobs.data.items.length && (
            <p className="ds-support">No jobs match this view.</p>
          )}
          {!!jobs.data.items.length && (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {jobs.data.items.map((job) => (
                <li
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="grid min-w-0 gap-1">
                    <h2 className="ds-ui-heading">
                      {jobLabels[job.type] ?? "Background operation"}
                    </h2>
                    <Status>{label(job.state)}</Status>
                    <p className="ds-meta">
                      {job.attempts} of {job.maxAttempts} attempts · Updated{" "}
                      {new Date(job.updatedAt).toLocaleString()}
                    </p>
                    {["READY", "RETRY"].includes(job.state) && (
                      <p className="ds-meta">
                        Due {new Date(job.runAt).toLocaleString()}
                      </p>
                    )}
                    {job.summary && <p className="ds-support">{job.summary}</p>}
                  </div>
                  {job.retryable && (
                    <Decision
                      path={"/admin/jobs/" + job.id + "/retry"}
                      title="Retry job"
                      operation="retry-job"
                      expectedUpdatedAt={job.updatedAt}
                      description="The worker will recheck the current article, account, or asset before proceeding."
                      changed={() => {
                        setNote("Retry queued.");
                        jobs.refresh();
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          <Pages page={page} choose={setPage} total={jobs.data.total} />
        </>
      )}
    </section>
  );
}

type Overview = {
  counts: Record<string, number>;
  engagement: Record<string, number>;
  pending: Record<string, number>;
  recent: Activity[];
};
const tasks = [
  [
    "pendingDiscussion",
    "Discussion moderation",
    "/studio/community/discussions",
  ],
  ["pendingReports", "Open reports", "/studio/community/reports"],
  ["pendingFeedback", "New feedback", "/studio/community/feedback"],
  ["contact", "Unread contact", "/studio/community/contact"],
  ["failedJobs", "Jobs needing attention", "/studio/settings/jobs"],
  ["draftCampaigns", "Newsletter drafts", "/studio/newsletter/campaigns"],
] as const;
export function StudioSummary() {
  const result = useCollection<Overview>("/admin/overview");
  const data = result.data;
  return (
    <div className="grid gap-5">
      <nav className="flex flex-wrap gap-4" aria-label="Quick actions">
        <Link href="/studio/articles/new" className="underline">
          New article
        </Link>
        <Link href="/studio/ideas" className="underline">
          Ideas
        </Link>
        <Link href="/studio/analytics" className="underline">
          Analytics
        </Link>
      </nav>
      <CollectionState
        error={result.error}
        loading={!data}
        retry={result.refresh}
      />
      {data && (
        <>
          <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
            <h2 className="ds-ui-heading">Publication and audience</h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Object.entries(data.counts).map(([key, value]) => (
                <div key={key}>
                  <dt className="ds-support">{label(key)}</dt>
                  <dd className="ds-ui-heading">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
            <h2 className="ds-ui-heading">
              Engagement over the last 30 UTC days
            </h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Object.entries(data.engagement).map(([key, value]) => (
                <div key={key}>
                  <dt className="ds-support">
                    {key === "comments" ? "Approved comments" : label(key)}
                  </dt>
                  <dd className="ds-ui-heading">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
            <h2 className="ds-ui-heading">Needs attention</h2>
            {tasks.every(([key]) => !data.pending[key]) ? (
              <p className="ds-support">Nothing needs attention.</p>
            ) : (
              <ul className="grid gap-2">
                {tasks
                  .filter(([key]) => data.pending[key])
                  .map(([key, name, href]) => (
                    <li key={key}>
                      <Link className="underline" href={href}>
                        {name} ({data.pending[key]})
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
          </section>
          <section className="grid gap-2 rounded-lg border border-border bg-card p-4">
            <h2 className="ds-ui-heading">Recent activity</h2>
            <ActivityItems items={data.recent} />
            <Link className="underline" href="/studio/settings/activity">
              View activity
            </Link>
          </section>
        </>
      )}
    </div>
  );
}
