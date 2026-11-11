import { WhatsappPanel } from "@/components/notifications/whatsapp-panel";
import { apiGetServer } from "@/lib/api-server";
import type { WhatsAppResponse } from "@/lib/types";

export default async function WhatsappPage() {
  const data = await apiGetServer<WhatsAppResponse>("/whatsapp");
  return <WhatsappPanel initialData={data} />;
}
