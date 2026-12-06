"use client";

import type { DraftInput, TaxonomyEntry, TaxonomyKind } from "@blogsy/shared";
import { slugify } from "@blogsy/shared";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/fields";
import { Alert } from "@/components/ui/feedback";
import Image from "next/image";
import { MediaPicker, privateImage } from "./media-library";

export function MetadataFields({
  prefix,
  draft,
  edit,
  options,
  error,
}: {
  prefix: string;
  draft: DraftInput;
  edit: <K extends keyof DraftInput>(key: K, value: DraftInput[K]) => void;
  options: Record<TaxonomyKind, TaxonomyEntry[]>;
  error: string;
}) {
  const suggestion = slugify(draft.title);
  const slugError = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug)
    ? undefined
    : "Use lowercase letters, numbers and single hyphens.";
  return (
    <div className="grid min-w-0 gap-4">
      {error && <Alert tone="error" title={error} announce />}
      <Field id={prefix + "-subtitle"} label="Subtitle">
        <Input
          id={prefix + "-subtitle"}
          maxLength={220}
          value={draft.subtitle}
          onChange={(e) => edit("subtitle", e.target.value)}
        />
      </Field>
      <Field
        id={prefix + "-slug"}
        label="URL slug"
        hint="Lowercase letters, numbers and hyphens. Draft addresses stay private."
        error={slugError}
      >
        <Input
          id={prefix + "-slug"}
          aria-invalid={!!slugError}
          aria-describedby={
            prefix +
            "-slug-hint" +
            (slugError ? " " + prefix + "-slug-error" : "")
          }
          maxLength={100}
          value={draft.slug}
          onChange={(e) => edit("slug", e.target.value)}
        />
        {suggestion && suggestion !== draft.slug && (
          <Button
            className="justify-self-start"
            variant="outline"
            size="compact"
            onClick={() => edit("slug", suggestion)}
          >
            Use title as slug
          </Button>
        )}
      </Field>
      <Field id={prefix + "-excerpt"} label="Excerpt">
        <Textarea
          id={prefix + "-excerpt"}
          maxLength={600}
          value={draft.excerpt}
          onChange={(e) => edit("excerpt", e.target.value)}
        />
      </Field>
      <Field id={prefix + "-category"} label="Primary category">
        <Select
          id={prefix + "-category"}
          value={draft.categoryId ?? ""}
          onChange={(e) => edit("categoryId", e.target.value || null)}
        >
          <option value="">None selected</option>
          {options.categories
            .filter((x) => x.active || x.id === draft.categoryId)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.active ? "" : " (inactive)"}
              </option>
            ))}
        </Select>
      </Field>
      <Field id={prefix + "-series"} label="Series">
        <Select
          id={prefix + "-series"}
          value={draft.seriesId ?? ""}
          onChange={(e) => edit("seriesId", e.target.value || null)}
        >
          <option value="">None selected</option>
          {options.series
            .filter((x) => x.active || x.id === draft.seriesId)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.active ? "" : " (inactive)"}
              </option>
            ))}
        </Select>
      </Field>
      <fieldset className="grid gap-1">
        <legend className="ds-label">Tags</legend>
        <div className="grid max-h-44 overflow-auto rounded-md border border-border px-3">
          {options.tags.length === 0 && (
            <p className="ds-support py-2">No tags available.</p>
          )}
          {options.tags
            .filter((tag) => tag.active || draft.tagIds.includes(tag.id))
            .map((tag) => {
              const checked = draft.tagIds.includes(tag.id);
              return (
                <label
                  key={tag.id}
                  className="ds-label flex min-h-11 items-center gap-2"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!checked && draft.tagIds.length >= 20}
                    onChange={() =>
                      edit(
                        "tagIds",
                        checked
                          ? draft.tagIds.filter((id) => id !== tag.id)
                          : [...draft.tagIds, tag.id],
                      )
                    }
                  />
                  {tag.name}
                </label>
              );
            })}
        </div>
      </fieldset>
      <Field id={prefix + "-seo-title"} label="SEO title">
        <Input
          id={prefix + "-seo-title"}
          maxLength={120}
          value={draft.seo.title}
          onChange={(e) => edit("seo", { ...draft.seo, title: e.target.value })}
        />
      </Field>
      <Field id={prefix + "-seo-description"} label="SEO description">
        <Textarea
          id={prefix + "-seo-description"}
          maxLength={320}
          value={draft.seo.description}
          onChange={(e) =>
            edit("seo", { ...draft.seo, description: e.target.value })
          }
        />
      </Field>
      <label className="ds-label flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={draft.commentsEnabled}
          onChange={(e) => edit("commentsEnabled", e.target.checked)}
        />
        Allow comments when available
      </label>
      <label className="ds-label flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={draft.featured}
          onChange={(e) => edit("featured", e.target.checked)}
        />
        Mark as featured
      </label>
      <fieldset className="grid gap-2">
        <legend className="ds-label">Cover image</legend>
        {draft.coverAssetId && (
          <Image
            unoptimized
            src={privateImage(draft.coverAssetId)}
            width={320}
            height={160}
            alt={draft.coverAlt ?? ""}
            className="h-auto w-full rounded-md object-contain"
          />
        )}
        <MediaPicker
          label="Choose cover image"
          fields="none"
          current={draft.coverAssetId}
          onSelect={(choice) => {
            edit("coverAssetId", choice.assetId);
            edit("coverAlt", choice.alt);
          }}
          onRemove={() => {
            edit("coverAssetId", null);
            edit("coverAlt", "");
          }}
        />
        {draft.coverAssetId && (
          <label className="ds-label grid gap-2">
            Cover alt text
            <Input
              value={draft.coverAlt ?? ""}
              maxLength={300}
              onChange={(e) => edit("coverAlt", e.target.value)}
            />
          </label>
        )}
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="ds-label">SEO social image</legend>
        {draft.seo.socialAssetId && (
          <Image
            unoptimized
            src={privateImage(draft.seo.socialAssetId)}
            width={320}
            height={160}
            alt=""
            className="h-auto w-full rounded-md object-contain"
          />
        )}
        <MediaPicker
          label="Choose SEO social image"
          fields="none"
          current={draft.seo.socialAssetId}
          onSelect={(choice) =>
            edit("seo", { ...draft.seo, socialAssetId: choice.assetId })
          }
          onRemove={() => edit("seo", { ...draft.seo, socialAssetId: null })}
        />
      </fieldset>
    </div>
  );
}
