"use client";

import { Bold, Heart, Italic, Info, Link2, Menu } from "lucide-react";
import { useState, type MouseEvent } from "react";
import { Button, IconButton } from "@/components/ui/button";
import {
  Choice,
  Field,
  Input,
  SearchInput,
  Textarea,
} from "@/components/ui/fields";
import {
  Alert,
  EmptyState,
  Progress,
  Skeleton,
  Spinner,
  Status,
  Toast,
} from "@/components/ui/feedback";
import { Avatar, NavLink } from "@/components/shared/navigation";
import { Dialog, Popover, Tooltip } from "@/components/ui/overlays";
import {
  FilterChip,
  Metric,
  Pagination,
  Table,
  TableCell,
  TableHeading,
} from "@/components/ui/data";
import {
  CommentThread,
  NotificationItem,
  ReactionButton,
  SavedArticleRow,
} from "@/components/shared/community";
import {
  FormattingBar,
  MediaThumbnail,
  SaveStatus,
  SuggestionPreview,
} from "@/components/editorial/workspace";
import sampleCover from "@/src/assets/blog_pic_9.png";
import { Specimen } from "./specimen";

const sampleRows = [
  { id: 1, title: "Quiet interfaces", views: 312, status: "Published" },
  { id: 2, title: "Writing with space", views: 0, status: "Draft" },
  { id: 3, title: "Type and rhythm", views: 16, status: "Draft" },
  { id: 4, title: "Reading on small screens", views: 42, status: "Published" },
];

