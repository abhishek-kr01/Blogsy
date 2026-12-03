"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { useSyncExternalStore, type ReactNode } from "react";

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

export function ThemeSelect() {
  const { theme, setTheme } = useTheme();
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );

  return (
    <label className="flex items-center gap-2 text-sm">
      Theme
      <select
        className="min-h-11 rounded-md border border-input bg-card px-2 text-base"
        disabled={!hydrated}
        value={hydrated ? theme : "system"}
        onChange={(event) => setTheme(event.target.value)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
