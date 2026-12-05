"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { EditorialPage } from "@blogsy/shared";
import { Button } from "@/components/ui/button";
import { Alert, Status } from "@/components/ui/feedback";
import { Input, Select, Textarea } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { accountRequest, authError } from "@/lib/auth-request";

export type Asset = {
  id: string;
  name: string;
  purpose: "ARTICLE" | "BRAND";
  status: "PROCESSING" | "READY" | "FAILED" | "DELETING" | "DELETED";
  bytes: number;
  width?: number;
  height?: number;
  variants?: { variant: string; width: number; height: number }[];
  defaultAlt: string;
  caption: string;
  error?: string;
  usage?: { types: string[]; count: number };
};
export type ImageChoice = { assetId: string; alt: string; caption: string };
const imageTypes = "image/jpeg,image/png,image/webp,image/avif";
export const privateImage = (id: string) =>
  "/api/v1/admin/media/" + id + "/private";

export function ImageUpload({
  endpoint,
  maximum,
  label = "Upload image",
  onUploaded,
  disabled = false,
  beginUpload,
  endUpload,
}: {
  endpoint: string;
  maximum: number;
  label?: string;
  onUploaded: (value: Asset) => void;
  disabled?: boolean;
  beginUpload?: () => boolean;
  endUpload?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > maximum * 1024 * 1024
    ) {
      setError("Choose an image up to " + maximum + " MiB.");
      return;
    }
    if (beginUpload && !beginUpload()) return;
    setBusy(true);
    setError("");
    try {
      const uploaded = await accountRequest<Asset>(endpoint, "POST", data);
      form.reset();
      onUploaded(uploaded);
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
      endUpload?.();
    }
  }
  return (
    <form
      method="post"
      encType="multipart/form-data"
      onSubmit={upload}
      className="grid gap-3"
    >
      <label className="ds-label grid gap-2">
        Image file
        <Input
          type="file"
          name="file"
          accept={imageTypes}
          required
          disabled={busy || disabled}
        />
      </label>
      {error && <Alert tone="error" title={error} announce />}
      {busy && (
        <p role="status" className="ds-support">
          Uploading and processing image…
        </p>
      )}
      <Button
        type="submit"
        className="justify-self-start"
        disabled={busy || disabled}
      >
        {label}
      </Button>
    </form>
  );
}

function AssetImage({ asset }: { asset: Asset }) {
  const [missing, setMissing] = useState(false);
  const thumbnail = asset.variants?.find((item) => item.variant === "480");
  return asset.status === "READY" && !missing ? (
    <Image
      unoptimized
      src={privateImage(asset.id) + (thumbnail ? "?variant=480" : "")}
      width={480}
      height={300}
      alt={asset.defaultAlt}
      className="aspect-[8/5] w-full rounded-md bg-muted object-contain"
      onError={() => setMissing(true)}
    />
  ) : (
    <div className="ds-support grid aspect-[8/5] place-items-center rounded-md bg-muted p-2 text-center">
      {missing ? "Image unavailable" : asset.status.toLowerCase()}
    </div>
  );
}

function AssetDetails({ asset, done }: { asset: Asset; done: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await accountRequest("/admin/media/" + asset.id, "PATCH", {
        defaultAlt: fields.get("alt"),
        caption: fields.get("caption"),
      });
      form.closest("dialog")?.close();
      done();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" onSubmit={save} className="grid gap-3">
      <label className="ds-label grid gap-2">
        Default alt text
        <Input name="alt" defaultValue={asset.defaultAlt} maxLength={300} />
      </label>
      <label className="ds-label grid gap-2">
        Default caption
        <Textarea name="caption" defaultValue={asset.caption} maxLength={600} />
      </label>
      {error && <Alert tone="error" title={error} announce />}
      <Button type="submit" disabled={busy}>
        Save details
      </Button>
    </form>
  );
}

