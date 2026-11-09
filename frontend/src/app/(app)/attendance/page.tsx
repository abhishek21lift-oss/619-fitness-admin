import { TrafficTable } from "@/components/attendance/traffic-table";
import { apiGetServer } from "@/lib/api-server";
import type { TrafficResponse } from "@/lib/types";

export default async function AttendancePage() {
  const initialData = await apiGetServer<TrafficResponse>("/attendance/traffic");
  return <TrafficTable initialData={initialData} />;
}
