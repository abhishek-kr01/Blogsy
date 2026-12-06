import { ArrowDown, ArrowDownUp, ArrowUp, X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

export function Table({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-border bg-card"
    >
      <table className="ds-ui w-full border-collapse text-start">
        <caption className="sr-only">{label}</caption>
        {children}
      </table>
    </div>
  );
}

export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      {...props}
      className={cn(
        "h-(--table-row-height) border-t border-border px-4 py-2.5 align-middle",
        className,
      )}
    />
  );
}

export function TableHeading({
  sort,
  action,
  children,
}: {
  sort?: "ascending" | "descending" | "none";
  action?: () => void;
  children: ReactNode;
}) {
  const Icon =
    sort === "ascending"
      ? ArrowUp
      : sort === "descending"
        ? ArrowDown
        : ArrowDownUp;
  return (
    <th
      scope="col"
      aria-sort={sort === "none" ? undefined : sort}
      className="h-(--table-row-height) bg-muted px-4 text-start font-medium"
    >
      {action ? (
        <Button variant="ghost" size="compact" onClick={action}>
          {children}
          <Icon aria-hidden="true" />
        </Button>
      ) : (
        children
      )}
    </th>
  );
}

export function Pagination({
  page,
  total,
  onPage,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
}) {
  if (total < 2) return null;
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </Button>
      <span className="ds-meta ds-numeric px-2" aria-live="polite">
        Page {page} of {total}
      </span>
      <Button
        variant="outline"
        disabled={page >= total}
        onClick={() => onPage(page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}

export function FilterChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <Button
      variant="secondary"
      size="compact"
      aria-label={"Remove filter " + label}
      onClick={onRemove}
    >
      {label}
      <X aria-hidden="true" />
    </Button>
  );
}

export function Metric({
  label,
  value,
  context,
}: {
  label: string;
  value: number | null;
  context: string;
}) {
  return (
    <dl className="grid gap-1 rounded-lg border border-border bg-card p-4">
      <dt className="ds-support">{label}</dt>
      <dd className="ds-studio-title ds-numeric">
        {value === null ? (
          <span className="ds-support">Unavailable</span>
        ) : (
          new Intl.NumberFormat("en").format(value)
        )}
      </dd>
      <dd className="ds-meta">{context}</dd>
    </dl>
  );
}
