import { EnquiryForm } from "@/components/enquiries/enquiry-form";
import { apiGetServer } from "@/lib/api-server";
import type { EnquiryLookups } from "@/lib/types";

export default async function NewEnquiryPage() {
  const lookups = await apiGetServer<EnquiryLookups>("/enquiries/lookups");
  return <EnquiryForm lookups={lookups} />;
}
