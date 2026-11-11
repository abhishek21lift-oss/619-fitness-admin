import { AppPermissionsForm } from "@/components/app-content/app-permissions-form";
import { apiGetServer } from "@/lib/api-server";
import type { AppPermissionsResponse } from "@/lib/types";

export default async function AppPermissionsPage() {
  const data = await apiGetServer<AppPermissionsResponse>("/app-content/permissions");
  return <AppPermissionsForm initialData={data} />;
}
