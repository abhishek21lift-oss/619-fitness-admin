import { notFound } from "next/navigation";
import { ReportView } from "@/components/reports/report-view";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { ReportResponse } from "@/lib/types";

export default async function ReportDetailPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let report: ReportResponse;
  try {
    report = await apiGetServer<ReportResponse>(`/reports/${slug}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  return <ReportView initialData={report} />;
}
