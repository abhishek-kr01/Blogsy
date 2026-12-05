import { Bell, UserRound } from "lucide-react";
import { StudioSignOut } from "@/components/admin/sign-out";
import { Popover } from "@/components/ui/overlays";
import { ShellLink } from "./navigation";

export function AccountControls({
  studio = false,
  owner,
}: {
  studio?: boolean;
  owner?: string;
}) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <Popover label="Notifications" icon={<Bell aria-hidden="true" />}>
        <p className="ds-label">Notifications</p>
        {studio ? (
          <p className="ds-support mt-2">
            Studio notifications are unavailable.
          </p>
        ) : (
          <ShellLink href="/my-library/notifications">
            View notifications
          </ShellLink>
        )}
      </Popover>
      <Popover
        label={studio ? "Administrator account" : "Reader account"}
        icon={<UserRound aria-hidden="true" />}
      >
        <p className="ds-label">
          {owner ?? (studio ? "Administrator account" : "Reader account")}
        </p>
        <div className="mt-2 grid">
          {owner ? (
            <ShellLink href="/studio/settings/security" prefetch={false}>
              Owner account and security
            </ShellLink>
          ) : studio ? (
            <ShellLink href="/">View public website</ShellLink>
          ) : (
            <>
              <ShellLink href="/my-library">My Library</ShellLink>
              <ShellLink href="/my-library/settings">
                Account settings
              </ShellLink>
            </>
          )}
          {owner ? (
            <StudioSignOut />
          ) : (
            <span className="ds-support px-3 py-2">
              Sign-out unavailable in this preview
            </span>
          )}
        </div>
      </Popover>
    </div>
  );
}
