import { WhatsappSettingsForm } from "@/components/notifications/whatsapp-settings-form";
import { apiGetServer } from "@/lib/api-server";
import type { WhatsAppSettingsResponse } from "@/lib/types";

export default async function WhatsappSettingsPage() {
  const data = await apiGetServer<WhatsAppSettingsResponse>("/whatsapp/settings");
  return <WhatsappSettingsForm initialData={data} />;
}
