import { StaffAttendanceGrid } from "@/components/attendance/staff-attendance-grid";
import { apiGetServer } from "@/lib/api-server";
import type { StaffAttendanceResponse } from "@/lib/types";

export default async function StaffAttendancePage() {
  const initialData = await apiGetServer<StaffAttendanceResponse>("/attendance/staff");
  return <StaffAttendanceGrid initialData={initialData} />;
}
