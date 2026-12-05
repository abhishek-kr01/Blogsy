"use client";

import { UserRound } from "lucide-react";
import { useState } from "react";
import { authError, authRequest, AuthRequestError } from "@/lib/auth-request";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Popover } from "@/components/ui/overlays";
import { ShellLink } from "./navigation";

export function ReaderAccountMenu({ displayName }: { displayName: string }) {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  async function signOut() {
    setPending(true);
    setFailure("");
    try {
      await authRequest("logout", {});
      window.location.assign("/");
    } catch (error) {
      if (error instanceof AuthRequestError && error.code === "AUTH_REQUIRED") {
        window.location.assign("/sign-in");
        return;
      }
      setFailure(authError(error));
      setPending(false);
    }
  }

  return (
    <Popover label="Reader account" icon={<UserRound aria-hidden="true" />}>
      <p className="ds-label wrap-anywhere">{displayName}</p>
      <div className="mt-2 grid gap-2">
        <ShellLink href="/my-library">My Library</ShellLink>
        <ShellLink href="/my-library/settings">Account settings</ShellLink>
        <Button
          type="button"
          variant="outline"
          onClick={signOut}
          loading={pending}
          disabled={pending}
        >
          Sign out
        </Button>
        {failure && (
          <Alert tone="error" announce>
            {failure}
          </Alert>
        )}
      </div>
    </Popover>
  );
}
