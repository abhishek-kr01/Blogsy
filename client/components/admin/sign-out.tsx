"use client";

import { useState } from "react";
import { accountRequest, authError } from "@/lib/auth-request";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";

export function StudioSignOut() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    setPending(true);
    setError("");
    try {
      await accountRequest("/admin/logout", "POST");
      window.location.replace("/studio/sign-in");
    } catch (cause) {
      setError(authError(cause));
      setPending(false);
    }
  }
  return (
    <>
      <Button variant="ghost" disabled={pending} onClick={() => void signOut()}>
        {pending ? "Signing out…" : "Sign out"}
      </Button>
      {error && <Alert tone="error" title={error} announce />}
    </>
  );
}
