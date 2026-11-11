import { WhatsappHistory } from "@/components/notifications/whatsapp-history";
import { apiGetServer } from "@/lib/api-server";
import type { WhatsAppHistoryResponse } from "@/lib/types";

export default async function WhatsappHistoryPage() {
  const data = await apiGetServer<WhatsAppHistoryResponse>("/whatsapp/history");
  return <WhatsappHistory initialData={data} />;
}
