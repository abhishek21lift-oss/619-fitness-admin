import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { apiGetServer, getMeServer } from "@/lib/api-server";
import { can } from "@/lib/permissions";
import type { DashboardResponse } from "@/lib/types";

export default async function DashboardPage() {
  const me = await getMeServer();
  if (!can(me.user, "billing:read")) redirect("/classes");

  const initialData = await apiGetServer<DashboardResponse>("/dashboard?range=today");
  return <DashboardClient initialData={initialData} />;
}
