"use client";

import { Bold, Italic, Link2, Settings2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { FormattingBar, SaveStatus } from "@/components/editorial/workspace";
import { Breadcrumb } from "@/components/shared/navigation";
import { ThemeSelect } from "@/components/theme";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { Status } from "@/components/ui/feedback";

function ArticleSettings({ prefix }: { prefix: string }) {
  return (
    <div className="grid gap-4">
      <p className="ds-support">
        Metadata fields are disabled in this layout preview.
      </p>
      <Field id={`${prefix}-excerpt`} label="Excerpt">
        <Textarea id={`${prefix}-excerpt`} rows={3} disabled />
      </Field>
      <Field id={`${prefix}-slug`} label="URL slug">
        <Input id={`${prefix}-slug`} disabled />
      </Field>
    </div>
  );
}

export function EditorShell({
  mode,
  saveState = "unsaved",
  published = false,
  children,
  live,
}: {
  mode: "new" | "edit";
  saveState?: "unsaved" | "saving" | "saved";
  published?: boolean;
  children?: ReactNode;
  live?: {
    status?: ReactNode;
    actions?: ReactNode;
    toolbar?: ReactNode;
    settings?: (prefix: string) => ReactNode;
    canLeave?: () => boolean;
  };
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const title = mode === "new" ? "New article" : "Edit article";

  return (
    <>
      <header className="border-b border-border bg-card">
        <div className="flex min-h-[var(--studio-topbar-height)] flex-wrap items-center justify-between gap-2 px-[var(--gutter)] py-2">
          <div className="grid min-w-0 gap-1">
            <Breadcrumb
              canNavigate={live?.canLeave}
              items={[
                { href: "/studio/articles", label: "Articles" },
                { label: title },
              ]}
            />
            <div className="flex flex-wrap gap-2">
              <Status tone={published ? "success" : "neutral"}>
                {live
                  ? published
                    ? "Published · Private working draft"
                    : "Private draft"
                  : process.env.NODE_ENV === "development" &&
                    (published
                      ? "Illustrative published article"
                      : "Layout preview · Draft")}
              </Status>
              {live ? live.status : <SaveStatus state={saveState} />}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden sm:block">
              <ThemeSelect compact />
            </div>
            {process.env.NODE_ENV === "development" &&
              !live &&
              mode === "edit" && (
                <Link
                  href="/studio/articles/layout-example/preview"
                  className="ds-label inline-flex min-h-11 items-center px-2"
                >
                  Preview
                </Link>
              )}
            {(live?.settings ||
              (!live && process.env.NODE_ENV === "development")) && (
              <div className="lg:hidden">
                <Dialog
                  trigger="Article settings"
                  triggerIcon={<Settings2 aria-hidden="true" />}
                  title="Article settings"
                  description="Edit article metadata and taxonomy."
                  variant="sheet"
                >
                  {live?.settings?.("sheet") ??
                    (process.env.NODE_ENV === "development" && (
                      <ArticleSettings prefix="sheet" />
                    ))}
                </Dialog>
              </div>
            )}
            {(live?.settings ||
              (!live && process.env.NODE_ENV === "development")) && (
              <IconButton
                label="Article settings"
                variant="outline"
                className="hidden lg:inline-flex"
                aria-controls="article-settings"
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen(!settingsOpen)}
              >
                <Settings2 aria-hidden="true" />
              </IconButton>
            )}
            {live?.actions}
            {!live && <Button disabled>Publish</Button>}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex flex-wrap lg:flex-nowrap">
        <section className="min-w-0 flex-1 px-[var(--gutter)] py-8 sm:py-12">
          <div className="mx-auto grid max-w-[var(--reading-width)] gap-5">
            <h1 className="ds-article-title">{title}</h1>
            {process.env.NODE_ENV === "development" && !live && (
              <p className="ds-support">
                Writing and publishing are unavailable in this layout preview.
              </p>
            )}
            {live?.toolbar ??
              (process.env.NODE_ENV === "development" && !live && (
                <FormattingBar>
                  <IconButton label="Bold" variant="ghost" disabled>
                    <Bold aria-hidden="true" />
                  </IconButton>
                  <IconButton label="Italic" variant="ghost" disabled>
                    <Italic aria-hidden="true" />
                  </IconButton>
                  <IconButton label="Insert link" variant="ghost" disabled>
                    <Link2 aria-hidden="true" />
                  </IconButton>
                </FormattingBar>
              ))}
            <div className="min-h-56 min-w-0 rounded-lg border border-border bg-card p-5 sm:p-8">
              {children ?? <p className="ds-support">Writing area</p>}
            </div>
          </div>
        </section>
        {(live?.settings ||
          (!live && process.env.NODE_ENV === "development")) && (
          <aside
            id="article-settings"
            aria-labelledby="article-settings-heading"
            hidden={!settingsOpen}
            className="hidden w-80 shrink-0 border-s border-border bg-card p-6 lg:block"
          >
            <h2 id="article-settings-heading" className="ds-ui-heading mb-4">
              Article settings
            </h2>
            {live?.settings?.("panel") ??
              (process.env.NODE_ENV === "development" && (
                <ArticleSettings prefix="panel" />
              ))}
          </aside>
        )}
      </main>
    </>
  );
}
