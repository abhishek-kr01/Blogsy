"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { slugify } from "@blogsy/shared";
import type {
  EditorialPage,
  TaxonomyEntry,
  TaxonomyKind,
} from "@blogsy/shared";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/fields";
import { Alert, Status } from "@/components/ui/feedback";
import { Dialog } from "@/components/ui/overlays";
import { accountRequest, authError } from "@/lib/auth-request";
import { MediaPicker } from "./media-library";
import { SeriesOrder } from "./series-order";

const terms = {
  categories: ["Categories", "category"],
  tags: ["Tags", "tag"],
  series: ["Series", "series"],
} as const;
const blank = { id: "", name: "", slug: "", description: "", active: true };

export function TaxonomyManagement({ kind }: { kind: TaxonomyKind }) {
  const [name, singular] = terms[kind];
  const path = "/admin/" + kind;
  const [data, setData] = useState<EditorialPage<TaxonomyEntry>>();
  const [editing, setEditing] = useState<TaxonomyEntry | null>(null);
  const [query, setQuery] = useState({ q: "", page: 1 });
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [readError, setReadError] = useState("");
  const [writeError, setWriteError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      q: query.q,
      page: String(query.page),
    });
    void accountRequest<EditorialPage<TaxonomyEntry>>(
      path + "?" + params,
      "GET",
    ).then(
      (result) => {
        if (active) setData(result);
      },
      (cause) => {
        if (active) setReadError(authError(cause));
      },
    );
    return () => {
      active = false;
    };
  }, [path, query, refresh]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReadError("");
    setData(undefined);
    setQuery({
      q: String(new FormData(event.currentTarget).get("q") ?? ""),
      page: 1,
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const { id, ...input } = editing;
    setBusy(true);
    setWriteError("");
    setMessage("");
    try {
      await accountRequest(
        path + (id ? "/" + id : ""),
        id ? "PATCH" : "POST",
        input,
      );
      setEditing(null);
      setMessage(id ? "Changes saved." : "Entry created.");
      setRefresh((value) => value + 1);
    } catch (cause) {
      setWriteError(authError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: TaxonomyEntry) {
    setBusy(true);
    setMessage("");
    setWriteError("");
    try {
      await accountRequest(path + "/" + row.id, "DELETE", {});
      if (editing?.id === row.id) setEditing(null);
      setMessage("Entry deleted.");
      if (data?.items.length === 1 && query.page > 1)
        setQuery((old) => ({ ...old, page: old.page - 1 }));
      else setRefresh((value) => value + 1);
    } catch (cause) {
      setWriteError(authError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid max-w-5xl gap-5">
      <nav aria-label="Content organization" className="flex flex-wrap gap-3">
        {Object.entries(terms).map(([key, [label]]) => (
          <Link
            key={key}
            href={"/studio/content/" + key}
            prefetch={false}
            aria-current={key === kind ? "page" : undefined}
            className="ds-control ds-label inline-flex items-center rounded-md border border-border px-3 hover:bg-muted"
          >
            {label}
          </Link>
        ))}
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="ds-studio-title">{name}</h1>
          <p className="ds-support mt-1">
            {kind === "series"
              ? "Group private drafts into a series. Public ordering will be available with publishing."
              : "Manage the taxonomy available to your drafts."}
          </p>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            setEditing(blank);
            setWriteError("");
          }}
        >
          New {singular}
        </Button>
      </header>
      {message && <Alert tone="success" title={message} announce />}
      {writeError && <Alert tone="error" title={writeError} announce />}
      {editing && kind === "series" && (
        <MediaPicker
          label="Choose series cover"
          fields="none"
          current={editing.coverAssetId}
          onSelect={(choice) =>
            setEditing({ ...editing, coverAssetId: choice.assetId })
          }
          onRemove={() => setEditing({ ...editing, coverAssetId: null })}
        />
      )}
      {editing && (
        <form
          method="post"
          onSubmit={save}
          aria-label={editing.id ? "Edit " + singular : "New " + singular}
          className="grid gap-3 rounded-lg border border-border bg-card p-4"
        >
          <Field id="taxonomy-name" label="Name">
            <Input
              id="taxonomy-name"
              value={editing.name}
              maxLength={100}
              required
              onChange={(event) => {
                const name = event.target.value;
                setEditing({
                  ...editing,
                  name,
                  slug:
                    !editing.id &&
                    (!editing.slug || editing.slug === slugify(editing.name))
                      ? slugify(name)
                      : editing.slug,
                });
              }}
            />
          </Field>
          <Field id="taxonomy-slug" label="Slug">
            <Input
              id="taxonomy-slug"
              value={editing.slug}
              pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
              maxLength={100}
              required
              onChange={(event) =>
                setEditing({ ...editing, slug: event.target.value })
              }
            />
          </Field>
          <Field id="taxonomy-description" label="Description">
            <Textarea
              id="taxonomy-description"
              value={editing.description}
              maxLength={600}
              onChange={(event) =>
                setEditing({ ...editing, description: event.target.value })
              }
            />
          </Field>
          <label className="ds-label flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={editing.active}
              onChange={(event) =>
                setEditing({ ...editing, active: event.target.checked })
              }
            />
            Available for drafts
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save " + singular}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
      <form
        method="post"
        onSubmit={search}
        className="flex flex-wrap items-end gap-3"
      >
        <Field id="taxonomy-search" label={"Search " + kind}>
          <Input id="taxonomy-search" name="q" type="search" maxLength={120} />
        </Field>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      {readError && (
        <Alert tone="error" title={readError} announce>
          <Button
            variant="ghost"
            onClick={() => {
              setReadError("");
              setRefresh((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </Alert>
      )}
      {!data && !readError && <p role="status">Loading {kind}…</p>}
      {data?.items.length === 0 && (
        <div className="rounded-lg border border-border bg-card p-5">
          <h2 className="ds-ui-heading">
            {query.q ? "No matching entries" : "No " + kind + " yet"}
          </h2>
        </div>
      )}
      {!!data?.items.length && (
        <ul className="grid divide-y divide-border rounded-lg border border-border bg-card">
          {data.items.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="grid min-w-0 gap-2 break-words">
                <p className="ds-ui-heading">{row.name}</p>
                <p className="ds-support">
                  {row.slug}
                  {row.description ? " · " + row.description : ""}
                </p>
                <Status>{row.active ? "Active" : "Inactive"}</Status>
              </div>
              <div className="flex flex-wrap gap-2">
                {kind === "series" && (
                  <SeriesOrder id={row.id} name={row.name} />
                )}
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setWriteError("");
                    setEditing(row);
                    document.getElementById("main")?.scrollIntoView();
                  }}
                >
                  Edit
                </Button>
                <Dialog
                  trigger="Delete"
                  title={"Delete " + row.name + "?"}
                  description="This permanently removes the entry if no draft or retained revision uses it."
                >
                  <Button
                    variant="destructive"
                    disabled={busy}
                    onClick={(event) => {
                      event.currentTarget.closest("dialog")?.close();
                      void remove(row);
                    }}
                  >
                    Delete {singular}
                  </Button>
                </Dialog>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && (data.page > 1 || data.page * data.limit < data.total) && (
        <nav
          aria-label="Taxonomy pages"
          className="flex flex-wrap items-center gap-3"
        >
          <Button
            variant="outline"
            disabled={data.page === 1}
            onClick={() => {
              setData(undefined);
              setQuery((old) => ({ ...old, page: old.page - 1 }));
            }}
          >
            Previous
          </Button>
          <span className="ds-support">Page {data.page}</span>
          <Button
            variant="outline"
            disabled={data.page * data.limit >= data.total}
            onClick={() => {
              setData(undefined);
              setQuery((old) => ({ ...old, page: old.page + 1 }));
            }}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
