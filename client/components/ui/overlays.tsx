"use client";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "./button";
import { cn } from "@/lib/utils";

export function Dialog({
  trigger,
  title,
  description,
  children,
  variant = "dialog",
  confirm,
}: {
  trigger: string;
  title: string;
  description: string;
  children?: ReactNode;
  variant?: "dialog" | "alertdialog" | "sheet";
  confirm?: { label: string; destructive?: boolean; onConfirm?: () => void };
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={opener}
        variant="outline"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        {trigger}
      </Button>
      <dialog
        ref={dialog}
        role={variant === "alertdialog" ? variant : undefined}
        aria-labelledby={id + "-title"}
        aria-describedby={id + "-description"}
        className={cn("ds-modal w-full", variant === "sheet" && "ds-sheet")}
        onClose={() => opener.current?.focus({ preventScroll: true })}
      >
        <div className="grid gap-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={id + "-title"} className="ds-ui-heading">
                {title}
              </h2>
              <p id={id + "-description"} className="ds-support mt-2">
                {description}
              </p>
            </div>
            {!confirm && (
              <IconButton
                autoFocus
                label="Close dialog"
                variant="ghost"
                onClick={() => dialog.current?.close()}
              >
                <X aria-hidden="true" />
              </IconButton>
            )}
          </div>
          {children}
          {confirm && (
            <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <Button
                autoFocus
                variant="outline"
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </Button>
              <Button
                variant={confirm.destructive ? "destructive" : "default"}
                onClick={() => {
                  confirm.onConfirm?.();
                  dialog.current?.close();
                }}
              >
                {confirm.label}
              </Button>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}

export function Popover({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <Button variant="outline" popoverTarget={id}>
        {label}
      </Button>
      <div id={id} popover="auto" className="ds-popover min-w-44 p-3">
        {children}
      </div>
    </div>
  );
}

export function Tooltip({
  label,
  description,
  children,
}: {
  label: string;
  description: string;
  children: ReactNode;
}) {
  const id = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const open = (hovered || focused) && !dismissed;

  useEffect(() => {
    if (!open) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") setDismissed(true);
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [open]);

  return (
    <span
      className="relative inline-flex"
      onPointerEnter={() => {
        setHovered(true);
        setDismissed(false);
      }}
      onPointerLeave={() => setHovered(false)}
    >
      <IconButton
        label={label}
        aria-describedby={id}
        variant="ghost"
        onFocus={() => {
          setFocused(true);
          setDismissed(false);
        }}
        onBlur={() => setFocused(false)}
      >
        {children}
      </IconButton>
      <span
        id={id}
        role="tooltip"
        hidden={!open}
        className="absolute end-0 top-full z-10 w-max max-w-48 pt-1"
      >
        <span className="block rounded bg-code-background px-2 py-1 text-xs text-code-foreground">
          {description}
        </span>
      </span>
    </span>
  );
}
