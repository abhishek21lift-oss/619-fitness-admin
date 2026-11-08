import { notFound } from "next/navigation";
import { ModulePlaceholder } from "@/components/module-placeholder";
import { navigation } from "@/lib/navigation";

export default async function PlaceholderPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const href = `/${slug.join("/")}`;
  const items = navigation.flatMap(
    (group) => group.items as ReadonlyArray<{ label: string; href: string; phase: string }>
  );
  const match = items.find((item) => item.href === href);
  if (!match) notFound();
  return <ModulePlaceholder label={match.label} phase={match.phase} />;
}
