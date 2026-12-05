"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type {
  CommunityNotification,
  CommunityPreferences,
  LibraryEntry,
} from "@blogsy/shared";
import { CommentForm } from "@/components/editorial/article-community";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/fields";
import { EmptyState } from "@/components/ui/feedback";
import { accountRequest, authError } from "@/lib/auth-request";

export function CommunityPreferencesPanel({
  historyOnly = false,
  onChange,
}: {
  historyOnly?: boolean;
  onChange?: () => void;
}) {
  const [value, setValue] = useState<CommunityPreferences | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void accountRequest<CommunityPreferences>("/me/preferences", "GET")
      .then((value) => {
        if (active) setValue(value);
      })
      .catch((cause) => {
        if (active) setError(authError(cause));
      });
    return () => {
      active = false;
    };
  }, []);
  async function save(
    input: Partial<Omit<CommunityPreferences, "historyGeneration">>,
  ) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      setValue(
        await accountRequest<CommunityPreferences>(
          "/me/preferences",
          "PATCH",
          input,
        ),
      );
      setNotice("Preference saved.");
      onChange?.();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label="Privacy preferences"
      className="grid gap-2 rounded-lg border border-border bg-card p-4"
    >
      <p className="ds-support">
        Reading history is private. Disabling tracking keeps previous entries
        until you remove them or they expire.
      </p>
      {value ? (
        <>
          <Choice
            type="switch"
            checked={value.historyEnabled}
            disabled={busy}
            onChange={(event) => {
              if (
                !event.target.checked &&
                !window.confirm("Stop recording new reading history?")
              )
                return;
              void save({ historyEnabled: event.target.checked });
            }}
          >
            Record reading history
          </Choice>
          {!historyOnly && (
            <Choice
              type="switch"
              checked={value.replies}
              disabled={busy}
              onChange={(event) => void save({ replies: event.target.checked })}
            >
              In-app reply notifications
            </Choice>
          )}
          {!historyOnly &&
            (
              [
                ["publication", "In-app publication updates"],
                [
                  "replyEmail",
                  "Email me about replies when in-app reply notifications are on",
                ],
                ["feedbackEmail", "Email me when my suggestions are updated"],
              ] as const
            ).map(([key, label]) => (
              <Choice
                key={key}
                type="switch"
                checked={!!value[key]}
                disabled={busy}
                onChange={(event) => void save({ [key]: event.target.checked })}
              >
                {label}
              </Choice>
            ))}
        </>
      ) : (
        !error && (
          <p role="status" className="ds-support">
            Loading preferences…
          </p>
        )
      )}
      {error && (
        <p role="alert" className="ds-label text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="ds-support">
          {notice}
        </p>
      )}
    </section>
  );
}

