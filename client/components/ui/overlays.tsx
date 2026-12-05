"use client";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "./button";
import { cn } from "@/lib/utils";

export function Dialog({
  trigger,
  triggerIcon,
  triggerDisabled = false,
  title,
  description,
  children,
  variant = "dialog",
  lazy = false,
  confirm,
}: {
  trigger: string;
  triggerIcon?: ReactNode;
  triggerDisabled?: boolean;
  title: string;
  description: string;
  children?: ReactNode;
  variant?: "dialog" | "alertdialog" | "sheet" | "drawer";
  lazy?: boolean;
  confirm?: { label: string; destructive?: boolean; onConfirm?: () => void };
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (variant !== "drawer" && variant !== "sheet") return;
    const resize = () => {
      if (opener.current && !opener.current.getClientRects().length) {
        dialog.current?.close();
      }
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [variant]);
  return (
    <>
      <Button
        ref={opener}
        variant="outline"
        size={triggerIcon ? "icon" : undefined}
        aria-label={triggerIcon ? trigger : undefined}
        aria-haspopup="dialog"
        aria-disabled={triggerDisabled || undefined}
        className="aria-disabled:cursor-not-allowed aria-disabled:bg-disabled aria-disabled:text-disabled-foreground"
        onClick={() => {
          if (triggerDisabled) return;
          setOpened(true);
          dialog.current?.showModal();
        }}
      >
        {triggerIcon ?? trigger}
      </Button>
      <dialog
        ref={dialog}
        role={variant === "alertdialog" ? variant : undefined}
        aria-labelledby={id + "-title"}
        aria-describedby={id + "-description"}
        className={cn(
          "ds-modal",
          variant === "sheet" && "ds-sheet",
          variant === "drawer" && "ds-drawer",
        )}
        onClose={() => {
          setOpened(false);
          opener.current?.focus({ preventScroll: true });
        }}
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
          {(!lazy || opened) && children}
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
  icon,
  children,
}: {
  label: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <Button
        variant="outline"
        size={icon ? "icon" : undefined}
        aria-label={icon ? label : undefined}
        popoverTarget={id}
      >
        {icon ?? label}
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
