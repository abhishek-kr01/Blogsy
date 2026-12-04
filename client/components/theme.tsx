"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { useSyncExternalStore, type ReactNode } from "react";
import { Select } from "./ui/fields";

export function BlogsyTheme({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="blogsy-theme"
    >
      {children}
    </ThemeProvider>
  );
}

const subscribeToHydration = () => () => {};

export function ThemeSelect({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className={compact ? "sr-only" : undefined}>Theme</span>
      <Select
        className="w-auto px-2"
        disabled={!hydrated}
        value={hydrated ? (theme ?? "system") : "system"}
        onChange={(event) => setTheme(event.target.value)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </Select>
    </label>
  );
}
