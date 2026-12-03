import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-3">
        <Link href="/">Back to Blogsy</Link>
      </p>
    </>
  );
}
