import { CourseOrderTable } from "@/components/store/course-order-table";
import { apiGetServer } from "@/lib/api-server";
import type { CourseOrdersResponse } from "@/lib/types";

export default async function CourseOrdersPage() {
  const data = await apiGetServer<CourseOrdersResponse>("/store/course-orders");
  return <CourseOrderTable initialData={data} />;
}
