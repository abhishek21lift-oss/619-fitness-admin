import { SessionFeedbackPanel } from "@/components/feedback/session-feedback-panel";
import { apiGetServer } from "@/lib/api-server";
import { addDaysISO, todayISO } from "@/lib/format";
import type {
  LookupsResponse,
  MembersResponse,
  SessionFeedbackResponse
} from "@/lib/types";

export default async function SessionFeedbackPage() {
  const to = todayISO();
  const from = addDaysISO(to, -30);
  const [initialData, lookups, members] = await Promise.all([
    apiGetServer<SessionFeedbackResponse>(`/session-feedback?from=${from}&to=${to}`),
    apiGetServer<LookupsResponse>("/lookups"),
    apiGetServer<MembersResponse>("/members?status=active&limit=200")
  ]);

  return (
    <SessionFeedbackPanel
      initialData={initialData}
      trainers={lookups.trainers}
      members={members}
    />
  );
}
