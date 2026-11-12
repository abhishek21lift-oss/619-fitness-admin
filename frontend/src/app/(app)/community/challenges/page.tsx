import { ChallengeManager } from "@/components/community/challenge-manager";
import { apiGetServer } from "@/lib/api-server";
import type { ChallengesResponse, MembersResponse } from "@/lib/types";

export default async function ChallengesPage() {
  const [challenges, members] = await Promise.all([
    apiGetServer<ChallengesResponse>("/community/challenges"),
    apiGetServer<MembersResponse>("/members?status=active&limit=200")
  ]);
  return <ChallengeManager initialData={challenges} members={members.rows} />;
}
