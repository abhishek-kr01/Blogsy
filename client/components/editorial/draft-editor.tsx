"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Node, type JSONContent } from "@tiptap/core";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "next/link";
import { TableKit } from "@tiptap/extension-table";
import type {
  DraftInput,
  DraftRecord,
  EditorialPage,
  TaxonomyEntry,
  TaxonomyKind,
} from "@blogsy/shared";
import { EditorShell } from "@/components/shell/editor-shell";
import { FormattingBar } from "./workspace";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/fields";
import { Alert } from "@/components/ui/feedback";
import { Dialog, Popover } from "@/components/ui/overlays";
import {
  accountRequest,
  authError,
  AuthRequestError,
} from "@/lib/auth-request";
import { MetadataFields } from "./draft-metadata";
import { AssetImage } from "./asset-image";
import { MediaPicker } from "./media-library";
import { PublicationActions } from "./publication-actions";
import { ScheduleActions } from "./advanced-actions";
import { WritingAssistant } from "./writing-assistant";
import "./draft-editor.css";

const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  parseHTML: () => [{ tag: "aside[data-callout]" }],
  renderHTML: () => ["aside", { "data-callout": "" }, 0],
});
const links = /^(?:https?:\/\/[^\s]+|mailto:[^\s]+|\/(?!\/)[^\s]*|#[^\s]*)$/i;
const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] },
    link: {
      openOnClick: false,
      autolink: false,
      linkOnPaste: false,
      isAllowedUri: (url, context) =>
        context.defaultValidate(url) && links.test(url) && !url.includes("\\"),
    },
    trailingNode: false,
  }),
  TableKit.configure({ table: { resizable: false } }),
  Callout,
  AssetImage,
];

