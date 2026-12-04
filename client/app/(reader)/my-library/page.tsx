import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "My Library" };

export default function MyLibrary() {
  if (process.env.NODE_ENV === "development") {
    return (
      <section className="grid gap-2 rounded-lg border border-border bg-card p-5 sm:p-7">
        <h2 className="ds-editorial-heading">Overview</h2>
        <p className="ds-support">
          Layout preview. Reader activity is unavailable.
        </p>
      </section>
    );
  }
  notFound();
}
