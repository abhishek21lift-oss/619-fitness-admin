import { OrderTable } from "@/components/store/order-table";
import { apiGetServer } from "@/lib/api-server";
import { addDaysISO, todayISO } from "@/lib/format";
import type { OrderListResponse } from "@/lib/types";

export default async function OrdersPage() {
  const to = todayISO();
  const from = addDaysISO(to, -29);
  const orders = await apiGetServer<OrderListResponse>(
    `/orders?from=${from}&to=${to}&page=1&limit=25`
  );
  return <OrderTable initialData={orders} initialFrom={from} initialTo={to} />;
}
