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
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const operation = useRef<{ version: number; key: string } | null>(null);
  const { draft, live } = article;
  const label = live ? "Publish update" : "Publish article";
  const path = "/admin/articles/" + article.id;
  async function apply(action: "publish" | "unpublish") {
    if (pending || !ready) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      if (action === "publish") {
        if (operation.current?.version !== article.draftVersion)
          operation.current = {
            version: article.draftVersion,
            key: crypto.randomUUID(),
          };
        await accountRequest(path + "/publish", "POST", {
          expectedDraftVersion: article.draftVersion,
          requestKey: operation.current.key,
          confirm: true,
        });
      } else {
        await accountRequest(path + "/unpublish", "POST", {
          expectedDraftVersion: article.draftVersion,
          expectedGeneration: article.generation,
          confirm: true,
        });
      }
      const current = await accountRequest<DraftRecord>(path, "GET");
      onChange(current);
      setMessage(
        current.live ? "Article is published." : "Article is unpublished.",
      );
      operation.current = null;
    } catch (cause) {
      if (
        cause instanceof AuthRequestError &&
        cause.code !== "INTERNAL_ERROR"
      ) {
        setError(authError(cause));
      } else {
        setError(
          action === "publish"
            ? "The publication outcome could not be confirmed. Try again to check the same request."
            : "Withdrawal could not be confirmed. Reload the saved article state.",
        );
      }
    } finally {
      setPending(false);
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
        {ready && !pending ? (
          <Dialog
            trigger={label}
            title={label + "?"}
            description="Review the saved draft before making it public. Images are checked before publication."
          >
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 break-words">
              <dt>Version</dt>
              <dd>{article.draftVersion}</dd>
              <dt>Title</dt>
              <dd>{draft.title || "Untitled"}</dd>
              <dt>Slug</dt>
              <dd>{draft.slug}</dd>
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
              disabled={!!validation.length}
              onClick={(event) => {
                event.currentTarget.closest("dialog")?.close();
                void apply("publish");
              }}
            >
              Confirm publication
            </Button>
          </Dialog>
        ) : (
          <Button variant="outline" disabled>
            {pending ? "Updating publication…" : label}
          </Button>
        )}
        {live && (
          <Link
            className="ds-label underline"
            href={"/articles/" + live.slug}
            prefetch={false}
          >
            View published article
          </Link>
        )}
        {live && ready && !pending && (
          <Dialog
            trigger="Unpublish"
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
      {(pending || message) && (
        <p role="status" className="ds-support">
          {pending ? "Updating publication…" : message}
        </p>
      )}
      {error && <Alert tone="error" title={error} announce />}
    </div>
  );
}
