import { BatchForm } from "@/components/classes/batch-form";
import { apiGetServer } from "@/lib/api-server";
import type { LookupsResponse } from "@/lib/types";

export default async function NewBatchPage() {
  const lookups = await apiGetServer<LookupsResponse>("/lookups");
  return <BatchForm trainers={lookups.trainers} services={lookups.services} />;
}
