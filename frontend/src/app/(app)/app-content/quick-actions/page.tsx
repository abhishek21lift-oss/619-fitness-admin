import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { ContentAssetsResponse } from "@/lib/types";

export default async function QuickActionsPage() {
  const data = await apiGetServer<ContentAssetsResponse>(
    "/app-content/assets?type=quick_action&page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/app-content/assets"
      title="Quick actions"
      singular="quick action"
      initialData={data}
      listQuery={{ type: "quick_action" }}
      createDefaults={{ type: "quick_action" }}
      writePermission="app-content:write"
      searchPlaceholder="Search quick action or link"
      columns={[
        { key: "title", label: "Item name" },
        { key: "body", label: "Link" },
        { key: "sort_order", label: "Order" },
        { key: "active", label: "Status", type: "boolean" },
        { key: "created_at", label: "Created", type: "date" }
      ]}
      fields={[
        { name: "title", label: "Quick action name", type: "text", required: true },
        { name: "image", label: "Icon URL", type: "text" },
        { name: "body", label: "Link or target", type: "text" },
        { name: "sortOrder", label: "Display order", type: "number", rowKey: "sort_order", defaultValue: 0 },
        { name: "active", label: "Published", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
