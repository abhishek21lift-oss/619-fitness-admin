import { ProgramAttendance } from "@/components/programs/program-attendance";
import { apiGetServer } from "@/lib/api-server";
import type { ProgramAttendanceResponse } from "@/lib/types";

export default async function ProgramAttendancePage({
  searchParams
}: {
  searchParams: Promise<{ programId?: string }>;
}) {
  const query = await searchParams;
  const programId =
    query.programId && /^\d+$/.test(query.programId) ? query.programId : null;
  const initialData = await apiGetServer<ProgramAttendanceResponse>(
    `/programs/attendance${programId ? `?programId=${programId}` : ""}`
  );
  return <ProgramAttendance initialData={initialData} />;
}
