import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { apiGetServer } from "@/lib/api-server";
import type { DashboardResponse } from "@/lib/types";

export default async function DashboardPage() {
  const data = await apiGetServer<DashboardResponse>("/dashboard?range=today");
  return <DashboardClient initialData={data} />;
}
