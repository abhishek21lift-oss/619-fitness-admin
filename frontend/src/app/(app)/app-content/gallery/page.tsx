import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { ContentAssetsResponse } from "@/lib/types";

export default async function GalleryPage() {
  const data = await apiGetServer<ContentAssetsResponse>(
    "/app-content/assets?type=gallery&page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/app-content/assets"
      title="Gallery"
      singular="gallery image"
      initialData={data}
      listQuery={{ type: "gallery" }}
      createDefaults={{ type: "gallery" }}
      writePermission="app-content:write"
      searchPlaceholder="Search title or caption"
      columns={[
        { key: "title", label: "Title" },
        { key: "image", label: "Image URL" },
        { key: "active", label: "Status", type: "boolean" },
        { key: "created_at", label: "Added", type: "date" }
      ]}
      fields={[
        { name: "title", label: "Gallery title", type: "text", required: true },
        { name: "image", label: "Image URL", type: "text" },
        { name: "body", label: "Caption", type: "textarea" },
        { name: "active", label: "Published", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
