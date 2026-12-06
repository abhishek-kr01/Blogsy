"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  CollectionState,
  useCollection,
} from "@/components/experience/feedback";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/fields";
import { Alert } from "@/components/ui/feedback";
import { accountRequest, authError } from "@/lib/auth-request";

const textFields = {
  name: ["Publication name", 80],
  description: ["Description", 300],
  authorName: ["Public author name", 100],
  authorBio: ["Public author bio", 2000],
  brandAlt: ["Brand image description", 160],
  seoTitle: ["Default SEO title", 120],
  seoDescription: ["Default SEO description", 320],
  supportUrl: ["External support URL", 512],
} as const;
const toggles = {
  commentsEnabled: "Enable comments on new drafts",
  moderationNotices: "Show discussion and report alerts in Studio",
  deliveryNotices: "Show newsletter failure alerts in Studio",
  optionalCommunityEmail: "Allow optional community emails when readers opt in",
} as const;
const pages = {
  about: "About",
  help: "Help",
  privacy: "Privacy",
  terms: "Terms",
  "community-guidelines": "Community guidelines",
} as const;
type Values = Record<keyof typeof textFields, string> &
  Record<keyof typeof toggles, boolean> & {
    pages: Record<keyof typeof pages, string>;
    brandAssetId: string | null;
    defaultCategoryId: string | null;
    aiDailyLimit: number | null;
  };
type Settings = {
  version: number;
  value: Values;
  providers?: { mail: string; deliveryEvents: boolean; ai: boolean };
};
type Option = {
  id: string;
  name: string;
  active?: boolean;
  originalName?: string;
};

export function SettingsLinks() {
  return (
    <nav aria-label="Studio settings" className="flex flex-wrap gap-4">
      <Link className="underline" href="/studio/settings">
        Publication settings
      </Link>
      <Link className="underline" href="/studio/settings/security">
        Account and security
      </Link>
      <Link className="underline" href="/studio/settings/activity">
        Activity
      </Link>
      <Link className="underline" href="/studio/settings/jobs">
        Jobs
      </Link>
    </nav>
  );
}

export function PublicationSettings() {
  const settings = useCollection<Settings>("/admin/settings");
  const [saved, setSaved] = useState<Settings>();
  const current =
    !saved || (settings.data && settings.data.version > saved.version)
      ? settings.data
      : saved;
  return (
    <section className="grid max-w-4xl gap-5">
      <h1 className="ds-studio-title">Publication settings</h1>
      <CollectionState
        error={settings.error}
        loading={!current}
        retry={settings.refresh}
      />
      {current && (
        <SettingsForm
          key={current.version}
          settings={current}
          onSave={setSaved}
        />
      )}
      {saved && <p role="status">Publication settings saved.</p>}
    </section>
  );
}

