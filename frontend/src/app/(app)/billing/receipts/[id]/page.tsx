import { notFound } from "next/navigation";
import { ReceiptPrint } from "@/components/billing/receipt-print";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { ReceiptResponse } from "@/lib/types";

export default async function ReceiptPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  let receipt: ReceiptResponse;
  try {
    receipt = await apiGetServer<ReceiptResponse>(`/receipts/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  return <ReceiptPrint receipt={receipt} />;
}
