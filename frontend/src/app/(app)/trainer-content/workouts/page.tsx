import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { TrainerContentListResponse, WorkoutPlanJson } from "@/lib/types";

export default async function WorkoutPlansPage() {
  const data = await apiGetServer<TrainerContentListResponse<WorkoutPlanJson>>(
    "/trainer-content/workouts?page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/trainer-content/workouts"
      title="Workout plans"
      singular="workout plan"
      initialData={data}
      writePermission="trainer-content:write"
      searchPlaceholder="Search name, goal or level"
      columns={[
        { key: "name", label: "Name" },
        { key: "goal", label: "Goal" },
        { key: "level", label: "Level" },
        { key: "active", label: "Active", type: "boolean" },
        { key: "created_at", label: "Created", type: "date" }
      ]}
      fields={[
        { name: "name", label: "Name", type: "text", required: true },
        { name: "goal", label: "Goal", type: "text" },
        { name: "level", label: "Level", type: "text" },
        { name: "days", label: "Days", type: "list" },
        { name: "active", label: "Active", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
