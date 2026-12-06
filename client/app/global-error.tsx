"use client";

import "./globals.css";
import { Button } from "@/components/ui/button";

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="mx-auto max-w-3xl px-6 py-8">
          <h1 className="text-2xl font-semibold">Blogsy could not load</h1>
          <Button className="mt-4" onClick={reset}>
            Try again
          </Button>
        </main>
      </body>
    </html>
  );
}
