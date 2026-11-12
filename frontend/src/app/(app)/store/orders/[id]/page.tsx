import { notFound } from "next/navigation";
import { OrderDetail } from "@/components/store/order-detail";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { OrderDetailResponse } from "@/lib/types";

export default async function OrderDetailPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let data: OrderDetailResponse;
  try {
    data = await apiGetServer<OrderDetailResponse>(`/orders/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  return <OrderDetail order={data.order} items={data.items} />;
}
