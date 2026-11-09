import { StaffTable } from "@/components/staff/staff-table";
import { apiGetServer } from "@/lib/api-server";
import type { StaffResponse } from "@/lib/types";

export default async function StaffPage() {
  const initialData = await apiGetServer<StaffResponse>("/staff");
  return <StaffTable initialData={initialData} />;
}
