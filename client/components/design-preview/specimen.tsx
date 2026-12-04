import type { ReactNode } from "react";

export function Specimen({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <h3 className="ds-ui-heading">{title}</h3>
      {children}
    </div>
  );
}