export function Data() {
  const [search, setSearch] = useState("");
  const [filtered, setFiltered] = useState(false);
  const [sort, setSort] = useState<"ascending" | "descending" | "none">("none");
  const [page, setPage] = useState(1);
  const rows = sampleRows.filter(
    (row) =>
      (!filtered || row.status === "Draft") &&
      row.title.toLowerCase().includes(search.toLowerCase()),
  );
  if (sort !== "none")
    rows.sort((a, b) =>
      sort === "ascending" ? a.views - b.views : b.views - a.views,
    );
  return (
    <>
      <Specimen title="Table and filters">
        <Field id="sample-filter" label="Search articles">
          <SearchInput
            id="sample-filter"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            aria-pressed={filtered}
            onClick={() => {
              setFiltered(!filtered);
              setPage(1);
            }}
          >
            Drafts only
          </Button>
          {filtered && (
            <FilterChip
              label="Draft"
              onRemove={() => {
                setFiltered(false);
                setPage(1);
              }}
            />
          )}
        </div>
        {rows.length ? (
          <Table label="Illustrative articles">
            <thead>
              <tr>
                <TableHeading>Select</TableHeading>
                <TableHeading>Article</TableHeading>
                <TableHeading>Status</TableHeading>
                <TableHeading
                  sort={sort}
                  action={() => {
                    setSort(sort === "ascending" ? "descending" : "ascending");
                    setPage(1);
                  }}
                >
                  Views
                </TableHeading>
              </tr>
            </thead>
            <tbody>
              {rows.slice((page - 1) * 2, page * 2).map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-hover-surface has-checked:bg-accent"
                >
                  <TableCell>
                    <Choice aria-label={"Select " + row.title}>
                      <span className="sr-only">{row.title}</span>
                    </Choice>
                  </TableCell>
                  <TableCell>{row.title}</TableCell>
                  <TableCell>
                    <Status
                      tone={row.status === "Draft" ? "neutral" : "success"}
                    >
                      {row.status}
                    </Status>
                  </TableCell>
                  <TableCell className="ds-numeric text-right">
                    {row.views}
                  </TableCell>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No results">
            Try another search or clear the filter.
          </EmptyState>
        )}
        <Pagination
          page={page}
          total={Math.ceil(rows.length / 2)}
          onPage={setPage}
        />
      </Specimen>
      <Specimen title="Metrics and loading states">
        <div className="grid gap-2 sm:grid-cols-2">
          <Metric label="Articles" value={0} context="Illustrative zero" />
          <Metric
            label="Views"
            value={null}
            context="No measurement available"
          />
        </div>
        <figure className="grid gap-2 rounded-lg border border-border p-3">
          <figcaption className="ds-label">Article views by edition</figcaption>
          <ul className="grid gap-2">
            {[
              { edition: "First edition", views: 12 },
              { edition: "Second edition", views: 20 },
            ].map((row) => (
              <li key={row.edition} className="grid gap-1">
                <div className="ds-meta ds-numeric flex justify-between gap-2">
                  <span>{row.edition}</span>
                  <span>{row.views} views</span>
                </div>
                <div aria-hidden="true" className="h-2 rounded bg-muted">
                  <div
                    className="h-full rounded bg-primary"
                    style={{ width: (row.views / 20) * 100 + "%" }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </figure>
        <div className="grid gap-2">
          <Spinner label="Loading articles" />
          <Skeleton className="w-4/5" />
          <Skeleton className="w-1/2" />
        </div>
      </Specimen>
    </>
  );
}

export function Feedback() {
  const [notice, setNotice] = useState(false);
  return (
    <>
      <Specimen title="Dialogs and overlays">
        <div className="flex flex-wrap items-center gap-2">
          <Dialog
            trigger="Open dialog"
            title="Component settings"
            description="Edit the example label inside this dialog."
          >
            <Field id="dialog-label" label="Label">
              <Input id="dialog-label" />
            </Field>
          </Dialog>
          <Dialog
            trigger="Review removal"
            title="Remove this draft?"
            description="This specimen illustrates a destructive confirmation."
            variant="alertdialog"
            confirm={{ label: "Remove draft", destructive: true }}
          />
          <Popover label="Filter options">
            <Choice>Show draft specimens</Choice>
          </Popover>
          <Tooltip
            label="About this specimen"
            description="An example of overlay behavior."
          >
            <Info aria-hidden="true" />
          </Tooltip>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={notice}
            onClick={() => setNotice(true)}
          >
            Show notification
          </Button>
        </div>
        {notice && (
          <Toast
            action={
              <Button
                size="compact"
                variant="ghost"
                onClick={() => setNotice(false)}
              >
                Dismiss
              </Button>
            }
          >
            Example notification.
          </Toast>
        )}
      </Specimen>
      <Specimen title="Status and recovery">
        <Alert tone="info" title="Reference state">
          Messages can accompany the control that needs attention.
        </Alert>
        <Alert tone="warning" title="Action needed">
          Review the example inputs.
        </Alert>
        <Progress label="Illustrative progress" value={60} />
        <EmptyState title="Nothing saved yet">
          Saved articles will appear here.
        </EmptyState>
        <EmptyState title="Could not load articles" error>
          Try again after checking the connection.
        </EmptyState>
      </Specimen>
    </>
  );
}

export function Community() {
  const [liked, setLiked] = useState(false);
  return (
    <>
      <Specimen title="Comments and replies">
        <Field
          id="sample-comment"
          label="Add a comment"
          hint="Illustrative draft, entered as plain text."
        >
          <Textarea
            id="sample-comment"
            aria-describedby="sample-comment-hint"
          />
        </Field>
        <CommentThread
          comment={{
            name: "Example reader",
            initials: "ER",
            timeLabel: "Illustrative date",
            text: "The smaller screen version is easy to read.",
            actions: (
              <ReactionButton
                label="Like example comment"
                pressed={liked}
                onClick={() => setLiked(!liked)}
              >
                <Heart aria-hidden="true" />
                {liked ? 1 : 0}
              </ReactionButton>
            ),
          }}
          replies={[
            {
              id: "one",
              name: "Example author",
              initials: "EA",
              timeLabel: "Illustrative date",
              text: "The reading measure helped.",
              author: true,
            },
          ]}
        />
        <CommentThread
          comment={{
            name: "Your example comment",
            initials: "YC",
            timeLabel: "Private preview",
            text: "An example pending comment.",
            ownPending: true,
          }}
        />
      </Specimen>
      <Specimen title="Library and notification items">
        <SavedArticleRow
          href="#specimen-article"
          title="Notes on quiet software"
          detail="Saved article specimen"
        />
        <SavedArticleRow
          title="Unavailable article"
          detail="This item can no longer be opened."
        />
        <NotificationItem
          href="#DS-07"
          title="A new reply"
          detail="Illustrative notification"
          unread
        />
        <Status tone="warning">Suggestion under review</Status>
      </Specimen>
    </>
  );
}

export function Workspace() {
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  return (
    <>
      <Specimen title="Formatting and metadata">
        <FormattingBar>
          <IconButton
            label="Bold"
            variant="ghost"
            aria-pressed={bold}
            onClick={() => setBold(!bold)}
          >
            <Bold aria-hidden="true" />
          </IconButton>
          <IconButton
            label="Italic"
            variant="ghost"
            aria-pressed={italic}
            onClick={() => setItalic(!italic)}
          >
            <Italic aria-hidden="true" />
          </IconButton>
          <IconButton label="Insert link" variant="ghost" disabled>
            <Link2 aria-hidden="true" />
          </IconButton>
        </FormattingBar>
        <div className="flex flex-wrap items-center gap-2">
          <SaveStatus state="unsaved" />
          <Status>Draft</Status>
        </div>
        <Field id="sample-meta-title" label="Search title">
          <Input id="sample-meta-title" />
        </Field>
        <Field id="sample-meta-description" label="Search description">
          <Textarea id="sample-meta-description" />
        </Field>
        <div>
          <Dialog
            trigger="Review publication"
            title="Publish this draft?"
            description="This specimen shows the review step before publication."
            confirm={{ label: "Publish now" }}
          />
        </div>
      </Specimen>
      <Specimen title="Media and revisions">
        <MediaThumbnail
          src={sampleCover}
          alt="Hands sketching an interface on a tablet"
          filename="editorial-desk.png"
          action={<Choice>Choose media</Choice>}
        />
        <Field
          id="sample-upload"
          label="Choose image"
          hint="JPEG, PNG, WebP or AVIF."
        >
          <Input
            id="sample-upload"
            aria-describedby="sample-upload-hint"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
          />
        </Field>
        <Progress label="Illustrative upload progress" value={40} />
        <ol aria-label="Revision history" className="ds-meta grid gap-1">
          <li>Revision 2 · Current</li>
          <li>Revision 1 · Earlier</li>
        </ol>
        <SuggestionPreview>
          Use a shorter title that preserves the article’s subject.
        </SuggestionPreview>
      </Specimen>
    </>
  );
}

function closeNavigation(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  const link = event.currentTarget;
  link.closest("dialog")?.close();
  link.closest<HTMLElement>("[popover]")?.hidePopover();
}

export function NavigationOverlays() {
  return (
    <Specimen title="Account and responsive controls">
      <div className="flex flex-wrap items-center gap-2">
        <Avatar initials="AB" />
        <Popover label="Account options">
          <nav aria-label="Account specimen" className="grid gap-1">
            <NavLink onClick={closeNavigation} href="#DS-07">
              My Library
            </NavLink>
            <NavLink onClick={closeNavigation} href="#DS-08">
              Studio
            </NavLink>
          </nav>
        </Popover>
        <Dialog
          trigger="Open navigation"
          title="Navigation"
          description="Responsive sheet specimen."
          variant="sheet"
        >
          <nav aria-label="Navigation sheet specimen" className="grid gap-1">
            <NavLink onClick={closeNavigation} href="#DS-04" active>
              <Menu aria-hidden="true" size={16} />
              Overview
            </NavLink>
            <NavLink onClick={closeNavigation} href="#DS-07">
              Library
            </NavLink>
          </nav>
        </Dialog>
      </div>
    </Specimen>
  );
}
