import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { ContentAssetJson, TrainerContentListResponse } from "@/lib/types";

export default async function RecipesPage() {
  const data = await apiGetServer<TrainerContentListResponse<ContentAssetJson>>(
    "/trainer-content/recipes?page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/trainer-content/recipes"
      title="Recipes"
      singular="recipe"
      initialData={data}
      writePermission="trainer-content:write"
      searchPlaceholder="Search recipe title or body"
      columns={[
        { key: "title", label: "Title" },
        { key: "image", label: "Image URL" },
        { key: "active", label: "Active", type: "boolean" },
        { key: "created_at", label: "Created", type: "date" }
      ]}
      fields={[
        { name: "title", label: "Title", type: "text", required: true },
        { name: "body", label: "Body", type: "textarea" },
        { name: "image", label: "Image URL", type: "text" },
        { name: "active", label: "Active", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
