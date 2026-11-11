import { ExpenseTable } from "@/components/expenses/expense-table";
import { apiGetServer } from "@/lib/api-server";
import type { ExpensesResponse, VendorListResponse } from "@/lib/types";

export default async function ExpensesPage() {
  const [data, vendors] = await Promise.all([
    apiGetServer<ExpensesResponse>("/expenses?page=1&limit=25"),
    apiGetServer<VendorListResponse>("/vendors?page=1&limit=200")
  ]);
  return (
    <ExpenseTable
      initialData={data}
      vendors={vendors.rows.map(({ id, name }) => ({ id, name }))}
    />
  );
}
