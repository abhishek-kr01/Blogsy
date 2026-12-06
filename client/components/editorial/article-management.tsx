"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import type {
  ArticleListItem,
  DraftRecord,
  EditorialPage,
} from "@blogsy/shared";
import { EditorShell } from "@/components/shell/editor-shell";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/fields";
import { Alert, Status } from "@/components/ui/feedback";
import { Dialog } from "@/components/ui/overlays";
import { accountRequest, authError } from "@/lib/auth-request";

import { ArticleLifecycle } from "./advanced-actions";

const statuses = {
  all: "All statuses",
  draft: "Draft",
  published: "Published",
  scheduled: "Scheduled",
  archived: "Archived",
  trashed: "Trashed",
};
export function NewDraft() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function create() {
    setBusy(true);
    setError("");
    try {
      const draft = await accountRequest<DraftRecord>(
        "/admin/articles",
        "POST",
        {},
      );
      router.replace("/studio/articles/" + draft.id + "/edit");
    } catch (cause) {
      setError(authError(cause));
      setBusy(false);
    }
  }
  return (
    <EditorShell mode="new" live={{}}>
      <div className="grid gap-4">
        <p className="ds-support">
          Start with a private draft. You can add content and metadata as you
          write.
        </p>
        {error && <Alert tone="error" title={error} announce />}
        <Button disabled={busy} onClick={() => void create()}>
          {busy ? "Creating…" : "Create draft"}
        </Button>
      </div>
    </EditorShell>
  );
}

