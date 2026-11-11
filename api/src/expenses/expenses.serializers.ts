import { isoDate } from "../common/dates.js";
import type { Expense, Vendor } from "../generated/prisma/client.js";

type ExpenseWithVendor = Expense & { vendor: Pick<Vendor, "name"> | null };

export function serializeExpense(row: ExpenseWithVendor) {
  return {
    id: row.id,
    branch_id: row.branchId,
    category: row.category,
    vendor_id: row.vendorId,
    vendor_name: row.vendor?.name ?? null,
    amount_paise: row.amountPaise,
    date: isoDate(row.date),
    mode: row.mode,
    notes: row.notes,
    created_by: row.createdBy,
    created_at: row.createdAt.toISOString()
  };
}
