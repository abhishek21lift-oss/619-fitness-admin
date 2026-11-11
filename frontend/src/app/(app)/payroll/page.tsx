import { PayrollTable } from "@/components/payroll/payroll-table";
import { apiGetServer } from "@/lib/api-server";
import type { PayrollResponse } from "@/lib/types";

export default async function PayrollPage() {
  const data = await apiGetServer<PayrollResponse>("/payroll");
  return <PayrollTable initialData={data} />;
}
