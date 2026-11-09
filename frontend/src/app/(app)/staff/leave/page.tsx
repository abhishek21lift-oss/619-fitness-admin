import { LeaveTable } from "@/components/staff/leave-table";
import { apiGetServer } from "@/lib/api-server";
import type { LeaveResponse, StaffResponse } from "@/lib/types";

export default async function StaffLeavePage() {
  const [initialData, staff] = await Promise.all([
    apiGetServer<LeaveResponse>("/staff/leave-requests"),
    apiGetServer<StaffResponse>("/staff?active=1")
  ]);
  return <LeaveTable initialData={initialData} staff={staff.rows} />;
}
