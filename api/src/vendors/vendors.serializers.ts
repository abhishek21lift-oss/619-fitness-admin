import type { Vendor } from "../generated/prisma/client.js";

export function serializeVendor(row: Vendor) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    gst_no: row.gstNo,
    created_at: row.createdAt.toISOString()
  };
}
