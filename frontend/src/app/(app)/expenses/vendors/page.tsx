import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { VendorListResponse } from "@/lib/types";

export default async function VendorsPage() {
  const data = await apiGetServer<VendorListResponse>("/vendors?page=1&limit=25");
  return (
    <RecordTable
      endpoint="/vendors"
      title="Vendors"
      singular="Vendor"
      initialData={data}
      writePermission="vendors:write"
      searchPlaceholder="Search name, phone, email or GST"
      columns={[
        { key: "name", label: "Name" },
        { key: "phone", label: "Phone" },
        { key: "email", label: "Email" },
        { key: "gst_no", label: "GST number" }
      ]}
      fields={[
        { name: "name", label: "Vendor name", type: "text", required: true },
        { name: "phone", label: "Phone", type: "text" },
        { name: "email", label: "Email", type: "text" },
        { name: "address", label: "Address", type: "textarea" },
        { name: "gstNo", label: "GST number", type: "text", rowKey: "gst_no" }
      ]}
    />
  );
}