export function ReaderLibrary({
  section,
  label,
}: {
  section: "saved" | "liked" | "history" | "discussions";
  label: string;
}) {
  const [items, setItems] = useState<LibraryEntry[] | null>(null);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void accountRequest<{ items: LibraryEntry[] }>(
      "/me/library/" + section + "?page=" + page,
      "GET",
    )
      .then((result) => {
        if (active) setItems(result.items);
      })
      .catch((cause) => {
        if (active) setError(authError(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, page, refresh]);
  function reload() {
    setLoading(true);
    setRefresh((value) => value + 1);
  }
  async function remove(id?: string) {
    const path =
      section === "history"
        ? "/me/history" + (id ? "/" + id : "")
        : section === "saved"
          ? "/me/bookmarks/" + id
          : section === "liked"
            ? "/articles/" + id + "/like"
            : "/comments/" + id;
    if (
      section === "discussions" &&
      !window.confirm(
        "Delete this comment? Existing replies will be preserved.",
      )
    )
      return;
    if (!id && !window.confirm("Clear all reading history?")) return;
    setBusy(true);
    setError("");
    try {
      await accountRequest(path, "DELETE");
      setNotice(!id ? "Reading history cleared." : "Item removed.");
      if (!id) setPage(1);
      reload();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  function changePage(next: number) {
    setEditing(null);
    setError("");
    setLoading(true);
    setPage(next);
  }
  return (
    <section className="grid gap-4" aria-labelledby="library-section-title">
      <h2 id="library-section-title" className="ds-editorial-heading">
        {label}
      </h2>
      {section === "history" && (
        <>
          <CommunityPreferencesPanel historyOnly />
          <Button
            className="w-fit"
            variant="outline"
            disabled={busy || loading || !items?.length}
            onClick={() => void remove()}
          >
            Clear all history
          </Button>
        </>
      )}
      {loading && (
        <p role="status" className="ds-support">
          Loading {label.toLowerCase()}…
        </p>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="ds-label text-destructive">{error}</p>
          <Button
            variant="outline"
            onClick={() => {
              setError("");
              reload();
            }}
          >
            Retry
          </Button>
        </div>
      )}
      {!loading && items && items.length === 0 && (
        <EmptyState title="Nothing here yet">
          Eligible activity appears here as you use Blogsy.
        </EmptyState>
      )}
      {items && (
        <ul className="grid gap-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="grid min-w-0 gap-2 rounded-lg border border-border bg-card p-4"
            >
              {item.article ? (
                <Link
                  className="ds-label w-fit underline [overflow-wrap:anywhere]"
                  href={
                    "/articles/" +
                    item.article.slug +
                    (item.comment?.status === "APPROVED"
                      ? "?comment=" + item.id + "#discussion"
                      : "")
                  }
                >
                  {item.article.title}
                </Link>
              ) : (
                <span className="ds-support">Article unavailable</span>
              )}
              <time className="ds-support" dateTime={item.date}>
                {new Date(item.date).toLocaleDateString("en", {
                  timeZone: "UTC",
                })}
              </time>
              {section === "history" && item.article && (
                <Link
                  className="ds-label w-fit underline"
                  href={"/articles/" + item.article.slug}
                >
                  Continue reading
                  {item.progress ? " · " + item.progress + "%" : ""}
                </Link>
              )}
              {item.comment && (
                <>
                  <p className="ds-label">
                    {item.comment.pendingText
                      ? item.comment.status === "APPROVED"
                        ? "Edit pending review"
                        : "Pending review"
                      : item.comment.status.toLowerCase()}
                  </p>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {item.comment.pendingText ?? item.comment.text}
                  </p>
                  {editing === item.id && (
                    <CommentForm
                      label="Edit your comment"
                      submit="Submit edit"
                      initial={item.comment.pendingText ?? item.comment.text}
                      cancel={() => setEditing(null)}
                      onSubmit={async (text) => {
                        await accountRequest("/comments/" + item.id, "PATCH", {
                          text,
                          expectedVersion: item.comment!.version,
                        });
                        setEditing(null);
                        setNotice("Edit submitted for moderation.");
                        reload();
                      }}
                    />
                  )}
                </>
              )}
              <div className="flex flex-wrap gap-2">
                {item.comment &&
                  item.comment.status !== "REMOVED" &&
                  item.article &&
                  editing !== item.id && (
                    <Button
                      variant="outline"
                      disabled={busy || loading}
                      onClick={() => setEditing(item.id)}
                    >
                      Edit comment
                    </Button>
                  )}
                {item.comment?.status !== "REMOVED" && (
                  <Button
                    className="w-fit"
                    variant="outline"
                    disabled={busy || loading}
                    onClick={() => void remove(item.id)}
                  >
                    {section === "liked"
                      ? "Unlike"
                      : section === "discussions"
                        ? "Delete comment"
                        : "Remove"}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {page > 1 && (
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => changePage(page - 1)}
          >
            Previous
          </Button>
        )}
        {items?.length === 20 && (
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => changePage(page + 1)}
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

export function ReaderNotifications({ studio = false }: { studio?: boolean }) {
  const [data, setData] = useState<{
    items: CommunityNotification[];
    unread: number;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [unread, setUnread] = useState(false);
  const [changed, setChanged] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let pending = false;
    async function load() {
      if (pending || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const result = await accountRequest<NonNullable<typeof data>>(
          "/me/notifications?page=" + page + "&unread=" + unread,
          "GET",
        );
        if (active) {
          setData(result);
          setError("");
        }
      } catch (cause) {
        if (active) setError(authError(cause));
      } finally {
        pending = false;
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [page, unread, changed]);
  async function read(id?: string) {
    setBusy(true);
    try {
      await accountRequest(
        id ? "/me/notifications/" + id : "/me/notifications/read-all",
        id ? "PATCH" : "POST",
        id ? { read: true } : undefined,
      );
      setChanged((value) => value + 1);
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="grid gap-4">
      <h2 className="ds-editorial-heading">Notifications</h2>
      {error && (
        <div role="alert">
          <p className="ds-label text-destructive">{error}</p>
          <Button variant="outline" onClick={() => setChanged((n) => n + 1)}>
            Retry
          </Button>
        </div>
      )}
      {!data && !error && <p role="status">Loading notifications…</p>}
      {data && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <p className="ds-support">{data.unread} unread</p>
            <Choice
              checked={unread}
              onChange={(event) => {
                setPage(1);
                setUnread(event.target.checked);
              }}
            >
              Unread only
            </Choice>
            <Button
              variant="outline"
              disabled={busy || !data.unread}
              onClick={() => void read()}
            >
              Mark all read
            </Button>
          </div>
          {!data.items.length && (
            <EmptyState title="No notifications here">
              {studio
                ? "Moderation, feedback, and delivery updates will appear here."
                : "Discussion, suggestion, and publication updates will appear here."}
            </EmptyState>
          )}
          <ul className="grid gap-2">
            {data.items.map((item) => (
              <li
                key={item.id}
                className="grid gap-2 rounded-lg border border-border bg-card p-4"
              >
                {item.href ? (
                  <Link href={item.href} className="ds-label w-fit underline">
                    {item.message}
                  </Link>
                ) : (
                  <p>{item.message}</p>
                )}
                <span className="ds-support">
                  {item.read ? "Read" : "Unread"}
                </span>
                {!item.read && (
                  <Button
                    variant="outline"
                    className="w-fit"
                    disabled={busy}
                    onClick={() => void read(item.id)}
                  >
                    Mark as read
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            {page > 1 && (
              <Button
                variant="outline"
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </Button>
            )}
            {data.items.length === 20 && (
              <Button
                variant="outline"
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