function LinkControl({ editor }: { editor: Editor }) {
  const [error, setError] = useState("");
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const address = String(new FormData(form).get("href") ?? "").trim();
    if (!links.test(address) || address.includes("\\")) {
      setError("Enter a web address, email link, site path or heading anchor.");
      return;
    }
    if (
      !editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href: address })
        .run()
    ) {
      setError("This address could not be used.");
      return;
    }
    setError("");
    form.closest("dialog")?.close();
  }
  return (
    <Dialog
      trigger="Insert link"
      title="Insert link"
      description="Add a link to the selected text."
    >
      <form method="post" onSubmit={apply} className="grid gap-3">
        <Field id="draft-link" label="Link address" error={error || undefined}>
          <Input
            id="draft-link"
            name="href"
            autoComplete="off"
            maxLength={2048}
            required
            aria-invalid={!!error}
            aria-describedby={error ? "draft-link-error" : undefined}
          />
        </Field>
        <Button type="submit">Apply link</Button>
        {editor.isActive("link") && (
          <Button
            variant="outline"
            onClick={(event) => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              event.currentTarget.closest("dialog")?.close();
            }}
          >
            Remove link
          </Button>
        )}
      </form>
    </Dialog>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const chain = () => editor.chain().focus();
  const buttons: [string, () => unknown, boolean?][] = [
    ["Bold", () => chain().toggleBold().run(), editor.isActive("bold")],
    ["Italic", () => chain().toggleItalic().run(), editor.isActive("italic")],
    [
      "Bulleted list",
      () => chain().toggleBulletList().run(),
      editor.isActive("bulletList"),
    ],
    [
      "Numbered list",
      () => chain().toggleOrderedList().run(),
      editor.isActive("orderedList"),
    ],
    ["Undo", () => chain().undo().run()],
    ["Redo", () => chain().redo().run()],
  ];
  const more: typeof buttons = [
    [
      "Underline",
      () => chain().toggleUnderline().run(),
      editor.isActive("underline"),
    ],
    ["Strike", () => chain().toggleStrike().run(), editor.isActive("strike")],
    ["Inline code", () => chain().toggleCode().run(), editor.isActive("code")],
    [
      "Quote",
      () => chain().toggleBlockquote().run(),
      editor.isActive("blockquote"),
    ],
    [
      "Code block",
      () => chain().toggleCodeBlock().run(),
      editor.isActive("codeBlock"),
    ],
    [
      "Callout",
      () => chain().toggleWrap("callout").run(),
      editor.isActive("callout"),
    ],
    ["Divider", () => chain().setHorizontalRule().run()],
    [
      "Insert table",
      () =>
        chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    ],
  ];
  return (
    <FormattingBar>
      <select
        aria-label="Paragraph style"
        className="ds-select rounded border border-border bg-card px-2"
        value={
          [2, 3, 4].find((level) => editor.isActive("heading", { level })) ?? 0
        }
        onChange={(event) => {
          const level = Number(event.target.value);
          if (level === 2 || level === 3 || level === 4)
            chain().setHeading({ level }).run();
          else chain().setParagraph().run();
        }}
      >
        <option value={0}>Paragraph</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
        <option value={4}>Heading 4</option>
      </select>
      {buttons.map(([label, action, active]) => (
        <Button
          key={label}
          size="compact"
          variant={active ? "secondary" : "ghost"}
          aria-pressed={active}
          onClick={action}
        >
          {label}
        </Button>
      ))}
      <LinkControl editor={editor} />
      <Popover label="More formatting">
        <div className="grid gap-1">
          {more.map(([label, action, active]) => (
            <Button
              key={label}
              variant={active ? "secondary" : "ghost"}
              className="justify-start"
              aria-pressed={active}
              onClick={(event) => {
                event.currentTarget
                  .closest<HTMLElement>("[popover]")
                  ?.hidePopover();
                action();
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      </Popover>
      <MediaPicker
        label="Insert image"
        onSelect={(attrs) =>
          editor
            .chain()
            .focus()
            .insertContent({ type: "assetImage", attrs })
            .run()
        }
      />
      {editor.isActive("table") && (
        <Button
          size="compact"
          variant="ghost"
          onClick={() => chain().deleteTable().run()}
        >
          Remove table
        </Button>
      )}
    </FormattingBar>
  );
}

const comparable = (draft: DraftInput) =>
  JSON.stringify(draft, (_key, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value).sort(([a], [b]) =>
            a < b ? -1 : a > b ? 1 : 0,
          ),
        )
      : value,
  );
const kinds: TaxonomyKind[] = ["categories", "tags", "series"];
type EditorialOptions = Record<TaxonomyKind, TaxonomyEntry[]>;
type SaveState =
  "unsaved" | "saving" | "saved" | "failed" | "offline" | "conflict";
const states: Record<SaveState, string> = {
  unsaved: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
  failed: "Save failed",
  offline: "Offline · changes kept in this tab",
  conflict: "Version conflict",
};

// Keep private edits in this document across Next.js history navigation.
type DraftSnapshot = { draft: DraftInput; version: number };
const pendingDrafts = new Map<
  string,
  DraftSnapshot & { attempted?: DraftSnapshot; settled?: Promise<void> }
>();

function DraftWorkspace({ initial }: { initial: DraftRecord }) {
  const path = "/admin/articles/" + initial.id;
  const [recovered] = useState(() => pendingDrafts.get(initial.id));
  const [draft, setDraft] = useState(recovered?.draft ?? initial.draft);
  const [confirmed, setConfirmed] = useState(initial);
  const [state, setState] = useState<SaveState>(() => {
    if (!recovered || comparable(recovered.draft) === comparable(initial.draft))
      return "saved";
    const attempted = recovered.attempted;
    const ownSave =
      attempted &&
      initial.draftVersion === attempted.version + 1 &&
      comparable(initial.draft) === comparable(attempted.draft);
    return recovered.version === initial.draftVersion || ownSave
      ? "unsaved"
      : "conflict";
  });
  const [message, setMessage] = useState(
    state === "conflict"
      ? "A newer draft exists. Your local edits have been kept."
      : "",
  );
  const [checkpoint, setCheckpoint] = useState("");
  const [retryCheckpoint, setRetryCheckpoint] = useState(false);
  const [options, setOptions] = useState<EditorialOptions>({
    categories: [],
    tags: [],
    series: [],
  });
  const [taxonomyError, setTaxonomyError] = useState("");
  const saving = useRef(false);
  const pendingSave = useRef<Promise<void>>(undefined);
  const attemptedSave = useRef<DraftSnapshot>(undefined);
  const uncertain = useRef<DraftInput | null>(null);
  const latest = useRef(draft);
  const lastSaved = useRef({
    ...initial,
    draftVersion:
      state === "conflict" && recovered
        ? recovered.version
        : initial.draftVersion,
  });
  const dirty = comparable(draft) !== comparable(confirmed.draft);

  const edit = useCallback(
    <K extends keyof DraftInput>(key: K, value: DraftInput[K]) => {
      latest.current = { ...latest.current, [key]: value };
      setDraft(latest.current);
      setCheckpoint("");
      setState((old) =>
        old === "conflict" || old === "saving" ? old : "unsaved",
      );
    },
    [],
  );
  const editor = useEditor({
    extensions,
    content: (recovered?.draft ?? initial.draft).editorJson as JSONContent,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        "aria-label": "Article content",
        role: "textbox",
        "aria-multiline": "true",
        class:
          "draft-prose ds-prose min-h-48 focus:outline-2 focus:outline-primary focus:outline-offset-4",
      },
    },
    onUpdate: ({ editor }) =>
      edit("editorJson", editor.getJSON() as DraftInput["editorJson"]),
  });

  useEffect(
    () => () => {
      const saved = lastSaved.current;
      if (
        !pendingSave.current &&
        !attemptedSave.current &&
        comparable(latest.current) === comparable(saved.draft)
      )
        pendingDrafts.delete(initial.id);
      else
        pendingDrafts.set(initial.id, {
          draft: latest.current,
          version: saved.draftVersion,
          attempted: attemptedSave.current,
          settled: pendingSave.current,
        });
    },
    [initial.id],
  );

  useEffect(() => {
    let active = true;
    async function readOptions(kind: TaxonomyKind) {
      const rows: TaxonomyEntry[] = [];
      for (let page = 1; active; page++) {
        const result = await accountRequest<EditorialPage<TaxonomyEntry>>(
          "/admin/" + kind + "?limit=100&page=" + page,
          "GET",
        );
        rows.push(...result.items);
        if (rows.length >= result.total || result.items.length === 0) break;
      }
      return rows;
    }
    void Promise.all(kinds.map(readOptions)).then(
      ([categories, tags, series]) => {
        if (active)
          setOptions({ categories: categories!, tags: tags!, series: series! });
      },
      (cause) => {
        if (active) setTaxonomyError(authError(cause));
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      !dirty &&
      state !== "saving" &&
      state !== "offline" &&
      state !== "failed"
    )
      return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty, state]);

  const save = useCallback(
    async (explicit: boolean) => {
      if (saving.current || state === "conflict") return;
      if (!navigator.onLine) {
        setState("offline");
        return;
      }
      saving.current = true;
      let settle!: () => void;
      pendingSave.current = new Promise<void>((resolve) => {
        settle = resolve;
      });
      setState("saving");
      setMessage("");
      const snapshot = latest.current;
      const sent = { ...snapshot, slug: snapshot.slug.trim() };
      let accepted = confirmed;
      try {
        if (uncertain.current) {
          const current = await accountRequest<DraftRecord>(path, "GET");
          if (comparable(current.draft) === comparable(uncertain.current)) {
            accepted = current;
            lastSaved.current = current;
            setConfirmed(current);
          } else if (current.draftVersion !== confirmed.draftVersion) {
            throw new AuthRequestError(
              "DRAFT_CONFLICT",
              "A newer draft exists. Your local edits have been kept.",
            );
          }
          uncertain.current = null;
          attemptedSave.current = undefined;
        }
        if (comparable(sent) !== comparable(accepted.draft)) {
          attemptedSave.current = {
            draft: sent,
            version: accepted.draftVersion,
          };
          try {
            accepted = await accountRequest<DraftRecord>(path, "PATCH", {
              expectedDraftVersion: accepted.draftVersion,
              draft: sent,
            });
          } catch (cause) {
            if (
              cause instanceof AuthRequestError &&
              cause.code !== "INTERNAL_ERROR"
            ) {
              attemptedSave.current = undefined;
              throw cause;
            }
            uncertain.current = sent;
            const current = await accountRequest<DraftRecord>(path, "GET");
            uncertain.current = null;
            if (comparable(current.draft) === comparable(sent))
              accepted = current;
            else if (current.draftVersion !== accepted.draftVersion)
              throw new AuthRequestError(
                "DRAFT_CONFLICT",
                "A newer draft exists. Your local edits have been kept.",
              );
            else throw cause;
          }
          lastSaved.current = accepted;
          attemptedSave.current = undefined;
          setConfirmed(accepted);
        }
        if (latest.current === snapshot) {
          latest.current = accepted.draft;
          setDraft(accepted.draft);
        }
        if (explicit) {
          setRetryCheckpoint(true);
          const revision = await accountRequest<{
            revisionNo: number;
            created: boolean;
          }>(path + "/checkpoint", "POST", {
            expectedDraftVersion: accepted.draftVersion,
          });
          setRetryCheckpoint(false);
          setCheckpoint(
            revision.created
              ? "Revision " + revision.revisionNo + " saved."
              : "No changes since revision " + revision.revisionNo + ".",
          );
        }
        setState(
          comparable(latest.current) === comparable(accepted.draft)
            ? "saved"
            : "unsaved",
        );
      } catch (cause) {
        setMessage(authError(cause));
        setState(
          cause instanceof AuthRequestError && cause.code === "DRAFT_CONFLICT"
            ? "conflict"
            : navigator.onLine
              ? "failed"
              : "offline",
        );
      } finally {
        saving.current = false;
        pendingSave.current = undefined;
        settle();
      }
    },
    [confirmed, path, state],
  );

  useEffect(() => {
    if ((!dirty && !uncertain.current) || state !== "unsaved") return;
    const delay = window.setTimeout(() => void save(false), 2000);
    return () => window.clearTimeout(delay);
  }, [draft, dirty, save, state]);

  useEffect(() => {
    const reconnect = () =>
      setState((old) => (old === "offline" ? "unsaved" : old));
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, []);

  function copyDraft() {
    const serialized = JSON.stringify(latest.current, null, 2);
    void navigator.clipboard.writeText(serialized).then(
      () => setCheckpoint("Local draft copied."),
      () =>
        setMessage(
          "Could not copy. Keep this tab open to preserve your edits.",
        ),
    );
  }

  function updatePublication(current: DraftRecord) {
    setConfirmed((previous) => {
      if ((current.generation ?? 0) < (previous.generation ?? 0))
        return previous;
      return {
        ...previous,
        generation: current.generation,
        schedule: current.schedule,
        lifecycle: current.lifecycle,
        live: current.live && {
          ...current.live,
          hasUnpublishedChanges:
            current.live.hasUnpublishedChanges ||
            current.draftVersion !== previous.draftVersion,
        },
      };
    });
  }

  const publicationReady = !dirty && state === "saved" && !retryCheckpoint;
  const writingStamp = () =>
    confirmed.draftVersion + ":" + comparable(latest.current);
  return (
    <EditorShell
      mode="edit"
      published={!!confirmed.live}
      live={{
        status: (
          <span role="status" aria-live="polite" className="ds-support">
            {states[state]}
            {checkpoint && " · " + checkpoint}
          </span>
        ),
        canLeave: () =>
          (!dirty && !saving.current && !uncertain.current) ||
          window.confirm("Leave this editor with unsaved changes?"),
        actions: (
          <>
            <PublicationActions
              article={confirmed}
              ready={!dirty && state === "saved" && !retryCheckpoint}
              onChange={updatePublication}
              category={
                options.categories.find(
                  (item) => item.id === confirmed.draft.categoryId,
                )?.name
              }
              tags={options.tags
                .filter((item) => confirmed.draft.tagIds.includes(item.id))
                .map((item) => item.name)}
              series={
                options.series.find(
                  (item) => item.id === confirmed.draft.seriesId,
                )?.name
              }
            />
            {publicationReady && (
              <Link
                href={"/studio/articles/" + initial.id + "/revisions"}
                prefetch={false}
                className="ds-control ds-label inline-flex items-center rounded-md border border-input px-4"
              >
                Revision history
              </Link>
            )}
            {!dirty && state === "saved" ? (
              <Link
                href={"/studio/articles/" + initial.id + "/preview"}
                prefetch={false}
                className="ds-control ds-label inline-flex items-center rounded-md border border-input px-4"
              >
                Preview saved draft
              </Link>
            ) : (
              <Button
                variant="outline"
                disabled
                title="Save or resolve draft changes before previewing"
              >
                Preview saved draft
              </Button>
            )}
            <Button
              disabled={state === "saving" || state === "conflict"}
              onClick={() => void save(true)}
            >
              Save draft
            </Button>
          </>
        ),
        toolbar: editor ? <Toolbar editor={editor} /> : undefined,
        settings: (prefix) => (
          <MetadataFields
            prefix={prefix}
            draft={draft}
            edit={edit}
            options={options}
            error={taxonomyError}
          />
        ),
      }}
    >
      <div className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-start gap-3">
          <ScheduleActions
            article={confirmed}
            ready={publicationReady}
            onChange={updatePublication}
          />
          {editor && (
            <WritingAssistant
              disabled={!publicationReady}
              tasks={[
                "REWRITE",
                "GRAMMAR",
                "EXPAND",
                "SHORTEN",
                "SUMMARY",
                "TITLES",
                "OUTLINE",
                "DRAFT",
                "IDEAS",
                "SEO",
                "TAGS",
                "NEWSLETTER_EXCERPT",
              ]}
              replaceSelection
              capture={() => {
                const { from, to } = editor.state.selection;
                return {
                  context: editor.state.doc
                    .textBetween(from, to, "\n")
                    .slice(0, 14_000),
                  stamp: writingStamp(),
                  from,
                  to,
                  articleId: confirmed.id,
                  draftVersion: confirmed.draftVersion,
                };
              }}
              apply={(task, items, source, replace) => {
                if (
                  source.stamp !== writingStamp() ||
                  source.from === undefined ||
                  source.to === undefined ||
                  editor.state.selection.from !== source.from ||
                  editor.state.selection.to !== source.to
                )
                  throw Error(
                    "The draft or selection changed. Reopen the assistant to review the current text.",
                  );
                if (task === "TITLES") {
                  edit("title", items[0]!);
                  return;
                }
                if (task === "SEO") {
                  edit("seo", {
                    ...latest.current.seo,
                    title: items[0]!,
                    description: items[1]!,
                  });
                  return;
                }
                if (task === "TAGS") {
                  const name = items[0]!.toLowerCase();
                  const tag = options.tags.find(
                    (entry) =>
                      entry.active && entry.name.toLowerCase() === name,
                  );
                  if (!tag)
                    throw Error(
                      "That tag is not in the current taxonomy. Review tags in Article settings.",
                    );
                  if (!latest.current.tagIds.includes(tag.id)) {
                    if (latest.current.tagIds.length >= 20)
                      throw Error("Remove a tag before adding another.");
                    edit("tagIds", [...latest.current.tagIds, tag.id]);
                  }
                  return;
                }
                const content = items
                  .flatMap((item) => item.split(/\r?\n/))
                  .filter((line) => line.trim())
                  .map((text) => ({
                    type: "paragraph",
                    content: [{ type: "text", text }],
                  }));
                const position = replace
                  ? { from: source.from, to: source.to }
                  : source.to;
                if (!editor.commands.insertContentAt(position, content))
                  throw Error(
                    "This text cannot be inserted into the current selection.",
                  );
              }}
            />
          )}
        </div>

        <Field id="draft-title" label="Title">
          <Input
            id="draft-title"
            value={draft.title}
            onChange={(event) => edit("title", event.target.value)}
            maxLength={200}
            placeholder="Untitled article"
          />
        </Field>
        {(message || state === "conflict") && (
          <Alert tone="error" title={message || states[state]} announce />
        )}
        {state === "conflict" && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={copyDraft}>
              Copy local draft
            </Button>
            <Dialog
              trigger="Reload saved draft"
              title="Reload saved draft?"
              description="Reloading replaces local edits with the latest saved version. Copy your local draft first if you want to keep it."
            >
              <Button
                variant="destructive"
                onClick={() => {
                  latest.current = confirmed.draft;
                  setDraft(confirmed.draft);
                  window.setTimeout(() => window.location.reload(), 0);
                }}
              >
                Discard local edits and reload
              </Button>
            </Dialog>
          </div>
        )}
        {state === "failed" && (
          <Button variant="outline" onClick={() => void save(retryCheckpoint)}>
            {retryCheckpoint ? "Retry revision save" : "Retry draft save"}
          </Button>
        )}
        <EditorContent editor={editor} />
      </div>
    </EditorShell>
  );
}

export function EditDraft({ id }: { id: string }) {
  const [result, setResult] = useState<DraftRecord>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    const read = async () => {
      await pendingDrafts.get(id)?.settled;
      if (active)
        return accountRequest<DraftRecord>("/admin/articles/" + id, "GET");
    };
    void read().then(
      (value) => {
        if (active && value) setResult(value);
      },
      (cause) => {
        if (active) setError(authError(cause));
      },
    );
    return () => {
      active = false;
    };
  }, [id, retry]);
  if (result?.lifecycle && result.lifecycle !== "ACTIVE")
    return (
      <EditorShell mode="edit" live={{}}>
        <Alert
          tone="error"
          title={
            result.purging
              ? "Permanent deletion is in progress."
              : "Restore the article from Studio Articles to edit it."
          }
        />
        <Link href="/studio/articles" className="underline">
          Back to articles
        </Link>
      </EditorShell>
    );
  if (result) return <DraftWorkspace key={id} initial={result} />;
  return (
    <EditorShell
      mode="edit"
      live={{
        status: (
          <span role="status">
            {error ? "Draft unavailable" : "Loading draft…"}
          </span>
        ),
      }}
    >
      {error && (
        <>
          <Alert tone="error" title={error} announce />
          <Button
            onClick={() => {
              setError("");
              setRetry((prev) => prev + 1);
            }}
          >
            Try again
          </Button>
        </>
      )}
    </EditorShell>
  );
}