export function ArticleList() {
  const router = useRouter();
  const [filters, setFilters] = useState({
    q: "",
    status: "all",
    sort: "updated",
    page: 1,
  });
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<EditorialPage<ArticleListItem>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({
      ...filters,
      page: String(filters.page),
    });
    void accountRequest<EditorialPage<ArticleListItem>>(
      "/admin/articles?" + query,
      "GET",
    ).then(
      (result) => {
        if (active) setData(result);
      },
      (cause) => {
        if (active) setError(authError(cause));
      },
    );
    return () => {
      active = false;
    };
  }, [filters, refresh]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setData(undefined);
    setError("");
    setFilters({
      q: String(fields.get("q") ?? ""),
      status: String(fields.get("status")),
      sort: String(fields.get("sort")),
      page: 1,
    });
  }

  async function duplicate(row: ArticleListItem) {
    setError("");
    setBusy(true);
    try {
      const copy = await accountRequest<DraftRecord>(
        "/admin/articles/" + row.id + "/duplicate",
        "POST",
        {},
      );
      router.push("/studio/articles/" + copy.id + "/edit");
    } catch (cause) {
      setError(authError(cause));
      setBusy(false);
    }
  }

  return (
    <div className="grid max-w-6xl gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="ds-studio-title">Articles</h1>
          <p className="ds-support mt-1">
            Manage private drafts and published articles in Studio.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/studio/ideas"
            className="ds-control ds-label inline-flex items-center rounded-md border border-input px-4"
            prefetch={false}
          >
            Ideas
          </Link>
          <Link
            href="/studio/articles/new"
            prefetch={false}
            className="ds-control ds-label inline-flex items-center rounded-md bg-primary px-4 text-primary-foreground"
          >
            New article
          </Link>
        </div>
      </header>
      <form
        method="post"
        onSubmit={search}
        className="grid items-end gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <Field id="articles-search" label="Search articles">
          <Input
            id="articles-search"
            name="q"
            type="search"
            maxLength={120}
            defaultValue={filters.q}
          />
        </Field>
        <Field id="articles-status" label="Status">
          <Select
            id="articles-status"
            name="status"
            defaultValue={filters.status}
          >
            {Object.entries(statuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="articles-sort" label="Sort by">
          <Select id="articles-sort" name="sort" defaultValue={filters.sort}>
            <option value="updated">Last updated</option>
            <option value="created">Newest first</option>
            <option value="title">Title A–Z</option>
          </Select>
        </Field>
        <Button type="submit" variant="outline">
          Apply filters
        </Button>
      </form>
      {error && (
        <Alert tone="error" title={error} announce>
          <Button
            variant="ghost"
            onClick={() => {
              setError("");
              setRefresh((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </Alert>
      )}
      {!data && !error && <p role="status">Loading articles…</p>}
      {data?.items.length === 0 && (
        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="ds-ui-heading">
            {filters.q || filters.status !== "all"
              ? "No matching articles"
              : "No articles yet"}
          </h2>
          <p className="ds-support mt-2">
            Create a new draft or change your filters.
          </p>
        </div>
      )}
      {!!data?.items.length && (
        <ul className="grid divide-y divide-border rounded-lg border border-border bg-card">
          {data.items.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-4 p-4"
            >
              <div className="grid min-w-0 flex-1 gap-2">
                {row.status === "archived" || row.status === "trashed" ? (
                  <h2 className="ds-ui-heading break-words">
                    {row.title.trim() || "Untitled article"}
                  </h2>
                ) : (
                  <Link
                    prefetch={false}
                    href={"/studio/articles/" + row.id + "/edit"}
                    className="ds-ui-heading break-words hover:underline"
                  >
                    {row.title.trim() || "Untitled article"}
                  </Link>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Status>
                    {row.live && row.schedule
                      ? "Published with scheduled update"
                      : row.live?.hasUnpublishedChanges
                        ? "Published with unpublished changes"
                        : statuses[row.status]}
                  </Status>
                  {row.schedule?.failure && <Status>Schedule failed</Status>}
                  <span className="ds-support">
                    {[row.category, row.series].filter(Boolean).join(" · ")}
                  </span>
                </div>
                <p className="ds-meta">
                  Updated {new Date(row.updatedAt).toLocaleString()}
                </p>
                <div className="flex flex-wrap gap-3">
                  {row.status !== "archived" && row.status !== "trashed" && (
                    <Link
                      prefetch={false}
                      href={"/studio/articles/" + row.id + "/preview"}
                      className="underline"
                    >
                      Preview saved draft
                    </Link>
                  )}
                  {row.live && (
                    <Link
                      prefetch={false}
                      href={"/articles/" + row.live.slug}
                      className="underline"
                    >
                      View published article
                    </Link>
                  )}
                </div>
              </div>
              {!row.purging && (
                <Dialog
                  trigger="Duplicate draft"
                  title="Duplicate article?"
                  description="Create an independent private draft with a new slug."
                >
                  <Button
                    disabled={busy}
                    onClick={(event) => {
                      event.currentTarget.closest("dialog")?.close();
                      void duplicate(row);
                    }}
                  >
                    Duplicate
                  </Button>
                </Dialog>
              )}
              <ArticleLifecycle
                row={row}
                status={row.status}
                changed={() => setRefresh((value) => value + 1)}
              />
            </li>
          ))}
        </ul>
      )}
      {data && (data.page > 1 || data.page * data.limit < data.total) && (
        <nav aria-label="Article pages" className="flex items-center gap-3">
          <Button
            variant="outline"
            disabled={data.page === 1}
            onClick={() => {
              setData(undefined);
              setFilters((old) => ({ ...old, page: old.page - 1 }));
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
              setFilters((old) => ({ ...old, page: old.page + 1 }));
            }}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}

export function EditorialCounts() {
  const [counts, setCounts] = useState<{ articles: number; drafts: number }>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void Promise.all([
      accountRequest<EditorialPage<ArticleListItem>>(
        "/admin/articles?limit=1",
        "GET",
      ),
      accountRequest<EditorialPage<ArticleListItem>>(
        "/admin/articles?limit=1&status=draft",
        "GET",
      ),
    ]).then(
      ([all, drafts]) => {
        if (active) setCounts({ articles: all.total, drafts: drafts.total });
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);
  if (!counts)
    return (
      <p className="ds-support" role="status">
        {error ? "Article counts are unavailable." : "Loading article counts…"}
      </p>
    );
  return (
    <dl className="grid grid-cols-2 gap-4">
      <div>
        <dt className="ds-support">Articles</dt>
        <dd className="ds-studio-title">{counts.articles}</dd>
      </div>
      <div>
        <dt className="ds-support">Private drafts</dt>
        <dd className="ds-studio-title">{counts.drafts}</dd>
      </div>
    </dl>
  );
}
