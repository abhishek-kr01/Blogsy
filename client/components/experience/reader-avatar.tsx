"use client";

import Image from "next/image";
import { useState } from "react";
import { ImageUpload } from "@/components/editorial/media-library";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { accountRequest, authError } from "@/lib/auth-request";

export function ReaderAvatar({
  initial,
  name,
}: {
  initial?: string;
  name: string;
}) {
  const [asset, setAsset] = useState(initial);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  async function remove() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await accountRequest("/me/avatar", "DELETE");
      setAsset(undefined);
      setMessage("Avatar removed.");
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Profile avatar" className="grid gap-3">
      {asset && !unavailable ? (
        <Image
          unoptimized
          src={"/api/v1/me/avatar/" + asset}
          width={48}
          height={48}
          className="size-12 rounded-full object-cover"
          alt="Your profile avatar"
          onError={() => setUnavailable(true)}
        />
      ) : (
        <span
          aria-label="Profile initials"
          role="img"
          className="grid size-12 place-items-center rounded-full bg-muted font-semibold"
        >
          {initials}
        </span>
      )}
      <p className="ds-support">
        Your avatar is private today. It may appear beside your public
        discussions when that feature is available.
      </p>
      <ImageUpload
        endpoint="/me/avatar"
        maximum={2}
        label={asset ? "Replace avatar" : "Upload avatar"}
        onUploaded={(image) => {
          setAsset(image.id);
          setUnavailable(false);
          setMessage("Avatar saved.");
        }}
      />
      {asset && (
        <Button
          variant="outline"
          disabled={busy}
          className="justify-self-start"
          onClick={() => void remove()}
        >
          Remove avatar
        </Button>
      )}
      {message && (
        <p role="status" className="ds-support">
          {message}
        </p>
      )}
      {error && <Alert tone="error" title={error} announce />}
    </section>
  );
}
