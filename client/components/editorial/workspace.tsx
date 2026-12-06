import Image, { type ImageProps } from "next/image";
import type { ReactNode } from "react";
import { Status } from "@/components/ui/feedback";

const saveStates = {
  unsaved: { label: "Unsaved changes", tone: "warning" },
  saving: { label: "Saving", tone: "info" },
  saved: { label: "Saved", tone: "success" },
  failed: { label: "Save failed", tone: "error" },
  offline: { label: "Offline", tone: "neutral" },
} as const;
export function SaveStatus({ state }: { state: keyof typeof saveStates }) {
  return (
    <span role="status">
      <Status tone={saveStates[state].tone}>{saveStates[state].label}</Status>
    </span>
  );
}
export function FormattingBar({ children }: { children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label="Formatting"
      className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-2"
    >
      {children}
    </div>
  );
}
export function MediaThumbnail({
  src,
  alt,
  filename,
  action,
}: Pick<ImageProps, "src" | "alt"> & { filename: string; action?: ReactNode }) {
  return (
    <figure className="grid w-full max-w-52 gap-2 rounded-lg border border-border bg-card p-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-muted">
        <Image
          src={src}
          alt={alt}
          fill
          sizes="208px"
          className="object-contain"
        />
      </div>
      <figcaption className="ds-caption break-words">{filename}</figcaption>
      {action}
    </figure>
  );
}
export function SuggestionPreview({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="grid gap-3 rounded-lg border border-border bg-card p-4">
      <p className="ds-label">Suggestion preview</p>
      <div className="ds-ui whitespace-pre-wrap break-words">{children}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
