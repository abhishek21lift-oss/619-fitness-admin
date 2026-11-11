import { ComposeForm } from "@/components/notifications/compose-form";
import { apiGetServer } from "@/lib/api-server";
import type { NotificationsResponse } from "@/lib/types";

export default async function NotificationsPage() {
  const data = await apiGetServer<NotificationsResponse>("/notifications");
  return <ComposeForm initialData={data} />;
}
