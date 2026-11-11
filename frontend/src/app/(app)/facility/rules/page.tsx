import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { FacilityListResponse, FacilityRule } from "@/lib/types";

export default async function RulesPage() {
  const data = await apiGetServer<FacilityListResponse<FacilityRule>>(
    "/facility/rules?page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/facility/rules"
      title="Rules"
      singular="Rule"
      initialData={data}
      searchPlaceholder="Search title or description"
      columns={[
        { key: "title", label: "Title" },
        { key: "description", label: "Description" },
        { key: "active", label: "Active", type: "boolean" }
      ]}
      fields={[
        { name: "title", label: "Rule title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea" },
        { name: "active", label: "Published", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
