import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Blogsy Studio" };

export default function Studio() {
  if (process.env.NODE_ENV === "development") {
    return (
      <div className="grid max-w-3xl gap-4">
        <h1 className="ds-studio-title">Overview</h1>
        <p className="ds-support">
          Studio layout preview. Publishing activity is unavailable.
        </p>
        <Link className="ds-label w-fit py-2" href="/studio/articles">
          Explore the publishing layout
        </Link>
      </div>
    );
  }
  notFound();
}
