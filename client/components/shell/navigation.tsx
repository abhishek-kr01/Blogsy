"use client";

import { usePathname } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";
import { NavLink } from "@/components/shared/navigation";

export function ShellLink({
  href,
  activeGroup = false,
  ...props
}: Omit<ComponentProps<typeof NavLink>, "active" | "href" | "onClick"> & {
  href: string;
  activeGroup?: boolean | string;
}) {
  const pathname = usePathname();
  const active =
    pathname === href ||
    (Boolean(activeGroup) &&
      pathname.startsWith(
        `${typeof activeGroup === "string" ? activeGroup : href}/`,
      ));

  function closeOverlay(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
      return;
    const link = event.currentTarget;
    link.closest("dialog")?.close();
    link.closest<HTMLElement>("[popover]")?.hidePopover();
  }

  return (
    <NavLink {...props} href={href} active={active} onClick={closeOverlay} />
  );
}
