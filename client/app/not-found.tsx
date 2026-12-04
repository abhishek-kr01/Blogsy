import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" tabIndex={-1} className="ds-container py-12">
      <p className="ds-meta">404 · Not found</p>
      <h1 className="ds-article-title mt-2">Page not found</h1>
      <p className="ds-prose mt-3">
        The page you requested does not exist or may have moved.
      </p>
      <div className="mt-5 flex flex-wrap gap-4">
        <Link href="/">Back to Blogsy</Link>
        <Link href="/articles">Browse articles</Link>
      </div>
    </main>
  );
}
