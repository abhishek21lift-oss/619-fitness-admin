import { BatchesTable } from "@/components/classes/batches-table";
import { apiGetServer } from "@/lib/api-server";
import type { BatchesResponse } from "@/lib/types";

export default async function ClassesPage() {
  const initialData = await apiGetServer<BatchesResponse>("/batches");
  return <BatchesTable initialData={initialData} />;
}
