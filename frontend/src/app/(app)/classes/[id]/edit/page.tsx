import { notFound } from "next/navigation";
import { BatchForm } from "@/components/classes/batch-form";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { BatchResponse, LookupsResponse } from "@/lib/types";

export default async function EditBatchPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  let data: BatchResponse;
  let lookups: LookupsResponse;
  try {
    [data, lookups] = await Promise.all([
      apiGetServer<BatchResponse>(`/batches/${id}`),
      apiGetServer<LookupsResponse>("/lookups")
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  return (
    <BatchForm batch={data.batch} trainers={lookups.trainers} services={lookups.services} />
  );
}
