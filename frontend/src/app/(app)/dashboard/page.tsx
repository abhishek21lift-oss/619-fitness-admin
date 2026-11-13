import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { apiGetServer, getMeServer } from "@/lib/api-server";
import { can } from "@/lib/permissions";
import type { AiTodayResponse, DashboardResponse } from "@/lib/types";

export default async function DashboardPage() {
  const me = await getMeServer();
  if (!can(me.user, "billing:read")) redirect("/classes");

  const role = me.user?.role ?? "";
  const canAi = ["owner", "manager", "front_desk"].includes(role);
  const [initialData, aiToday] = await Promise.all([
    apiGetServer<DashboardResponse>("/dashboard?range=today"),
    canAi
      ? apiGetServer<AiTodayResponse>("/ai/today", { allowForbidden: true }).catch(() => null)
      : Promise.resolve(null)
  ]);
  return (
    <DashboardClient
      initialData={initialData}
      aiToday={aiToday}
      canBrief={["owner", "manager"].includes(role)}
    />
  );
}
