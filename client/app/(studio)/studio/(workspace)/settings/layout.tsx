import type { ReactNode } from "react";
import { SettingsLinks } from "@/components/admin/publication-settings";
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-5">
      <SettingsLinks />
      {children}
    </div>
  );
}
