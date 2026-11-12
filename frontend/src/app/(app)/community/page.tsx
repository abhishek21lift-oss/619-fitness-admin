import { ModerationQueue } from "@/components/community/moderation-queue";
import { apiGetServer } from "@/lib/api-server";
import type { CommunityPostsResponse } from "@/lib/types";

export default async function CommunityPage() {
  const data = await apiGetServer<CommunityPostsResponse>("/community/posts?status=pending");
  return <ModerationQueue initialData={data} />;
}
