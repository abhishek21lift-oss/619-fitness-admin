import { EnquiriesTable } from "@/components/enquiries/enquiries-table";
import { apiGetServer } from "@/lib/api-server";
import type { EnquiriesResponse, EnquiryLookups } from "@/lib/types";

export default async function EnquiriesPage() {
  const [initialData, lookups] = await Promise.all([
    apiGetServer<EnquiriesResponse>("/enquiries?page=1&limit=25"),
    apiGetServer<EnquiryLookups>("/enquiries/lookups")
  ]);
  return <EnquiriesTable initialData={initialData} lookups={lookups} />;
}
