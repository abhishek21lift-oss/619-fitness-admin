import { notFound } from "next/navigation";
import { BatchMembers } from "@/components/classes/batch-members";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { BatchMembersResponse } from "@/lib/types";

export default async function BatchMembersPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  let initialData: BatchMembersResponse;
  try {
    initialData = await apiGetServer<BatchMembersResponse>(`/batches/${id}/members`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  return <BatchMembers initialData={initialData} />;
}
