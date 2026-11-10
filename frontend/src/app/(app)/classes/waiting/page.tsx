import { WaitingList } from "@/components/classes/waiting-list";
import { apiGetServer } from "@/lib/api-server";
import type { WaitingListResponse } from "@/lib/types";

export default async function ClassWaitingPage() {
  const initialData = await apiGetServer<WaitingListResponse>("/bookings/waiting");
  return <WaitingList initialData={initialData} />;
}
