import { FollowupsBoard } from "@/components/enquiries/followups-board";
import { apiGetServer } from "@/lib/api-server";
import type { EnquiryLookups, FollowupsResponse } from "@/lib/types";

export default async function FollowupsPage() {
  const [initialData, lookups] = await Promise.all([
    apiGetServer<FollowupsResponse>("/followups?tab=open"),
    apiGetServer<EnquiryLookups>("/enquiries/lookups")
  ]);
  return <FollowupsBoard initialData={initialData} lookups={lookups} />;
}
