import { MembersTable } from "@/components/members/members-table";
import { apiGetServer } from "@/lib/api-server";
import type { MembersResponse } from "@/lib/types";

export default async function MembersPage() {
  const initialData = await apiGetServer<MembersResponse>("/members?page=1&limit=25");
  return <MembersTable initialData={initialData} />;
}
