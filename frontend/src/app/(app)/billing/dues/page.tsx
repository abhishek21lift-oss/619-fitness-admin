import { DuesTable } from "@/components/billing/dues-table";
import { apiGetServer } from "@/lib/api-server";
import type { DuesResponse } from "@/lib/types";

export default async function DuesPage() {
  const initialData = await apiGetServer<DuesResponse>("/billing/dues?page=1&limit=25");
  return <DuesTable initialData={initialData} />;
}
