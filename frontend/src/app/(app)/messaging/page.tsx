import { MessagingManager } from "@/components/messaging/messaging-manager";
import { apiGetServer } from "@/lib/api-server";
import type { MessagingResponse } from "@/lib/types";

export default async function MessagingPage() {
  const data = await apiGetServer<MessagingResponse>("/messaging");
  return <MessagingManager initialData={data} />;
}
