import { notFound } from "next/navigation";
import { currentOwner } from "@/lib/current-owner";
import { MediaLibrary } from "@/components/editorial/media-library";

export default async function StudioMedia() {
  if (!(await currentOwner())) notFound();
  return <MediaLibrary />;
}
