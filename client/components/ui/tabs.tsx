"use client";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Tabs({
  label,
  items,
}: {
  label: string;
  items: readonly { id: string; label: string; content: ReactNode }[];
}) {
  const group = useId();
  const [selected, setSelected] = useState(items[0]?.id);
  const active = items.some((item) => item.id === selected)
    ? selected
    : items[0]?.id;
  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        className="flex flex-wrap gap-1 border-b border-border pb-1"
      >
        {items.map((item, index) => (
          <button
            key={item.id}
            id={group + "-tab-" + item.id}
            role="tab"
            type="button"
            aria-selected={item.id === active}
            aria-controls={group + "-panel-" + item.id}
            tabIndex={item.id === active ? 0 : -1}
            className={cn(
              "ds-control ds-label rounded-md px-3 hover:bg-hover-surface",
              item.id === active &&
                "bg-accent text-accent-foreground underline underline-offset-4",
            )}
            onClick={() => setSelected(item.id)}
            onKeyDown={(event) => {
              const end = items.length - 1;
              const target = {
                ArrowLeft: index === 0 ? end : index - 1,
                ArrowRight: index === end ? 0 : index + 1,
                Home: 0,
                End: end,
              }[event.key as "ArrowLeft" | "ArrowRight" | "Home" | "End"];
              const next = target === undefined ? undefined : items[target];
              if (!next) return;
              event.preventDefault();
              setSelected(next.id);
              document.getElementById(group + "-tab-" + next.id)?.focus();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          id={group + "-panel-" + item.id}
          role="tabpanel"
          aria-labelledby={group + "-tab-" + item.id}
          hidden={item.id !== active}
          tabIndex={0}
          className="ds-ui p-3"
        >
          {item.content}
        </div>
      ))}
    </div>
  );
}
