"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function RouteError({ reset }: { reset: () => void }) {
  return (
    <>
      <h1 className="flex items-center gap-2 text-2xl font-semibold">
        <CircleAlert aria-hidden="true" />
        Something went wrong
      </h1>
      <Button className="mt-4" onClick={reset}>
        Try again
      </Button>
    </>
  );
}
