import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { FacilityListResponse, FacilityNotice } from "@/lib/types";

export default async function NoticesPage() {
  const data = await apiGetServer<FacilityListResponse<FacilityNotice>>(
    "/facility/notices?page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/facility/notices"
      title="Notices"
      singular="Notice"
      initialData={data}
      searchPlaceholder="Search title or description"
      columns={[
        { key: "title", label: "Title" },
        { key: "description", label: "Description" },
        { key: "audience", label: "Audience", type: "badge" },
        { key: "active", label: "Active", type: "boolean" }
      ]}
      fields={[
        { name: "title", label: "Notice title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea" },
        {
          name: "audience",
          label: "Audience",
          type: "select",
          options: ["Customer", "Trainer", "All"]
        },
        { name: "active", label: "Published", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