function SettingsForm({
  settings,
  onSave,
}: {
  settings: Settings;
  onSave: (settings: Settings) => void;
}) {
  const { value } = settings;
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const images = useCollection<{ items: Option[] }>(
    "/admin/media?purpose=BRAND&status=READY&limit=100",
  );
  const categories = useCollection<{ items: Option[] }>(
    "/admin/categories?limit=100",
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await accountRequest<Settings>(
        "/admin/settings",
        "PATCH",
        {
          expectedVersion: settings.version,
          settings: {
            ...Object.fromEntries(
              Object.keys(textFields).map((key) => [key, data.get(key)]),
            ),
            ...Object.fromEntries(
              Object.keys(toggles).map((key) => [key, data.has(key)]),
            ),
            pages: Object.fromEntries(
              Object.keys(pages).map((key) => [key, data.get(key)]),
            ),
            brandAssetId: data.get("brandAssetId") || null,
            defaultCategoryId: data.get("defaultCategoryId") || null,
            aiDailyLimit: data.get("aiDailyLimit")
              ? Number(data.get("aiDailyLimit"))
              : null,
          },
        },
      );
      setDirty(false);
      onSave({ ...result, providers: settings.providers });
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  function field(key: keyof typeof textFields, multiline = false) {
    const [name, limit] = textFields[key];
    const props = {
      id: "settings-" + key,
      name: key,
      defaultValue: value[key],
      maxLength: limit,
    };
    return (
      <Field id={props.id} label={name}>
        {multiline ? (
          <Textarea {...props} />
        ) : (
          <Input
            {...props}
            required={key === "name"}
            type={key === "supportUrl" ? "url" : "text"}
          />
        )}
      </Field>
    );
  }
  return (
    <form
      method="post"
      onSubmit={(event) => void save(event)}
      onChange={() => setDirty(true)}
      className="grid gap-5"
    >
      <section className="grid gap-4 rounded-lg border border-border bg-card p-4">
        <h2 className="ds-ui-heading">Identity and branding</h2>
        {field("name")}
        {field("description", true)}
        {field("authorName")}
        {field("authorBio", true)}
        <Field
          id="settings-image"
          label="Brand image"
          hint="Upload a brand image in the media library, then select it here."
        >
          <Select
            id="settings-image"
            name="brandAssetId"
            defaultValue={value.brandAssetId ?? ""}
            aria-describedby="settings-image-hint"
          >
            <option value="">No image</option>
            {value.brandAssetId && (
              <option value={value.brandAssetId}>Current brand image</option>
            )}
            {images.data?.items
              .filter((image) => image.id !== value.brandAssetId)
              .map((image) => (
                <option key={image.id} value={image.id}>
                  {image.originalName}
                </option>
              ))}
          </Select>
        </Field>
        {images.error && (
          <CollectionState
            error={images.error}
            loading={false}
            retry={images.refresh}
          />
        )}
        <Link href="/studio/media" className="w-fit underline">
          Open media library
        </Link>
        {field("brandAlt")}
      </section>
      <section className="grid gap-4 rounded-lg border border-border bg-card p-4">
        <h2 className="ds-ui-heading">Editorial and discovery defaults</h2>
        {field("seoTitle")}
        {field("seoDescription", true)}
        <Field id="settings-category" label="Default category for new drafts">
          <Select
            id="settings-category"
            name="defaultCategoryId"
            defaultValue={value.defaultCategoryId ?? ""}
          >
            <option value="">No default</option>
            {value.defaultCategoryId && (
              <option value={value.defaultCategoryId}>
                Current default category
              </option>
            )}
            {categories.data?.items
              .filter(
                (item) => item.active && item.id !== value.defaultCategoryId,
              )
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </Select>
        </Field>
        {categories.error && (
          <CollectionState
            error={categories.error}
            loading={false}
            retry={categories.refresh}
          />
        )}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="commentsEnabled"
            defaultChecked={value.commentsEnabled}
          />
          {toggles.commentsEnabled}
        </label>
      </section>
      <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
        <h2 className="ds-ui-heading">Notifications, email and AI</h2>
        {settings.providers && (
          <p className="ds-support">
            Email mode: {settings.providers.mail}. Delivery webhooks{" "}
            {settings.providers.deliveryEvents ? "configured" : "unconfigured"}.
            Writing assistance{" "}
            {settings.providers.ai ? "configured" : "unconfigured"}.
          </p>
        )}
        {(
          [
            "moderationNotices",
            "deliveryNotices",
            "optionalCommunityEmail",
          ] as const
        ).map((key) => (
          <label key={key} className="flex items-center gap-2">
            <input type="checkbox" name={key} defaultChecked={value[key]} />
            {toggles[key]}
          </label>
        ))}
        <Field
          id="settings-ai"
          label="Daily AI request limit"
          hint="Leave blank to use the environment limit. This setting can lower that limit."
        >
          <Input
            id="settings-ai"
            name="aiDailyLimit"
            type="number"
            min={1}
            max={100}
            aria-describedby="settings-ai-hint"
            defaultValue={value.aiDailyLimit ?? ""}
          />
        </Field>
      </section>
      <section className="grid gap-4 rounded-lg border border-border bg-card p-4">
        <h2 className="ds-ui-heading">Public pages and support</h2>
        <p className="ds-support">
          Saving publishes the plain text entered here to the corresponding
          public pages.
        </p>
        {field("supportUrl")}
        {(Object.entries(pages) as [keyof typeof pages, string][]).map(
          ([key, name]) => (
            <Field key={key} id={"settings-page-" + key} label={name}>
              <Textarea
                id={"settings-page-" + key}
                name={key}
                defaultValue={value.pages[key]}
                maxLength={3500}
              />
            </Field>
          ),
        )}
      </section>
      {error && <Alert tone="error" title={error} announce />}
      <Button type="submit" className="w-fit" disabled={busy || !dirty}>
        {busy ? "Saving…" : "Save publication settings"}
      </Button>
    </form>
  );
}
