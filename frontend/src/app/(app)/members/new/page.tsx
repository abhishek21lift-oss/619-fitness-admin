import { MemberForm } from "@/components/members/member-form";
import { apiGetServer } from "@/lib/api-server";
import type { LookupsResponse } from "@/lib/types";

export default async function NewMemberPage() {
  const lookups = await apiGetServer<LookupsResponse>("/lookups");
  return <MemberForm lookups={lookups} />;
}
