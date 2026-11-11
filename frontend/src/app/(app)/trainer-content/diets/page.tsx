import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { DietPlanJson, TrainerContentListResponse } from "@/lib/types";

export default async function DietPlansPage() {
  const data = await apiGetServer<TrainerContentListResponse<DietPlanJson>>(
    "/trainer-content/diets?page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/trainer-content/diets"
      title="Diet plans"
      singular="diet plan"
      initialData={data}
      writePermission="trainer-content:write"
      searchPlaceholder="Search diet plan name"
      columns={[
        { key: "name", label: "Name" },
        { key: "calories", label: "Calories" },
        { key: "active", label: "Active", type: "boolean" },
        { key: "created_at", label: "Created", type: "date" }
      ]}
      fields={[
        { name: "name", label: "Name", type: "text", required: true },
        { name: "calories", label: "Calories", type: "number" },
        { name: "meals", label: "Meals", type: "list" },
        { name: "active", label: "Active", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
