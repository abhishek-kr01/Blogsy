import type { Metadata } from "next";

export const metadata: Metadata = { title: "Blogsy Studio" };

export default function Studio() {
  return <h1 className="text-2xl font-semibold">Blogsy Studio</h1>;
}
