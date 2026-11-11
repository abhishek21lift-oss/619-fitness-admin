import { FitnessCenterForm } from "@/components/settings/fitness-center-form";
import { apiGetServer } from "@/lib/api-server";
import type { FitnessCenterSettings } from "@/lib/types";

export default async function FitnessCenterSettingsPage() {
  const settings = await apiGetServer<FitnessCenterSettings>("/settings/fitness-center");
  return <FitnessCenterForm initialSettings={settings} />;
}
