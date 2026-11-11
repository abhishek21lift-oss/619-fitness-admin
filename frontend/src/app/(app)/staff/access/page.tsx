import { ShieldAlert } from "lucide-react";
import { AccessControlPanel } from "@/components/staff/access-control-panel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { AccessControlResponse } from "@/lib/types";

export default async function StaffAccessPage() {
  let data: AccessControlResponse | null = null;
  try {
    data = await apiGetServer<AccessControlResponse>("/staff/access-control", {
      allowForbidden: true
    });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 403) throw error;
  }

  if (!data) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Access control</h1>
          <p className="text-sm text-muted-foreground">
            Set staff roles and extra permissions.
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="size-5" />
              Owner only
            </CardTitle>
            <CardDescription>
              Only the owner account can view and change access control.
            </CardDescription>
          </CardHeader>
          <CardContent />
        </Card>
      </div>
    );
  }

  return <AccessControlPanel initialData={data} />;
}
