"use client";

import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";
import type {
  ArticleActivity,
  DiscussionComment,
  DiscussionPage,
} from "@blogsy/shared";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/fields";
import {
  accountRequest,
  AuthRequestError,
  authError,
} from "@/lib/auth-request";

export function ArticleCommunity({
  id,
  slug,
  initial,
}: {
  id: string;
  slug: string;
  initial: DiscussionPage | null;
}) {
  const base = "/articles/" + id;
  const signIn = "/sign-in?returnTo=" + encodeURIComponent("/articles/" + slug);
  const [state, setState] = useState<ArticleActivity | null>(null);
  const [discussion, setDiscussion] = useState(initial);
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    let active = true;
    void accountRequest<ArticleActivity>("/me/article-state/" + id, "GET")
      .then((item) => {
        if (active) setState(item);
      })
      .catch((cause) => {
        if (
          active &&
          !(cause instanceof AuthRequestError && cause.code === "AUTH_REQUIRED")
        )
          setError(authError(cause));
      });
    return () => {
      active = false;
    };
  }, [id]);
  const historyGeneration = state?.historyGeneration;
  const historyEnabled = state?.historyEnabled;
  useEffect(() => {
    if (!historyEnabled || historyGeneration === undefined) return;
    const article = document.getElementById("reading-article");
    if (!article) return;
    const start = window.scrollY;
    let recorded = -1;
    let pending = false;
    function reading() {
      if (
        !article ||
        pending ||
        document.visibilityState !== "visible" ||
        Math.abs(window.scrollY - start) < 120
      )
        return;
      const bounds = article.getBoundingClientRect();
      if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return;
      const progress = Math.min(
        100,
        Math.max(
          0,
          Math.round(((window.innerHeight - bounds.top) * 100) / bounds.height),
        ),
      );
      if (recorded >= 0 && progress - recorded < 25) return;
      pending = true;
      void accountRequest("/me/history/" + id, "PUT", {
        generation: historyGeneration,
        progress,
      })
        .then(() => {
          recorded = progress;
        })
        .catch(() => undefined)
        .finally(() => {
          pending = false;
        });
    }
    window.addEventListener("scroll", reading, { passive: true });
    return () => window.removeEventListener("scroll", reading);
  }, [id, historyEnabled, historyGeneration]);

  async function load(nextPage = page, nextSort = sort) {
    const result = await accountRequest<DiscussionPage>(
      base + "/comments?page=" + nextPage + "&sort=" + nextSort,
      "GET",
    );
    setDiscussion(result);
    setPage(nextPage);
    setSort(nextSort);
  }
  async function run(operation: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await operation();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  async function toggle(kind: "saved" | "liked") {
    if (!state) return;
    const path = kind === "saved" ? "/me/bookmarks/" + id : base + "/like";
    await accountRequest(path, state[kind] ? "DELETE" : "PUT");
    setState(
      await accountRequest<ArticleActivity>("/me/article-state/" + id, "GET"),
    );
  }
  async function post(text: string, replyToId?: string) {
    const result = await accountRequest<{ id: string; status: string }>(
      base + "/comments",
      "POST",
      { text, replyToId },
    );
    setStatus(
      result.status === "PENDING"
        ? "Comment submitted for moderation. You can follow its status in My discussions."
        : "Comment posted.",
    );
    try {
      if (!replyToId) await load(1);
      else if (result.status === "APPROVED") {
        const refreshed = await accountRequest<DiscussionPage>(
          base + "/comments?focus=" + result.id,
          "GET",
        );
        const root = refreshed.items[0];
        const reply = refreshed.focusedReply;
        if (root && reply?.id === result.id) {
          setDiscussion(
            (current) =>
              current && {
                ...current,
                items: current.items.map((item) =>
                  item.id === root.id
                    ? { ...item, replies: root.replies }
                    : item,
                ),
              },
          );
          return reply;
        }
      }
    } catch (cause) {
      setError(authError(cause));
    }
  }

  return (
    <section
      id="discussion"
      aria-labelledby="discussion-title"
      className="grid gap-5 scroll-mt-[var(--header-height)] border-t border-border pt-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        {state ? (
          <>
            <Button
              variant="outline"
              aria-pressed={state.saved}
              disabled={busy}
              onClick={() => void run(() => toggle("saved"))}
            >
              {state.saved ? "Saved" : "Save article"}
            </Button>
            <Button
              variant="outline"
              aria-pressed={state.liked}
              disabled={busy}
              onClick={() => void run(() => toggle("liked"))}
            >
              {state.liked ? "Liked" : "Like article"} ({state.likes})
            </Button>
          </>
        ) : (
          <Link href={signIn} className="ds-label underline">
            Sign in to save or like
            {discussion ? " · " + discussion.likes + " likes" : ""}
          </Link>
        )}
      </div>
      <h2 id="discussion-title" className="ds-editorial-heading">
        Discussion
      </h2>
      {!discussion ? (
        <div>
          <p className="ds-support">Discussion is temporarily unavailable.</p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void run(() => load())}
          >
            Retry
          </Button>
        </div>
      ) : (
        <>
          {discussion.enabled ? (
            state ? (
              <CommentForm
                label="Write a comment"
                submit="Post comment"
                onSubmit={async (text) => {
                  await post(text);
                }}
              />
            ) : (
              <Link href={signIn} className="ds-label underline">
                Sign in to join the discussion
              </Link>
            )
          ) : (
            <p className="ds-support">
              This discussion is closed to new comments.
            </p>
          )}
          {discussion.focused && (
            <Link
              className="ds-label w-fit underline"
              href={"/articles/" + slug + "#discussion"}
            >
              View all comments
            </Link>
          )}
          <div className="max-w-52">
            <Field id="discussion-sort" label="Sort comments">
              <Select
                id="discussion-sort"
                value={sort}
                disabled={busy}
                onChange={(event) => {
                  const next = event.target.value;
                  void run(() => load(1, next));
                }}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </Select>
            </Field>
          </div>
          {!discussion.items.length && (
            <p className="ds-support">No comments on this page.</p>
          )}
          <ul className="grid gap-3">
            {discussion.items.map((item) => (
              <Thread
                key={item.id}
                item={item}
                member={!!state}
                canReply={discussion.enabled}
                focusedReply={discussion.focusedReply}
                post={post}
              />
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            {page > 1 && (
              <Button
                variant="outline"
                onClick={() => void run(() => load(page - 1))}
                disabled={busy}
              >
                Previous comments
              </Button>
            )}
            {discussion.items.length === 20 && (
              <Button
                variant="outline"
                onClick={() => void run(() => load(page + 1))}
                disabled={busy}
              >
                More comments
              </Button>
            )}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="ds-label text-destructive">
          {error}
        </p>
      )}
      <p role="status" className="ds-support">
        {status}
      </p>
    </section>
  );
}

