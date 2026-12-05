"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import {
  CollectionState,
  Pages,
  useCollection,
  type Page,
} from "@/components/experience/feedback";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/fields";
import { Alert, EmptyState, Status } from "@/components/ui/feedback";
import { Dialog } from "@/components/ui/overlays";
import { accountRequest, authError } from "@/lib/auth-request";
import { WritingAssistant } from "./writing-assistant";

type Revision = {
  id: string;
  number: number;
  title: string;
  source: "SAVE" | "PUBLISH" | "SCHEDULE" | "RESTORE";
  createdAt: string;
  live: boolean;
  scheduled: boolean;
  sameAsDraft: boolean;
};
const revisionLabels = {
  SAVE: "Saved checkpoint",
  PUBLISH: "Published snapshot",
  SCHEDULE: "Scheduled snapshot",
  RESTORE: "Restored snapshot",
};

export function RevisionHistory({ id }: { id: string }) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const base = "/studio/articles/" + id;
  const path = "/admin/articles/" + id + "/revisions";
  const records = useCollection<
    Page<Revision> & { draftVersion: number; lifecycle: string }
  >(path + "?page=" + page);
  async function restore(revision: Revision, expectedDraftVersion: number) {
    setBusy(true);
    setError("");
    try {
      await accountRequest(path + "/" + revision.id + "/restore", "POST", {
        expectedDraftVersion,
        confirm: true,
      });
      router.push(base + "/edit");
    } catch (cause) {
      setError(authError(cause));
      records.refresh();
      setBusy(false);
    }
  }
  return (
    <section className="grid max-w-4xl gap-5">
      <header className="grid gap-3">
        <Link href="/studio/articles" className="w-fit underline">
          Back to articles
        </Link>
        <h1 className="ds-studio-title">Revision history</h1>
        <p className="ds-support">
          Restore a revision to the working draft. The live article and any
          scheduled revision stay as they are.
        </p>
        {records.data?.lifecycle === "ACTIVE" && (
          <Link
            href={base + "/preview"}
            prefetch={false}
            className="w-fit underline"
          >
            Preview current saved draft
          </Link>
        )}
      </header>
      {error && <Alert tone="error" title={error} announce />}
      <CollectionState
        error={records.error}
        loading={!records.data}
        retry={records.refresh}
      />
      {records.data?.total === 0 && (
        <EmptyState title="No retained revisions">
          Save an editorial checkpoint to start a history.
        </EmptyState>
      )}
      {records.data && (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {records.data.items.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="grid min-w-0 gap-2">
                <h2 className="ds-ui-heading break-words">
                  Revision {row.number} · {row.title || "Untitled draft"}
                </h2>
                <p className="ds-meta">
                  {revisionLabels[row.source]} ·{" "}
                  {new Date(row.createdAt).toLocaleString()}
                </p>
                <div className="flex flex-wrap gap-2">
                  {row.live && <Status>Live</Status>}
                  {row.scheduled && <Status>Scheduled</Status>}
                  {row.sameAsDraft && <Status>Matches working draft</Status>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href={base + "/preview?revision=" + row.id}
                  prefetch={false}
                  className="underline"
                >
                  Preview revision
                </Link>
                {records.data?.lifecycle === "ACTIVE" && !row.sameAsDraft && (
                  <Dialog
                    trigger="Restore to draft"
                    title={"Restore revision " + row.number + "?"}
                    description="Your outgoing draft is retained. Review the restored draft before publishing."
                    triggerDisabled={busy}
                    confirm={{
                      label: "Restore to draft",
                      onConfirm: () =>
                        void restore(row, records.data!.draftVersion),
                    }}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {records.data && (
        <Pages page={page} total={records.data.total} choose={setPage} />
      )}
    </section>
  );
}

type Idea = {
  id: string;
  title: string;
  notes: string;
  status: string;
  priority: string | null;
  suggestionId?: string;
  draftId?: string;
  version: number;
};
const states = { OPEN: "Open", PLANNED: "Planned", ARCHIVED: "Archived" };
const priorities = { LOW: "Low", NORMAL: "Normal", HIGH: "High" };
const ideaPath = "/admin/ideas";

function IdeaForm({ idea, saved }: { idea?: Idea; saved: () => void }) {
  const id = useId();
  const [title, setTitle] = useState(idea?.title ?? "");
  const [notes, setNotes] = useState(idea?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stamp = JSON.stringify([title, notes, idea?.version]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await accountRequest(
        idea ? ideaPath + "/" + idea.id : ideaPath,
        idea ? "PATCH" : "POST",
        {
          title,
          notes,
          status: data.get("status"),
          priority: data.get("priority") || null,
          ...(idea ? { expectedVersion: idea.version } : {}),
        },
      );
      form.closest("dialog")?.close();
      saved();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => void submit(event)}
      method="post"
    >
      <Field id={id + "-title"} label="Idea title">
        <Input
          id={id + "-title"}
          value={title}
          maxLength={160}
          required
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      <Field id={id + "-notes"} label="Private notes">
        <Textarea
          id={id + "-notes"}
          value={notes}
          maxLength={6000}
          rows={4}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={id + "-state"} label="Status">
          <Select
            id={id + "-state"}
            name="status"
            defaultValue={idea?.status ?? "OPEN"}
          >
            {Object.entries(states).map(([name, label]) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={id + "-priority"} label="Priority">
          <Select
            id={id + "-priority"}
            name="priority"
            defaultValue={idea?.priority ?? ""}
          >
            <option value="">No priority</option>
            {Object.entries(priorities).map(([name, label]) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {!idea?.suggestionId && (
        <div>
          <WritingAssistant
            tasks={["IDEAS", "TITLES", "OUTLINE"]}
            capture={() => ({ stamp, context: "" })}
            apply={(task, items, source) => {
              if (stamp !== source.stamp)
                throw Error(
                  "The idea changed. Reopen the assistant to review the current text.",
                );
              if (task !== "OUTLINE" && !title) setTitle(items[0]!);
              else {
                const next = [notes, items.join("\n")]
                  .filter(Boolean)
                  .join("\n\n");
                if (next.length > 6000)
                  throw Error("The generated text will not fit in the notes.");
                setNotes(next);
              }
            }}
          />
        </div>
      )}
      {error && <Alert tone="error" title={error} announce />}
      <Button type="submit" disabled={busy} className="w-fit">
        {busy ? "Saving…" : "Save idea"}
      </Button>
    </form>
  );
}

export function IdeasWorkspace() {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const thoughts = useCollection<Page<Idea>>(
    ideaPath +
      "?" +
      new URLSearchParams({
        page: String(page),
        ...(status ? { status } : {}),
      }),
  );
  async function draft(idea: Idea) {
    setBusy(idea.id);
    setError("");
    try {
      const created = await accountRequest<{ draftId: string }>(
        ideaPath + "/" + idea.id + "/convert",
        "POST",
        { expectedVersion: idea.version },
      );
      router.push("/studio/articles/" + created.draftId + "/edit");
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="grid max-w-4xl gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-2">
          <Link href="/studio/articles" className="w-fit underline">
            Back to articles
          </Link>
          <h1 className="ds-studio-title">Ideas</h1>
          <p className="ds-support">Collect and plan private article ideas.</p>
        </div>
        <Dialog
          trigger="New idea"
          title="New idea"
          description="Save a starting point for a future article."
          lazy
        >
          <IdeaForm saved={thoughts.refresh} />
        </Dialog>
      </header>
      <div className="max-w-xs">
        <Field label="Idea status" id="idea-status">
          <Select
            id="idea-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {Object.entries(states).map(([name, label]) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {error && <Alert tone="error" title={error} announce />}
      <CollectionState
        error={thoughts.error}
        loading={!thoughts.data}
        retry={thoughts.refresh}
      />
      {thoughts.data?.total === 0 && (
        <EmptyState title="No matching ideas">
          Add an idea or change the status filter.
        </EmptyState>
      )}
      {!!thoughts.data?.items.length && (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {thoughts.data.items.map((idea) => (
            <li key={idea.id} className="grid gap-3 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="ds-ui-heading break-words">{idea.title}</h2>
                <Status>{states[idea.status as keyof typeof states]}</Status>
                {idea.priority && (
                  <span className="ds-meta">
                    {priorities[idea.priority as keyof typeof priorities]}{" "}
                    priority
                  </span>
                )}
              </div>
              {idea.notes && (
                <p className="whitespace-pre-wrap break-words">{idea.notes}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Dialog
                  trigger="Edit idea"
                  title="Edit idea"
                  description="Update the notes, status or priority."
                  lazy
                >
                  <IdeaForm
                    key={idea.version}
                    idea={idea}
                    saved={thoughts.refresh}
                  />
                </Dialog>
                {idea.draftId ? (
                  <Link
                    className="underline"
                    href={"/studio/articles/" + idea.draftId + "/edit"}
                    prefetch={false}
                  >
                    Open draft
                  </Link>
                ) : (
                  <Button
                    variant="outline"
                    disabled={!!busy}
                    onClick={() => void draft(idea)}
                  >
                    {busy === idea.id ? "Creating draft…" : "Create draft"}
                  </Button>
                )}
                {idea.suggestionId && (
                  <Link
                    className="underline"
                    href={
                      "/studio/community/feedback?item=" + idea.suggestionId
                    }
                    prefetch={false}
                  >
                    View reader suggestion
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {thoughts.data && (
        <Pages page={page} total={thoughts.data.total} choose={setPage} />
      )}
    </div>
  );
}
