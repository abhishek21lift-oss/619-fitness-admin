import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { ContentAssetsResponse } from "@/lib/types";

export default async function BannersPage() {
  const data = await apiGetServer<ContentAssetsResponse>(
    "/app-content/assets?type=banner&page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/app-content/assets"
      title="Banners"
      singular="banner"
      initialData={data}
      listQuery={{ type: "banner" }}
      createDefaults={{ type: "banner" }}
      writePermission="app-content:write"
      searchPlaceholder="Search banner name or URL"
      columns={[
        { key: "title", label: "Banner name" },
        { key: "body", label: "Website URL" },
        { key: "sort_order", label: "Order" },
        { key: "active", label: "Status", type: "boolean" },
        { key: "created_at", label: "Created", type: "date" }
      ]}
      fields={[
        { name: "title", label: "Banner name", type: "text", required: true },
        { name: "image", label: "Image URL", type: "text" },
        { name: "body", label: "Website URL", type: "text" },
        { name: "sortOrder", label: "Display order", type: "number", rowKey: "sort_order", defaultValue: 0 },
        { name: "active", label: "Published", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
