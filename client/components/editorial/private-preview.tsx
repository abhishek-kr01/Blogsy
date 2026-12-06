import Image from "next/image";
import { Contents, EditorialProse } from "./reading";
import { PreviewShell } from "@/components/shell/preview-shell";
import "./draft-editor.css";

export type PreviewDraft = {
  id: string;
  draftVersion: number;
  revisionNo?: number;
  title: string;
  subtitle: string;
  excerpt: string;
  author: string;
  category: string | null;
  series: string | null;
  readingMinutes: number;
  coverAssetId?: string | null;
  coverAlt?: string;
  html: string;
  headings: { id: string; text: string; level: number }[];
};

export function PrivatePreview({ draft }: { draft: PreviewDraft }) {
  const details = [
    draft.author,
    draft.category,
    draft.series,
    draft.readingMinutes ? draft.readingMinutes + " min read" : null,
  ].filter(Boolean);
  return (
    <PreviewShell
      backLabel={draft.revisionNo ? "Return to revision history" : undefined}
      editorHref={
        "/studio/articles/" +
        draft.id +
        (draft.revisionNo ? "/revisions" : "/edit")
      }
      versionLabel={
        draft.revisionNo
          ? "Retained revision " + draft.revisionNo
          : "Saved draft · Version " + draft.draftVersion
      }
    >
      <article className="grid min-w-0 gap-6">
        <header className="grid gap-3">
          <h1 className="ds-article-title">
            {draft.title || "Untitled draft"}
          </h1>
          {draft.subtitle && (
            <p className="ds-editorial-heading">{draft.subtitle}</p>
          )}
          {draft.excerpt && <p className="ds-ui">{draft.excerpt}</p>}
          <p className="ds-meta">{details.join(" · ")}</p>
        </header>
        {draft.coverAssetId && (
          <Image
            unoptimized
            src={"/api/v1/admin/media/" + draft.coverAssetId + "/private"}
            width={960}
            height={600}
            alt={draft.coverAlt ?? ""}
            className="h-auto max-h-[34rem] w-full rounded-lg object-contain"
          />
        )}
        {draft.headings.some((item) => item.text) && (
          <Contents
            items={draft.headings
              .filter((item) => item.text)
              .map((item) => ({ id: item.id, label: item.text }))}
          />
        )}
        <EditorialProse>
          <div
            className="draft-prose ds-prose"
            dangerouslySetInnerHTML={{ __html: draft.html }}
          />
        </EditorialProse>
      </article>
    </PreviewShell>
  );
}
