import {
  CircleAlert,
  CircleCheck,
  Info,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: { style: "bg-muted text-foreground", Icon: Info },
  success: { style: "bg-success-background text-success", Icon: CircleCheck },
  warning: { style: "bg-warning-background text-warning", Icon: TriangleAlert },
  error: {
    style: "bg-destructive-background text-destructive",
    Icon: CircleAlert,
  },
  info: { style: "bg-info-background text-info", Icon: Info },
};
export type StatusTone = keyof typeof tones;

export function Status({
  tone = "neutral",
  children,
}: {
  tone?: StatusTone;
  children: ReactNode;
}) {
  const { style, Icon } = tones[tone];
  return (
    <span
      className={cn(
        "ds-label inline-flex w-fit max-w-full items-start gap-1.5 rounded-full px-2.5 py-1",
        style,
      )}
    >
      <Icon className="mt-px size-4 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
  announce = false,
}: {
  tone?: StatusTone;
  title?: string;
  children?: ReactNode;
  announce?: boolean;
}) {
  const { style, Icon } = tones[tone];
  return (
    <div
      role={announce ? (tone === "error" ? "alert" : "status") : undefined}
      className={cn("ds-ui flex items-start gap-3 rounded-lg p-4", style)}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        {children}
      </div>
    </div>
  );
}

export function Toast({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="ds-ui flex max-w-sm items-center gap-3 rounded-lg border border-border bg-popover px-4 py-2 shadow-(--overlay-shadow)">
      <span role="status">{children}</span>
      {action}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <LoaderCircle
        aria-hidden="true"
        className="size-4 motion-safe:animate-spin"
      />
      {label}
    </span>
  );
}

export function Skeleton({
  className,
  ...props
}: Omit<ComponentProps<"div">, "children">) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn("h-4 rounded bg-muted", className)}
    />
  );
}

export function Progress({
  label,
  value,
  max = 100,
}: {
  label: string;
  value?: number;
  max?: number;
}) {
  return (
    <label className="ds-label grid gap-2">
      <span>{label}</span>
      <progress
        className="ds-progress h-2 w-full accent-primary"
        value={value}
        max={max}
      />
    </label>
  );
}

export function EmptyState({
  title,
  children,
  action,
  error = false,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  error?: boolean;
}) {
  return (
    <div className="grid justify-items-start gap-2 rounded-lg border border-border bg-card p-5">
      <p className="font-semibold">
        {error && (
          <CircleAlert
            aria-hidden="true"
            className="me-2 inline size-4 text-destructive"
          />
        )}
        {title}
      </p>
      {children && <p className="ds-support">{children}</p>}
      {action}
    </div>
  );
}
