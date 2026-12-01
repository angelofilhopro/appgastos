import { notFound } from "next/navigation";
import { CATEGORY_IDS } from "@/lib/categories";
import CategoryView from "@/components/CategoryView";

export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!CATEGORY_IDS.includes(id)) notFound();
  return <CategoryView id={id} />;
}
