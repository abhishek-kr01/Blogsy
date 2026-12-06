"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { DraftRecord } from "@blogsy/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { Alert } from "@/components/ui/feedback";
import {
  accountRequest,
  AuthRequestError,
  authError,
} from "@/lib/auth-request";

export function PublicationActions({
  article,
  ready,
  onChange,
  category,
  tags,
  series,
}: {
  article: DraftRecord;
  ready: boolean;
  onChange: (value: DraftRecord) => void;
  category?: string;
  tags: string[];
  series?: string;
}) {
  const [pending, setPending] = useState<
    "publish" | "unpublish" | "refresh" | null
  >(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const operation = useRef<{ version: number; key: string } | null>(null);
  const { draft, live } = article;
  const label = live ? "Publish update" : "Publish article";
  const path = "/admin/articles/" + article.id;
  async function apply(action: "publish" | "unpublish") {
    if (pending || !ready || needsRefresh) return;
    const updating = !!live;
    setPending(action);
    setError("");
    setMessage("");
    let committed = false;
    try {
      let generation: number;
      if (action === "publish") {
        if (operation.current?.version !== article.draftVersion)
          operation.current = {
            version: article.draftVersion,
            key: crypto.randomUUID(),
          };
        ({ generation } = await accountRequest<{ generation: number }>(
          path + "/publish",
          "POST",
          {
            expectedDraftVersion: article.draftVersion,
            requestKey: operation.current.key,
            confirm: true,
          },
        ));
      } else {
        ({ generation } = await accountRequest<{ generation: number }>(
          path + "/unpublish",
          "POST",
          {
            expectedDraftVersion: article.draftVersion,
            expectedGeneration: article.generation,
            confirm: true,
          },
        ));
      }
      committed = true;
      operation.current = null;
      const current = await accountRequest<DraftRecord>(path, "GET");
      onChange(current);
      setMessage(
        (current.generation ?? 0) > generation
          ? current.live
            ? "A newer publication change is public."
            : "A newer publication change made the article private."
          : action === "publish"
            ? updating
              ? "Article update is published."
              : "Article is published."
            : "Article is unpublished.",
      );
    } catch (cause) {
      if (committed) {
        setNeedsRefresh(true);
        setError(
          action === "publish"
            ? "Publication was confirmed, but the current article status could not be loaded."
            : "Withdrawal was confirmed, but the current article status could not be loaded.",
        );
      } else if (
        cause instanceof AuthRequestError &&
        cause.code !== "INTERNAL_ERROR"
      ) {
        setError(authError(cause));
      } else if (action === "publish") {
        setError(
          "Publication could not be confirmed. Confirm the same saved version again to check the original request.",
        );
      } else {
        setNeedsRefresh(true);
        setError(
          "Withdrawal could not be confirmed. Check the current publication status before trying again.",
        );
      }
    } finally {
      setPending(null);
    }
  }

  async function refreshPublication() {
    setPending("refresh");
    setError("");
    try {
      const current = await accountRequest<DraftRecord>(path, "GET");
      onChange(current);
      setNeedsRefresh(false);
      setMessage(
        current.live
          ? "The article is currently public."
          : "The article is currently private.",
      );
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setPending(null);
    }
  }

  const validation = [
    !draft.title.trim() && "Enter an article title.",
    !draft.categoryId && "Choose a primary category.",
    draft.coverAssetId &&
      !draft.coverAlt?.trim() &&
      "Add alt text to the cover.",
  ].filter(Boolean);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Dialog
          trigger={label}
          triggerDisabled={!ready || !!pending || needsRefresh}
          title={label + "?"}
          description={
            live
              ? "The current version stays public until this saved update is confirmed. Images are checked before publication."
              : "This saved version becomes publicly readable once publication is confirmed. Images are checked before publication."
          }
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 break-words">
            <dt>Version</dt>
            <dd>{article.draftVersion}</dd>
            <dt>Title</dt>
            <dd>{draft.title || "Untitled"}</dd>
            <dt>Public URL</dt>
            <dd>{"/articles/" + draft.slug}</dd>
            {live && live.slug !== draft.slug && (
              <>
                <dt>Current URL</dt>
                <dd>{"/articles/" + live.slug}</dd>
              </>
            )}
            <dt>Category</dt>
            <dd>{category ?? "Choose a category"}</dd>
            <dt>Tags</dt>
            <dd>{tags.join(", ") || "None"}</dd>
            <dt>Series</dt>
            <dd>{series ?? "None"}</dd>
            <dt>Cover</dt>
            <dd>
              {draft.coverAssetId
                ? "Selected · checked on publication"
                : "None selected"}
            </dd>
          </dl>
          {!!validation.length && (
            <Alert tone="error" title="Complete the required fields">
              <ul>
                {validation.map((item) => (
                  <li key={String(item)}>{item}</li>
                ))}
              </ul>
            </Alert>
          )}
          <Button
            disabled={
              !!validation.length || !ready || !!pending || needsRefresh
            }
            onClick={(event) => {
              event.currentTarget.closest("dialog")?.close();
              void apply("publish");
            }}
          >
            Confirm publication
          </Button>
        </Dialog>
        {live && (
          <Link
            className="ds-label underline"
            href={"/articles/" + live.slug}
            prefetch={false}
          >
            View published article
          </Link>
        )}
        {live && (
          <Dialog
            trigger="Unpublish"
            triggerDisabled={!ready || !!pending || needsRefresh}
            title="Unpublish article?"
            description="The public article, discovery entries, and old links will become unavailable. The saved draft and revisions will remain."
            variant="alertdialog"
            confirm={{
              label: "Confirm unpublish",
              destructive: true,
              onConfirm: () => void apply("unpublish"),
            }}
          />
        )}
      </div>
      {!ready && (
        <p className="ds-support">
          Save or resolve draft changes before publishing.
        </p>
      )}
      {live?.hasUnpublishedChanges && (
        <p className="ds-support">Published with unpublished changes</p>
      )}
      <p
        role="status"
        className={message || pending ? "ds-support" : "sr-only"}
      >
        {pending === "publish"
          ? "Publishing…"
          : pending === "unpublish"
            ? "Withdrawing article…"
            : pending === "refresh"
              ? "Checking publication status…"
              : message}
      </p>
      {needsRefresh && (
        <Button
          variant="outline"
          className="w-fit"
          disabled={!!pending}
          onClick={() => void refreshPublication()}
        >
          Check publication status
        </Button>
      )}
      {error && <Alert tone="error" title={error} announce />}
    </div>
  );
}
