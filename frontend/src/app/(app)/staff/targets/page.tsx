import { TargetsTable } from "@/components/staff/targets-table";
import { apiGetServer } from "@/lib/api-server";
import type { TargetsResponse } from "@/lib/types";

export default async function StaffTargetsPage() {
  const initialData = await apiGetServer<TargetsResponse>("/staff/targets");
  return <TargetsTable initialData={initialData} />;
}
