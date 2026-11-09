import { PaymentsRegister } from "@/components/billing/payments-register";
import { apiGetServer } from "@/lib/api-server";
import type { PaymentsResponse, PlanJson } from "@/lib/types";

export default async function BillingPage() {
  const [payments, plans] = await Promise.all([
    apiGetServer<PaymentsResponse>("/payments?page=1&limit=25"),
    apiGetServer<{ rows: PlanJson[] }>("/plans")
  ]);
  return <PaymentsRegister initialData={payments} plans={plans.rows} />;
}
