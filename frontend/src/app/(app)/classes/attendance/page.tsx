import { BatchAttendance } from "@/components/classes/batch-attendance";
import { apiGetServer } from "@/lib/api-server";
import type { BatchAttendanceResponse } from "@/lib/types";

export default async function ClassAttendancePage() {
  const initialData = await apiGetServer<BatchAttendanceResponse>("/batches/attendance");
  return <BatchAttendance initialData={initialData} />;
}
