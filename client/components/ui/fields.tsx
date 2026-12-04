import { Search } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn("ds-control ds-input", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={3}
      className={cn("ds-control ds-input resize-y", className)}
      {...props}
    />
  );
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn("ds-control ds-input", className)} {...props} />;
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("ds-label", className)} {...props} />;
}

export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && (
        <p id={id + "-hint"} className="ds-support">
          {hint}
        </p>
      )}
      {error && (
        <p id={id + "-error"} className="ds-label text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function SearchInput({
  className,
  ...props
}: Omit<ComponentProps<"input">, "type">) {
  return (
    <div className="relative min-w-0">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input {...props} type="search" className={cn("ps-9", className)} />
    </div>
  );
}

export function Choice({
  children,
  type = "checkbox",
  className,
  ...props
}: Omit<ComponentProps<"input">, "children" | "type"> & {
  children: ReactNode;
  type?: "checkbox" | "radio" | "switch";
}) {
  return (
    <label className="ds-control ds-choice-label ds-ui">
      <input
        {...props}
        className={cn(
          type === "switch" ? "peer sr-only" : "ds-choice",
          className,
        )}
        type={type === "radio" ? "radio" : "checkbox"}
        role={type === "switch" ? "switch" : undefined}
      />
      {type === "switch" && (
        <span
          aria-hidden="true"
          className="relative h-6 w-11 shrink-0 rounded-full border border-input bg-muted after:absolute after:start-1 after:top-1/2 after:size-4 after:-translate-y-1/2 after:rounded-full after:bg-muted-foreground peer-checked:border-primary peer-checked:bg-primary peer-checked:after:start-6 peer-checked:after:bg-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:border-disabled peer-disabled:bg-disabled"
        />
      )}
      <span>{children}</span>
    </label>
  );
}

export function ChoiceGroup({
  legend,
  children,
}: {
  legend: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="flex min-w-0 flex-wrap gap-x-4">
      <legend className="ds-label">{legend}</legend>
      {children}
    </fieldset>
  );
}

export function ComboInput({
  id,
  options,
  ...props
}: Omit<ComponentProps<"input">, "id" | "list" | "type"> & {
  id: string;
  options: readonly string[];
}) {
  return (
    <>
      <Input {...props} id={id} list={id + "-choices"} />
      <datalist id={id + "-choices"}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </>
  );
}
