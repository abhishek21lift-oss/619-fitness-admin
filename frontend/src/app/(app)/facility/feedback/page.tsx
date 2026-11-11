import { FeedbackPanel } from "@/components/facility/feedback-panel";
import { apiGetServer } from "@/lib/api-server";
import type { FacilityFeedbackResponse } from "@/lib/types";

export default async function FeedbackPage() {
  const data = await apiGetServer<FacilityFeedbackResponse>("/facility/feedback");
  return <FeedbackPanel initialData={data} />;
}
