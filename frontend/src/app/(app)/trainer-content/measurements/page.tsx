import { MeasurementFieldsForm } from "@/components/trainer-content/measurement-fields-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGetServer } from "@/lib/api-server";
import type { MeasurementFieldsResponse } from "@/lib/types";

export default async function MeasurementsPage() {
  const data = await apiGetServer<MeasurementFieldsResponse>("/trainer-content/measurements");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Measurements</h1>
        <p className="text-sm text-muted-foreground">Choose the fields trainers record for members.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Measurement fields</CardTitle>
          <CardDescription>These fields appear on member measurement screens.</CardDescription>
        </CardHeader>
        <CardContent>
          <MeasurementFieldsForm initialFields={data.fields} />
        </CardContent>
      </Card>
    </div>
  );
}
