"use client";

import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";
import type { DiscussionComment } from "@blogsy/shared";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/fields";
import { accountRequest, authError } from "@/lib/auth-request";

type Section = "discussions" | "reports" | "readers";
type Entry = DiscussionComment & { article?: string; readerId?: string };
type Report = {
  id: string;
  commentId: string;
  reasonCode: string;
  detail?: string;
  status: string;
  resolution?: string;
};
type Reader = {
  id: string;
  name: string;
  restricted: boolean;
  trusted: boolean;
};
const labels = {
  discussions: "Discussions",
  reports: "Reports",
  readers: "Comment permissions",
};
const filters = {
  discussions: ["PENDING", "APPROVED", "REJECTED", "REMOVED", "DELETED", "ALL"],
  reports: ["OPEN", "RESOLVED", "DISMISSED"],
  readers: ["active", "restricted", "trusted"],
};
type Action = {
  label: string;
  path: string;
  version?: number;
  decision?: "RESOLVED" | "DISMISSED";
};

export function CommunityModeration({
  section,
  comment,
}: {
  section: Section;
  comment?: string;
}) {
  const [filter, setFilter] = useState(comment ? "ALL" : filters[section][0]!);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<(Entry | Report | Reader)[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const reasonId = useId();
  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({ page: String(page) });
    if (filter !== "ALL")
      query.set(section === "readers" ? "filter" : "status", filter);
    if (comment) query.set("id", comment);
    void accountRequest<(Entry | Report | Reader)[]>(
      "/admin/" +
        (section === "discussions" ? "comments" : section) +
        "?" +
        query.toString(),
      "GET",
    )
      .then((result) => {
        if (active) setItems(result);
      })
      .catch((cause) => {
        if (active) setError(authError(cause));
      });
    return () => {
      active = false;
    };
  }, [section, comment, filter, page, revision]);
  function pick(value: Action) {
    setAction(value);
    setReason("");
    setNotice("");
    setError("");
  }
  function refresh() {
    setItems(null);
    setRevision((value) => value + 1);
  }
  async function apply(event: FormEvent) {
    event.preventDefault();
    if (!action || busy || !reason.trim()) return;
    setBusy(true);
    setError("");
    try {
      await accountRequest(
        action.path,
        action.decision ? "PATCH" : "POST",
        action.decision
          ? { status: action.decision, resolution: reason.trim() }
          : {
              reason: reason.trim(),
              ...(action.version ? { expectedVersion: action.version } : {}),
            },
      );
      setAction(null);
      setNotice("Decision recorded.");
      refresh();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="grid gap-5" aria-labelledby="moderation-title">
      <div className="grid gap-2">
        <h1 id="moderation-title" className="ds-editorial-heading">
          {labels[section]}
        </h1>
        <nav aria-label="Community moderation" className="flex flex-wrap gap-4">
          {(Object.keys(labels) as Section[]).map((value) => (
            <Link
              key={value}
              className="ds-label underline"
              prefetch={false}
              aria-current={section === value ? "page" : undefined}
              href={"/studio/community/" + value}
            >
              {labels[value]}
            </Link>
          ))}
        </nav>
      </div>
      {comment ? (
        <Link
          className="ds-label underline"
          href="/studio/community/discussions"
        >
          Back to all discussions
        </Link>
      ) : (
        <div className="max-w-56">
          <Field
            id="moderation-filter"
            label={
              section === "readers" ? "Permission filter" : "Status filter"
            }
          >
            <Select
              id="moderation-filter"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setPage(1);
                setAction(null);
                setItems(null);
                setError("");
              }}
            >
              {filters[section].map((value) => (
                <option key={value} value={value}>
                  {value === "PENDING"
                    ? "Pending review"
                    : value[0]!.toUpperCase() + value.slice(1).toLowerCase()}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      {action && (
        <form
          method="post"
          aria-label={action.label}
          className="grid gap-3 rounded-lg border border-border bg-card p-4"
          onSubmit={apply}
        >
          <h2 className="ds-label">{action.label}</h2>
          <Field id={reasonId} label="Reason">
            <Textarea
              id={reasonId}
              autoFocus
              required
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Confirm decision"}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setAction(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="ds-label text-destructive">{error}</p>
          <Button
            variant="outline"
            onClick={() => {
              setAction(null);
              setError("");
              refresh();
            }}
          >
            Refresh queue
          </Button>
        </div>
      )}
      {!items && !error && <p role="status">Loading moderation queue…</p>}
      {items && !items.length && (
        <p className="ds-support">No items match this view.</p>
      )}
      <ul className="grid gap-3">
        {items?.map((item) => (
          <li
            key={item.id}
            className="grid min-w-0 gap-2 rounded-lg border border-border bg-card p-4"
          >
            {"commentId" in item ? (
              <>
                <p className="ds-label">
                  {item.reasonCode.replaceAll("_", " ")} ·{" "}
                  {item.status.toLowerCase()}
                </p>
                {item.detail && (
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {item.detail}
                  </p>
                )}
                {item.resolution && (
                  <p className="ds-support [overflow-wrap:anywhere]">
                    {item.resolution}
                  </p>
                )}
                <Link
                  className="ds-label w-fit underline"
                  href={
                    "/studio/community/discussions?comment=" + item.commentId
                  }
                >
                  Review reported comment
                </Link>
                {item.status === "OPEN" && (
                  <div className="flex flex-wrap gap-2">
                    {(["RESOLVED", "DISMISSED"] as const).map((decision) => {
                      const label =
                        decision === "RESOLVED"
                          ? "Resolve report"
                          : "Dismiss report";
                      return (
                        <Button
                          key={decision}
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            pick({
                              label,
                              path: "/admin/reports/" + item.id,
                              decision,
                            })
                          }
                        >
                          {label}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : "restricted" in item ? (
              <>
                <p className="ds-label [overflow-wrap:anywhere]">{item.name}</p>
                <p className="ds-support">
                  {item.restricted
                    ? "Commenting restricted"
                    : item.trusted
                      ? "Trusted commenter"
                      : "New comments require review"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      pick({
                        label: item.restricted
                          ? "Allow commenting"
                          : "Restrict commenting",
                        path:
                          "/admin/readers/" +
                          item.id +
                          (item.restricted
                            ? "/allow-comments"
                            : "/restrict-comments"),
                      })
                    }
                  >
                    {item.restricted
                      ? "Allow commenting"
                      : "Restrict commenting"}
                  </Button>
                  {item.trusted && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        pick({
                          label: "Revoke commenter trust",
                          path: "/admin/readers/" + item.id + "/revoke-trust",
                        })
                      }
                    >
                      Revoke commenter trust
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="ds-label [overflow-wrap:anywhere]">
                  {item.name || "Removed comment"}
                  {item.author && " · Author"} · {item.status.toLowerCase()}
                  {item.pinned && " · Pinned"}
                </p>
                <p className="ds-support [overflow-wrap:anywhere]">
                  {item.article ?? "Article unavailable"}
                  {item.replyToId && " · Reply"}
                </p>
                {item.replyToId && (
                  <Link
                    className="ds-label underline"
                    href={
                      "/studio/community/discussions?comment=" + item.replyToId
                    }
                  >
                    Review parent comment
                  </Link>
                )}
                {item.status === "APPROVED" && (
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {item.text}
                  </p>
                )}
                {item.pendingText && (
                  <div className="rounded-md border border-border p-3">
                    <p className="ds-label">Pending text</p>
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {item.pendingText}
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {(item.status === "REMOVED" || item.status === "DELETED"
                    ? []
                    : [
                        ...(item.pendingText ? ["approve", "reject"] : []),
                        ...(item.status === "APPROVED" && !item.replyToId
                          ? [item.pinned ? "unpin" : "pin"]
                          : []),
                        "remove",
                      ]
                  ).map((value) => {
                    const label = value[0]!.toUpperCase() + value.slice(1);
                    return (
                      <Button
                        key={value}
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          pick({
                            label: label + " comment",
                            path: "/admin/comments/" + item.id + "/" + value,
                            version: item.version,
                          })
                        }
                      >
                        {label}
                      </Button>
                    );
                  })}
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {page > 1 && (
          <Button
            variant="outline"
            disabled={!items}
            onClick={() => {
              setItems(null);
              setPage((value) => value - 1);
            }}
          >
            Previous
          </Button>
        )}
        {items?.length === 20 && (
          <Button
            variant="outline"
            onClick={() => {
              setItems(null);
              setPage((value) => value + 1);
            }}
          >
            Next
          </Button>
        )}
      </div>
      <p role="status" className="ds-support">
        {notice}
      </p>
    </section>
  );
}