export function CommentForm({
  label,
  submit,
  initial = "",
  onSubmit,
  cancel,
}: {
  label: string;
  submit: string;
  initial?: string;
  onSubmit: (text: string) => Promise<void>;
  cancel?: () => void;
}) {
  const id = useId();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(text.trim());
      setText("");
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" className="grid gap-3" onSubmit={send}>
      <Field id={id} label={label} error={error}>
        <Textarea
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          required
          maxLength={3000}
          aria-invalid={!!error}
          aria-describedby={error ? id + "-error" : undefined}
        />
      </Field>
      {error && (
        <span className="sr-only" role="alert">
          {error}
        </span>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Submitting…" : submit}
        </Button>
        {cancel && (
          <Button variant="outline" onClick={cancel} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

function Thread({
  item,
  member,
  canReply,
  focusedReply,
  post,
}: {
  item: DiscussionComment;
  member: boolean;
  canReply: boolean;
  focusedReply?: DiscussionComment;
  post: (
    text: string,
    replyToId: string,
  ) => Promise<DiscussionComment | undefined>;
}) {
  const [replies, setReplies] = useState<DiscussionComment[] | null>(null);
  const [postedReplies, setPostedReplies] = useState<DiscussionComment[]>([]);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const loaded = replies ?? (focusedReply ? [focusedReply] : []);
  const shown = [
    ...loaded,
    ...postedReplies.filter(
      (reply) => !loaded.some(({ id }) => id === reply.id),
    ),
  ];
  async function postReply(text: string, replyToId: string) {
    const reply = await post(text, replyToId);
    if (reply && (replies || focusedReply))
      setPostedReplies((old) => [...old, reply]);
  }
  async function load(next: number) {
    setBusy(true);
    setError("");
    try {
      const items = await accountRequest<DiscussionComment[]>(
        "/comments/" + item.id + "/replies?page=" + next,
        "GET",
      );
      setReplies((old) => (next === 1 ? items : [...(old ?? []), ...items]));
      setMore(items.length === 20);
      setPage(next);
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="grid gap-3 rounded-lg border border-border bg-card p-4">
      <Comment
        item={item}
        member={member}
        canReply={canReply}
        post={postReply}
      />
      {(!!item.replies || replies) && !replies && (
        <Button
          className="w-fit"
          variant="outline"
          disabled={busy}
          onClick={() => void load(1)}
        >
          {focusedReply ? "View all replies" : "Show replies"} ({item.replies})
        </Button>
      )}
      {shown.length > 0 && (
        <ul className="grid min-w-0 gap-3 border-s border-border ps-3">
          {shown.map((reply) => (
            <li key={reply.id}>
              <Comment
                item={reply}
                member={member}
                canReply={canReply}
                post={postReply}
              />
            </li>
          ))}
        </ul>
      )}
      {more && (
        <Button
          className="w-fit"
          variant="outline"
          disabled={busy}
          onClick={() => void load(page + 1)}
        >
          More replies
        </Button>
      )}
      {error && (
        <p role="alert" className="ds-label text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

type OwnComment = {
  liked: boolean;
  owned: boolean;
  pendingText?: string;
  version?: number;
};

function Comment({
  item,
  member,
  canReply,
  post,
}: {
  item: DiscussionComment;
  member: boolean;
  canReply: boolean;
  post: (text: string, replyToId: string) => Promise<void>;
}) {
  const path = "/comments/" + item.id;
  const reportId = useId();
  const [mode, setMode] = useState<"reply" | "report" | "edit" | null>(null);
  const [liked, setLiked] = useState<boolean | null>(null);
  const [likes, setLikes] = useState(item.likes);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reason, setReason] = useState("SPAM");
  const [own, setOwn] = useState<OwnComment | null>(null);
  const [replacement, setReplacement] = useState<string>();
  const [removed, setRemoved] = useState(false);
  useEffect(() => {
    if (!member || item.status !== "APPROVED") return;
    let active = true;
    void accountRequest<OwnComment>("/me/comment-state/" + item.id, "GET")
      .then((result) => {
        if (active) {
          setLiked(result.liked);
          setOwn(result);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [item.id, item.status, member]);
  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await operation();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  if (item.status !== "APPROVED" || removed)
    return <p className="ds-support">This comment was removed.</p>;
  return (
    <div id={"comment-" + item.id} className="grid min-w-0 gap-2">
      <p className="ds-label [overflow-wrap:anywhere]">
        {item.name}
        {item.author && " · Author"}
        {item.pinned && " · Pinned"}
      </p>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
        {replacement ?? item.text}
      </p>
      <time className="ds-support" dateTime={item.date}>
        {new Date(item.date).toLocaleDateString("en", { timeZone: "UTC" })}
      </time>
      {member ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            aria-pressed={liked ?? false}
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const current =
                  liked ??
                  (
                    await accountRequest<{ liked: boolean }>(
                      "/me/comment-state/" + item.id,
                      "GET",
                    )
                  ).liked;
                await accountRequest(
                  path + "/like",
                  current ? "DELETE" : "PUT",
                );
                setLiked(!current);
                setLikes((total) => Math.max(0, total + (current ? -1 : 1)));
              })
            }
          >
            {liked ? "Liked" : "Like"} ({likes})
          </Button>
          {canReply && (
            <Button variant="outline" onClick={() => setMode("reply")}>
              Reply
            </Button>
          )}
          {own?.owned ? (
            <>
              {canReply && (
                <Button variant="outline" onClick={() => setMode("edit")}>
                  Edit
                </Button>
              )}
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (
                    !window.confirm(
                      "Delete this comment? Existing replies will be preserved.",
                    )
                  )
                    return;
                  void run(async () => {
                    await accountRequest(path, "DELETE");
                    setRemoved(true);
                  });
                }}
              >
                Delete
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setMode("report")}>
              Report
            </Button>
          )}
        </div>
      ) : (
        <p className="ds-support">{likes} likes</p>
      )}
      {mode === "reply" && (
        <CommentForm
          label={"Reply to " + item.name}
          submit="Post reply"
          onSubmit={async (text) => {
            await post(text, item.id);
            setMode(null);
          }}
          cancel={() => setMode(null)}
        />
      )}
      {mode === "edit" && own?.owned && (
        <CommentForm
          label="Edit your comment"
          submit="Submit edit"
          initial={own.pendingText ?? replacement ?? item.text}
          cancel={() => setMode(null)}
          onSubmit={async (text) => {
            const result = await accountRequest<{
              version: number;
              pending: boolean;
            }>(path, "PATCH", { text, expectedVersion: own.version });
            setOwn({
              ...own,
              version: result.version,
              pendingText: result.pending ? text : undefined,
            });
            if (!result.pending) setReplacement(text);
            setMode(null);
            setMessage(
              result.pending
                ? "Edit submitted for moderation."
                : "Comment updated.",
            );
          }}
        />
      )}
      {mode === "report" && (
        <form
          method="post"
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await accountRequest(path + "/reports", "POST", {
                reasonCode: reason,
              });
              setMode(null);
              setMessage("Report received for private review.");
            });
          }}
        >
          <Field id={reportId} label="Report reason">
            <Select
              id={reportId}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            >
              <option value="SPAM">Spam</option>
              <option value="ABUSE">Abuse</option>
              <option value="OFF_TOPIC">Off topic</option>
              <option value="OTHER">Other</option>
            </Select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              Send report
            </Button>
            <Button variant="outline" onClick={() => setMode(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="ds-label text-destructive">
          {error}
        </p>
      )}
      <p role="status" className="ds-support">
        {message}
      </p>
    </div>
  );
}
