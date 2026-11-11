import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { FacilityEvent, FacilityListResponse } from "@/lib/types";

export default async function EventsPage() {
  const data = await apiGetServer<FacilityListResponse<FacilityEvent>>(
    "/facility/events?page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/facility/events"
      title="Events"
      singular="Event"
      initialData={data}
      searchPlaceholder="Search title or description"
      columns={[
        { key: "title", label: "Title" },
        { key: "event_date", label: "Date", type: "date" },
        { key: "type", label: "Type", type: "badge" },
        { key: "wish_text", label: "Wish" },
        { key: "description", label: "Description" },
        { key: "active", label: "Active", type: "boolean" }
      ]}
      fields={[
        { name: "title", label: "Event title", type: "text", required: true },
        {
          name: "eventDate",
          label: "Event date",
          type: "date",
          rowKey: "event_date",
          required: true
        },
        {
          name: "type",
          label: "Type",
          type: "select",
          options: ["Gym Holiday", "Public Holiday", "Government Holiday", "Member Wish"]
        },
        { name: "wishText", label: "Wish text", type: "textarea", rowKey: "wish_text" },
        { name: "description", label: "Description", type: "textarea" },
        { name: "active", label: "Published", type: "checkbox", defaultValue: true }
      ]}
    />
  );
}
