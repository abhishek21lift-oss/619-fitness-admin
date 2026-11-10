import { ClassFeedbackPanel } from "@/components/feedback/class-feedback-panel";
import { apiGetServer } from "@/lib/api-server";
import { addDaysISO, todayISO } from "@/lib/format";
import type { ClassFeedbackResponse, ClassSessionsResponse, MembersResponse } from "@/lib/types";

export default async function ClassFeedbackPage() {
  const to = todayISO();
  const from = addDaysISO(to, -30);
  const [initialData, sessions, members] = await Promise.all([
    apiGetServer<ClassFeedbackResponse>(`/class-feedback?from=${from}&to=${to}`),
    apiGetServer<ClassSessionsResponse>(`/class-sessions?from=${from}&to=${to}`),
    apiGetServer<MembersResponse>("/members?status=active&limit=200")
  ]);

  return (
    <ClassFeedbackPanel initialData={initialData} sessions={sessions} members={members} />
  );
}
