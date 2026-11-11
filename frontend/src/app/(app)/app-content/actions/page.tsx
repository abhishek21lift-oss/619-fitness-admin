import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { ContentAssetsResponse } from "@/lib/types";

export default async function ActionItemsPage() {
  const data = await apiGetServer<ContentAssetsResponse>(
    "/app-content/assets?type=action&page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/app-content/assets"
      title="Action items"
      singular="action item"
      initialData={data}
      listQuery={{ type: "action" }}
      createDefaults={{ type: "action" }}
      writePermission="app-content:write"
      searchPlaceholder="Search item name or link"
      columns={[
        { key: "title", label: "Item name" },
        { key: "image", label: "Icon URL" },
        { key: "body", label: "Link" },
        { key: "sort_order", label: "Order" },
        { key: "active", label: "Status", type: "boolean" }
      ]}
      fields={[
        { name: "title", label: "Action item name", type: "text", required: true },
        { name: "image", label: "Icon URL", type: "text" },
        { name: "body", label: "Link or target", type: "text" },
        { name: "sortOrder", label: "Display order", type: "number", rowKey: "sort_order", defaultValue: 0 },
        { name: "active", label: "Published", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
