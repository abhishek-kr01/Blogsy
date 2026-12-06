import type { TaxonomyKind } from "@blogsy/shared";
import { notFound } from "next/navigation";
import { TaxonomyManagement } from "@/components/editorial/taxonomy-management";
import { currentOwner } from "@/lib/current-owner";

const kinds: TaxonomyKind[] = ["categories", "tags", "series"];

export default async function ContentTaxonomy({
  params,
}: PageProps<"/studio/content/[kind]">) {
  const { kind } = await params;
  if (!kinds.includes(kind as TaxonomyKind) || !(await currentOwner()))
    notFound();
  return <TaxonomyManagement key={kind} kind={kind as TaxonomyKind} />;
}
