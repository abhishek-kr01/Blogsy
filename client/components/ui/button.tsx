import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "ds-control ds-label relative inline-flex shrink-0 items-center justify-center gap-2 rounded-md px-4 disabled:bg-disabled disabled:text-disabled-foreground [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed",
        outline:
          "border border-input bg-card text-foreground hover:bg-hover-surface",
        secondary: "bg-muted text-foreground hover:bg-accent active:bg-accent",
        ghost: "text-foreground hover:bg-hover-surface active:bg-accent",
        destructive:
          "bg-destructive text-destructive-foreground hover:underline active:underline",
      },
      size: {
        default: "",
        compact: "ds-control-compact px-3",
        icon: "w-11 px-0",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  type = "button",
  loading,
  disabled,
  children,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { loading?: boolean }) {
  return (
    <button
      type={type}
      className={cn(
        buttonVariants({ variant, size }),
        loading !== undefined && size !== "icon" && "ps-9",
        loading && "disabled:bg-accent disabled:text-accent-foreground",
        className,
      )}
      {...props}
      aria-busy={loading || props["aria-busy"]}
      disabled={disabled || loading}
    >
      <span
        className={cn(
          "inline-flex items-center justify-center gap-2",
          loading && size === "icon" && "opacity-0",
        )}
      >
        {children}
      </span>
      {loading && (
        <LoaderCircle
          aria-hidden="true"
          className={cn(
            "absolute motion-safe:animate-spin",
            size !== "icon" && "start-3",
          )}
        />
      )}
    </button>
  );
}

export function IconButton({
  label,
  ...props
}: Omit<ComponentProps<typeof Button>, "size" | "aria-label"> & {
  label: string;
}) {
  return <Button {...props} size="icon" aria-label={label} />;
}
