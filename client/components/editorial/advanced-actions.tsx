"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import {
  scheduleInstants,
  type DraftRecord,
  type ArticleListItem,
} from "@blogsy/shared";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/fields";
import { Alert } from "@/components/ui/feedback";
import { Dialog } from "@/components/ui/overlays";
import { useCollection } from "@/components/experience/feedback";
import { accountRequest, authError } from "@/lib/auth-request";

type LifecycleData = Pick<
  DraftRecord,
  "id" | "draftVersion" | "generation" | "live" | "purgeAfter" | "purging"
>;
type Versions = { items: { id: string; number: number; title: string }[] };
type ScheduleOperation = "CANCEL" | "PUBLISH_NOW" | "RETRY";
const scheduleLabels = {
  CANCEL: "Cancel schedule",
  PUBLISH_NOW: "Publish scheduled revision now",
  RETRY: "Retry scheduled publication",
} as const;

function ScheduleForm({
  article,
  done,
  busy,
}: {
  article: DraftRecord;
  done: (form: HTMLFormElement, values: object) => Promise<void>;
  busy: boolean;
}) {
  const id = useId();
  const [local, setLocal] = useState(() =>
    article.schedule
      ? new Intl.DateTimeFormat("sv-SE", {
          timeZone: article.schedule.timezone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        })
          .format(new Date(article.schedule.runAt))
          .replace(" ", "T")
      : "",
  );
  const [timezone, setTimezone] = useState(
    () =>
      article.schedule?.timezone ||
      Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [instant, setInstant] = useState(article.schedule?.runAt ?? "");
  const choices = scheduleInstants(local, timezone);
  const versions = useCollection<Versions>(
    "/admin/articles/" + article.id + "/revisions?limit=50",
  );
  return (
    <form
      method="post"
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        void done(form, {
          local,
          timezone,
          runAt: choices.length === 1 ? choices[0] : instant,
          revisionId: new FormData(form).get("revisionId") || undefined,
        });
      }}
    >
      <Field id={id + "-when"} label="Local date and time">
        <Input
          id={id + "-when"}
          type="datetime-local"
          required
          value={local}
          onChange={(event) => {
            setLocal(event.target.value);
            setInstant("");
          }}
        />
      </Field>
      <Field
        id={id + "-zone"}
        label="Timezone"
        hint="Use a timezone such as Asia/Kolkata or America/New_York."
      >
        <Input
          id={id + "-zone"}
          value={timezone}
          required
          maxLength={80}
          onChange={(event) => {
            setTimezone(event.target.value);
            setInstant("");
          }}
        />
      </Field>
      {local && choices.length === 0 && (
        <p role="status" className="ds-support">
          This time does not occur in the selected timezone, or the timezone is
          invalid.
        </p>
      )}
      {choices.length > 1 && (
        <Field id={id + "-occurrence"} label="Choose an occurrence">
          <Select
            id={id + "-occurrence"}
            required
            value={instant}
            onChange={(event) => setInstant(event.target.value)}
          >
            <option value="">Select an occurrence</option>
            {choices.map((value, index) => (
              <option key={value} value={value}>
                {index === 0 ? "First occurrence" : "Second occurrence"} (
                {value.slice(11, 16)} UTC)
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field id={id + "-version"} label="Article revision">
        <Select
          id={id + "-version"}
          name="revisionId"
          defaultValue={article.schedule?.revisionId ?? ""}
        >
          <option value="">Snapshot the current saved draft</option>
          {article.schedule && (
            <option value={article.schedule.revisionId}>
              Keep the scheduled revision
            </option>
          )}
          {versions.data?.items
            .filter((version) => version.id !== article.schedule?.revisionId)
            .map((version) => (
              <option key={version.id} value={version.id}>
                Revision {version.number} · {version.title || "Untitled"}
              </option>
            ))}
        </Select>
      </Field>
      <Button
        type="submit"
        className="w-fit"
        disabled={busy || !choices.length || (choices.length > 1 && !instant)}
      >
        {busy ? "Saving…" : "Confirm schedule"}
      </Button>
    </form>
  );
}

export function ScheduleActions({
  article,
  ready,
  onChange,
}: {
  article: DraftRecord;
  ready: boolean;
  onChange: (row: DraftRecord) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const path = "/admin/articles/" + article.id;
  const schedule = article.schedule;
  async function send(
    action: ScheduleOperation | "SET" | "REFRESH",
    body: object = {},
    form?: HTMLFormElement,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    let committed = false;
    try {
      if (action === "CANCEL") {
        await accountRequest(
          path + "/schedule",
          "DELETE",
          {},
          { ifMatch: '"' + (article.generation ?? 0) + '"' },
        );
        committed = true;
      } else if (action !== "REFRESH") {
        await accountRequest(
          path + (action === "SET" ? "/schedule" : "/schedule/action"),
          "POST",
          {
            confirm: true,
            ...(action === "SET"
              ? {
                  expectedDraftVersion: article.draftVersion,
                  expectedScheduleGeneration: article.generation ?? 0,
                  ...body,
                }
              : { action, expectedGeneration: article.generation ?? 0 }),
          },
        );
        committed = true;
      }
      onChange(await accountRequest<DraftRecord>(path, "GET"));
      form?.closest("dialog")?.close();
      setNotice(
        action === "SET"
          ? "Schedule saved."
          : action === "CANCEL"
            ? "Schedule canceled."
            : action === "REFRESH"
              ? "Publication status refreshed."
              : "Publication queued. Refresh to check the outcome.",
      );
    } catch (cause) {
      setError(
        committed
          ? "The action was saved. Refresh publication status before continuing."
          : authError(cause),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Scheduled publishing" className="grid gap-2">
      {schedule && (
        <p className="ds-support">
          {schedule.failure
            ? schedule.failure === "PUBLICATION_MEDIA"
              ? "An image could not be verified. Scheduled for "
              : "Scheduled publication failed. Scheduled for "
            : schedule.retryAt
              ? "Retry scheduled for "
              : "Scheduled for "}
          {new Intl.DateTimeFormat("en", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: schedule.timezone,
          }).format(new Date(schedule.retryAt ?? schedule.runAt))}
          {" · " + schedule.timezone}.{" "}
          {article.live && "The current article is still live."}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Dialog
          trigger={schedule ? "Reschedule" : "Schedule publication"}
          title={schedule ? "Reschedule publication" : "Schedule publication"}
          description="Blogsy publishes the selected saved revision. Editing the working draft leaves this revision unchanged."
          lazy
          triggerDisabled={!ready || busy}
        >
          <ScheduleForm
            article={article}
            busy={busy}
            done={(form, values) => send("SET", values, form)}
          />
          {error && <Alert tone="error" title={error} announce />}
        </Dialog>
        {schedule &&
          (schedule.failure
            ? (["RETRY", "CANCEL"] as const)
            : (["PUBLISH_NOW", "CANCEL"] as const)
          ).map((action) => (
            <Dialog
              key={action}
              trigger={scheduleLabels[action]}
              title={scheduleLabels[action] + "?"}
              description={
                action === "CANCEL"
                  ? "The saved draft and any live version will remain available."
                  : "Blogsy will queue the scheduled revision for the next publishing job."
              }
              triggerDisabled={busy}
              confirm={{
                label: scheduleLabels[action],
                onConfirm: () => void send(action),
              }}
            />
          ))}
        {(schedule || error) && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => void send("REFRESH")}
          >
            Refresh publication status
          </Button>
        )}
      </div>
      {notice && (
        <p role="status" className="ds-support">
          {notice}
        </p>
      )}
      {error && <Alert tone="error" title={error} announce />}
    </section>
  );
}

export function ArticleLifecycle({
  row,
  status,
  changed,
}: {
  row: LifecycleData;
  status: ArticleListItem["status"];
  changed: () => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const path = "/admin/articles/" + row.id;
  async function apply(action: "ARCHIVE" | "TRASH" | "RESTORE") {
    setBusy(true);
    setError("");
    try {
      await accountRequest(path + "/" + action.toLowerCase(), "POST", {
        expectedGeneration: row.generation ?? 0,
        confirm: true,
        ...(action === "RESTORE"
          ? {}
          : { expectedDraftVersion: row.draftVersion }),
      });
      changed();
      setNotice(
        action === "RESTORE"
          ? "Restored as a private draft."
          : action === "TRASH"
            ? "Article moved to Trash."
            : "Article archived.",
      );
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  async function purge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (fields.get("confirm") !== "DELETE") {
      setError("Type DELETE to confirm permanent deletion.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { proof } = await accountRequest<{ proof: string }>(
        "/admin/reauth",
        "POST",
        {
          operation: "article-purge",
          password: fields.get("password"),
          code: fields.get("code"),
        },
      );
      form.reset();
      await accountRequest(path, "DELETE", {
        expectedGeneration: row.generation ?? 0,
        confirm: "DELETE",
        proof,
      });
      form.closest("dialog")?.close();
      changed();
      setNotice("Permanent deletion queued.");
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  if (row.purging)
    return (
      <p role="status" className="ds-support">
        Permanently deleting…
      </p>
    );
  const trash = status === "trashed";
  const archived = status === "archived";
  return (
    <div className="grid gap-2">
      {trash && row.purgeAfter && (
        <p className="ds-support">
          Eligible for permanent deletion on{" "}
          {new Date(row.purgeAfter).toLocaleDateString()}.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={"/studio/articles/" + row.id + "/revisions"}
          prefetch={false}
          className="underline"
        >
          Revision history
        </Link>
        {!trash && !archived && (
          <Dialog
            trigger="Archive"
            title="Archive article?"
            description="This withdraws the live article and cancels its schedule. You can restore a private draft later."
            triggerDisabled={busy}
            confirm={{
              label: "Archive",
              onConfirm: () => void apply("ARCHIVE"),
            }}
          />
        )}
        {!trash && (
          <Dialog
            trigger="Move to Trash"
            title="Move article to Trash?"
            description="This withdraws the article and cancels its schedule. Trash is eligible for permanent cleanup after 30 days."
            triggerDisabled={busy}
            confirm={{
              label: "Move to Trash",
              destructive: true,
              onConfirm: () => void apply("TRASH"),
            }}
          />
        )}
        {(trash || archived) && (
          <Dialog
            trigger="Restore article"
            title="Restore as a private draft?"
            description="The saved article and its revisions return to editing. Publication requires a separate action."
            triggerDisabled={busy}
            confirm={{
              label: "Restore draft",
              onConfirm: () => void apply("RESTORE"),
            }}
          />
        )}
        {trash && (
          <Dialog
            trigger="Delete permanently"
            title="Delete article permanently?"
            description="This removes the article, retained revisions, and its reader discussion. Confirm your password and a current verification code."
            lazy
          >
            <form
              method="post"
              onSubmit={(event) => void purge(event)}
              className="grid gap-3"
            >
              <Field id={id + "-confirm"} label="Type DELETE">
                <Input id={id + "-confirm"} name="confirm" required />
              </Field>
              <Field id={id + "-password"} label="Studio password">
                <Input
                  id={id + "-password"}
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Field id={id + "-code"} label="Verification code">
                <Input
                  id={id + "-code"}
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  required
                />
              </Field>
              {error && <Alert tone="error" title={error} announce />}
              <Button
                variant="destructive"
                type="submit"
                className="w-fit"
                disabled={busy}
              >
                Confirm permanent deletion
              </Button>
            </form>
          </Dialog>
        )}
      </div>
      {error && <Alert tone="error" title={error} announce />}
      {notice && (
        <p role="status" className="ds-support">
          {notice}
        </p>
      )}
    </div>
  );
}