function AssetBrowser({
  onChoose,
  selected,
}: {
  onChoose?: (asset: Asset) => void;
  selected?: string;
}) {
  const [filters, setFilters] = useState({
    q: "",
    status: "",
    purpose: "ARTICLE",
    page: 1,
  });
  const [result, setResult] = useState<
    EditorialPage<Asset> & { available: boolean }
  >();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);
  const reload = useCallback(() => setRefresh((value) => value + 1), []);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let mounted = true;
    const params = new URLSearchParams({
      q: filters.q,
      purpose: onChoose ? "ARTICLE" : filters.purpose,
      page: String(filters.page),
      limit: "12",
    });
    if (onChoose || filters.status)
      params.set("status", onChoose ? "READY" : filters.status);
    void accountRequest<EditorialPage<Asset> & { available: boolean }>(
      "/admin/media?" + params,
      "GET",
    ).then(
      (value) => {
        if (mounted) setResult(value);
      },
      (cause) => {
        if (mounted) setError(authError(cause));
      },
    );
    return () => {
      mounted = false;
    };
  }, [filters, onChoose, refresh]);
  const hasPending = result?.items.some(
    (asset) => asset.status === "PROCESSING" || asset.status === "DELETING",
  );
  useEffect(() => {
    if (!hasPending) return;
    const timer = window.setInterval(reload, 2500);
    return () => window.clearInterval(timer);
  }, [hasPending, reload]);
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setError("");
    setResult(undefined);
    setFilters({
      q: String(values.get("q") ?? ""),
      status: String(values.get("status") ?? ""),
      purpose: String(values.get("purpose") ?? "ARTICLE"),
      page: 1,
    });
  }
  async function remove(id: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await accountRequest("/admin/media/" + id, "DELETE");
      setMessage("Image deletion scheduled.");
      reload();
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid min-w-0 gap-4">
      {result?.available === false && (
        <Alert title="Private image storage is unavailable." />
      )}
      {result?.available && (
        <ImageUpload
          endpoint={
            "/admin/media?purpose=" + (onChoose ? "ARTICLE" : filters.purpose)
          }
          maximum={10}
          onUploaded={(asset) => {
            if (onChoose) onChoose(asset);
            else {
              setMessage("Image is ready.");
              setFilters((old) => ({ ...old, q: "", status: "", page: 1 }));
              reload();
            }
          }}
        />
      )}
      <form
        method="post"
        onSubmit={search}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="ds-label grid gap-2">
          Search images
          <Input name="q" type="search" maxLength={120} />
        </label>
        {!onChoose && (
          <>
            <label className="ds-label grid gap-2">
              Purpose
              <Select name="purpose" defaultValue={filters.purpose}>
                <option value="ARTICLE">Article images</option>
                <option value="BRAND">Brand images</option>
              </Select>
            </label>
            <label className="ds-label grid gap-2">
              Status
              <Select name="status">
                <option value="">All</option>
                {["PROCESSING", "READY", "FAILED", "DELETING", "DELETED"].map(
                  (value) => (
                    <option key={value}>{value}</option>
                  ),
                )}
              </Select>
            </label>
          </>
        )}
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      {error && (
        <Alert tone="error" title={error} announce>
          <Button
            variant="ghost"
            onClick={() => {
              setError("");
              reload();
            }}
          >
            Refresh images
          </Button>
        </Alert>
      )}
      {message && (
        <p role="status" className="ds-support">
          {message}
        </p>
      )}
      {!result && !error && (
        <p role="status" className="ds-support">
          Loading media…
        </p>
      )}
      {result?.items.length === 0 && (
        <p className="ds-support">
          {filters.q ? "No matching images." : "No images available."}
        </p>
      )}
      {!!result?.items.length && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {result.items.map((asset) => (
            <li
              key={asset.id}
              className="grid min-w-0 content-start gap-2 rounded-lg border border-border bg-card p-3"
            >
              <AssetImage asset={asset} />
              <p className="ds-label break-all">{asset.name}</p>
              <Status>{asset.status.toLowerCase()}</Status>
              <p className="ds-support">
                {asset.width && asset.height
                  ? asset.width + " × " + asset.height + " · "
                  : ""}
                {Math.ceil(asset.bytes / 1024)} KiB
              </p>
              {asset.error && <p className="ds-support">{asset.error}</p>}
              {onChoose ? (
                <Button
                  variant="outline"
                  aria-pressed={asset.id === selected}
                  onClick={() => onChoose(asset)}
                >
                  Choose image
                </Button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {asset.usage && (
                    <p className="ds-support w-full">
                      {asset.usage.count
                        ? asset.usage.count +
                          " references · " +
                          asset.usage.types.join(", ").toLowerCase()
                        : "Unused"}
                    </p>
                  )}
                  {asset.status === "READY" && (
                    <Dialog
                      trigger="Edit details"
                      title="Image details"
                      description={asset.name}
                    >
                      <AssetDetails asset={asset} done={reload} />
                    </Dialog>
                  )}
                  {["READY", "FAILED"].includes(asset.status) && (
                    <Dialog
                      trigger="Delete image"
                      title="Delete image?"
                      description="Referenced images are protected. Storage cleanup runs in the background."
                    >
                      <Button
                        variant="destructive"
                        disabled={busy}
                        onClick={(event) => {
                          event.currentTarget.closest("dialog")?.close();
                          void remove(asset.id);
                        }}
                      >
                        Confirm deletion
                      </Button>
                    </Dialog>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {result &&
        (result.page > 1 || result.page * result.limit < result.total) && (
          <nav className="flex gap-2" aria-label="Media pages">
            <Button
              variant="outline"
              disabled={filters.page === 1}
              onClick={() =>
                setFilters((old) => ({ ...old, page: old.page - 1 }))
              }
            >
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={filters.page * result.limit >= result.total}
              onClick={() =>
                setFilters((old) => ({ ...old, page: old.page + 1 }))
              }
            >
              Next
            </Button>
          </nav>
        )}
    </div>
  );
}

export function MediaLibrary() {
  return (
    <div className="grid max-w-6xl gap-5">
      <header>
        <h1 className="ds-studio-title">Media library</h1>
        <p className="ds-support">Upload and manage private Studio images.</p>
      </header>
      <AssetBrowser />
    </div>
  );
}

export function MediaPicker({
  label,
  current,
  onSelect,
  onRemove,
  fields = "both",
}: {
  label: string;
  current?: string | null;
  onSelect: (choice: ImageChoice) => void;
  onRemove?: () => void;
  fields?: "both" | "alt" | "none";
}) {
  const [choice, setChoice] = useState<ImageChoice>();
  const select = useCallback(
    (asset: Asset) =>
      setChoice({
        assetId: asset.id,
        alt: asset.defaultAlt,
        caption: asset.caption,
      }),
    [],
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Dialog
        lazy
        trigger={label}
        title={label}
        description="Choose a ready private image or upload a new one."
        variant="sheet"
      >
        <AssetBrowser onChoose={select} selected={choice?.assetId} />
        {choice && (
          <div className="mt-4 grid gap-3 border-t border-border pt-4">
            <Image
              unoptimized
              src={privateImage(choice.assetId)}
              width={320}
              height={180}
              className="h-auto max-h-48 w-full rounded object-contain"
              alt={choice.alt}
            />
            {fields !== "none" && (
              <label className="ds-label grid gap-2">
                Alt text
                <Input
                  value={choice.alt}
                  maxLength={300}
                  onChange={(event) =>
                    setChoice({ ...choice, alt: event.target.value })
                  }
                />
              </label>
            )}
            {fields === "both" && (
              <label className="ds-label grid gap-2">
                Caption
                <Input
                  value={choice.caption}
                  maxLength={600}
                  onChange={(event) =>
                    setChoice({ ...choice, caption: event.target.value })
                  }
                />
              </label>
            )}
            <Button
              onClick={(event) => {
                onSelect(choice);
                setChoice(undefined);
                event.currentTarget.closest("dialog")?.close();
              }}
            >
              Use selected image
            </Button>
          </div>
        )}
      </Dialog>
      {current && onRemove && (
        <Button variant="outline" onClick={onRemove}>
          Remove image
        </Button>
      )}
    </div>
  );
}
