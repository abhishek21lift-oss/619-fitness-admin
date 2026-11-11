import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { ExerciseJson, TrainerContentListResponse } from "@/lib/types";

export default async function ExercisesPage() {
  const data = await apiGetServer<TrainerContentListResponse<ExerciseJson>>(
    "/trainer-content/exercises?page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/trainer-content/exercises"
      title="Exercises"
      singular="exercise"
      initialData={data}
      writePermission="trainer-content:write"
      searchPlaceholder="Search name, muscle group or equipment"
      columns={[
        { key: "name", label: "Name" },
        { key: "muscle_group", label: "Muscle group" },
        { key: "equipment", label: "Equipment" },
        { key: "active", label: "Active", type: "boolean" }
      ]}
      fields={[
        { name: "name", label: "Name", type: "text", required: true },
        { name: "muscleGroup", label: "Muscle group", type: "text", rowKey: "muscle_group" },
        { name: "equipment", label: "Equipment", type: "text" },
        { name: "mediaUrl", label: "Media URL", type: "text", rowKey: "media_url" },
        { name: "active", label: "Active", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
