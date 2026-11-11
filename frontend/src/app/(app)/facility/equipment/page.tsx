import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { FacilityEquipment, FacilityListResponse } from "@/lib/types";

export default async function EquipmentPage() {
  const data = await apiGetServer<FacilityListResponse<FacilityEquipment>>(
    "/facility/equipment?page=1&limit=25"
  );
  return (
    <RecordTable
      endpoint="/facility/equipment"
      title="Equipment"
      singular="Equipment"
      initialData={data}
      searchPlaceholder="Search name, serial or status"
      columns={[
        { key: "name", label: "Name" },
        { key: "serial_number", label: "Serial number" },
        { key: "purchase_date", label: "Purchase date", type: "date" },
        { key: "status", label: "Status", type: "badge" }
      ]}
      fields={[
        { name: "name", label: "Equipment name", type: "text", required: true },
        { name: "serialNumber", label: "Serial number", type: "text", rowKey: "serial_number" },
        { name: "purchaseDate", label: "Purchase date", type: "date", rowKey: "purchase_date" },
        {
          name: "status",
          label: "Status",
          type: "select",
          options: ["Working", "Faulty", "Inactive"]
        }
      ]}
    />
  );
}
