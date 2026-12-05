"use client";

import { useId, useState } from "react";
import { writingTasks, type WritingTask } from "@blogsy/shared";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/fields";
import { Alert } from "@/components/ui/feedback";
import { Dialog } from "@/components/ui/overlays";
import { accountRequest, authError } from "@/lib/auth-request";

export type WritingContext = {
  context: string;
  stamp: string;
  from?: number;
  to?: number;
  articleId?: string;
  draftVersion?: number;
};
type Options = {
  tasks: WritingTask[];
  capture: () => WritingContext;
  apply: (
    task: WritingTask,
    text: string[],
    source: WritingContext,
    replace: boolean,
  ) => void;
  replaceSelection?: boolean;
  disabled?: boolean;
};

export function WritingAssistant(props: Options) {
  return (
    <Dialog
      trigger="Writing assistant"
      title="Writing assistant"
      lazy
      triggerDisabled={props.disabled}
      description="Review what you send to Gemini. Use your own editorial text and leave out private reader information."
    >
      <WritingReview {...props} />
    </Dialog>
  );
}

function WritingReview({ tasks, capture, apply, replaceSelection }: Options) {
  const prefix = useId();
  const [task, setTask] = useState<WritingTask>(tasks[0]!);
  const [source] = useState(capture);
  const [context, setContext] = useState(source.context);
  const [instruction, setInstruction] = useState("");
  const [items, setItems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function generate() {
    setBusy(true);
    setError("");
    setItems([]);
    try {
      const result = await accountRequest<{ items: string[] }>(
        "/admin/ai/writing",
        "POST",
        {
          task,
          context,
          instruction,
          articleId: source.articleId,
          draftVersion: source.draftVersion,
        },
        { timeout: 35_000 },
      );
      setItems(result.items);
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  function accept(
    button: HTMLButtonElement,
    entries: string[],
    replace: boolean,
  ) {
    setError("");
    try {
      apply(task, entries, source, replace);
      button.closest("dialog")?.close();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The editing context changed. Generate again from the current version.",
      );
    }
  }
  const seo = task === "SEO";
  return (
    <div className="grid gap-4">
      <Field label="Writing task" id={prefix + "-task"}>
        <Select
          id={prefix + "-task"}
          value={task}
          disabled={busy}
          onChange={(event) => {
            setTask(event.target.value as WritingTask);
            setItems([]);
            setError("");
          }}
        >
          {tasks.map((value) => (
            <option key={value} value={value}>
              {writingTasks[value]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Text to send" id={prefix + "-context"}>
        <Textarea
          id={prefix + "-context"}
          value={context}
          rows={4}
          maxLength={14_000}
          disabled={busy}
          onChange={(event) => {
            setContext(event.target.value);
            setItems([]);
          }}
        />
      </Field>
      <Field label="Instructions or tone" id={prefix + "-instruction"}>
        <Textarea
          id={prefix + "-instruction"}
          value={instruction}
          rows={2}
          maxLength={2000}
          disabled={busy}
          onChange={(event) => {
            setInstruction(event.target.value);
            setItems([]);
          }}
        />
      </Field>
      <Button
        type="button"
        className="w-fit"
        disabled={busy || (!context.trim() && !instruction.trim())}
        onClick={() => void generate()}
      >
        {busy ? "Generating…" : "Generate preview"}
      </Button>
      {busy && (
        <p role="status" className="ds-support">
          Waiting for Gemini.
        </p>
      )}
      {error && <Alert tone="error" title={error} announce />}
      {!!items.length && (
        <section className="grid gap-3" aria-label="Generated preview">
          <h3 className="ds-ui-heading" role="status">
            Review generated text
          </h3>
          {items.map((item, index) => (
            <div
              key={index}
              className="grid gap-2 rounded-md border border-border p-3"
            >
              {seo && (
                <span className="ds-meta">
                  {index === 0 ? "SEO title" : "SEO description"}
                </span>
              )}
              <p className="whitespace-pre-wrap break-words">{item}</p>
              {!seo && task !== "OUTLINE" && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={(e) => accept(e.currentTarget, [item], false)}
                  >
                    {task === "TITLES"
                      ? "Use as title"
                      : task === "TAGS"
                        ? "Add existing tag"
                        : "Insert text"}
                  </Button>
                  {replaceSelection &&
                    source.from !== source.to &&
                    !["IDEAS", "TITLES", "TAGS"].includes(task) && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={(e) => accept(e.currentTarget, [item], true)}
                      >
                        Replace selection
                      </Button>
                    )}
                </div>
              )}
            </div>
          ))}
          {(seo || task === "OUTLINE") && (
            <Button
              type="button"
              className="w-fit"
              variant="outline"
              onClick={(e) => accept(e.currentTarget, items, false)}
            >
              {seo ? "Use SEO title and description" : "Insert outline"}
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
