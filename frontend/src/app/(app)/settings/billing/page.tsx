import { BillingSettingsForm } from "@/components/billing/billing-settings-form";
import { apiGetServer } from "@/lib/api-server";
import type { BillingSettings, ServiceJson } from "@/lib/types";

export default async function BillingSettingsPage() {
  const [settings, services] = await Promise.all([
    apiGetServer<BillingSettings>("/billing/settings"),
    apiGetServer<{ rows: ServiceJson[] }>("/services")
  ]);
  return <BillingSettingsForm initialSettings={settings} initialServices={services.rows} />;
}
