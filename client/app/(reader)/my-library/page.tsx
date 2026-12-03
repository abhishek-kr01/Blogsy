import type { Metadata } from "next";

export const metadata: Metadata = { title: "My Library" };

export default function MyLibrary() {
  return <h1 className="text-2xl font-semibold">My Library</h1>;
}
