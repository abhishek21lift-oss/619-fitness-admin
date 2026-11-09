import { notFound } from "next/navigation";
import { MemberForm } from "@/components/members/member-form";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { LookupsResponse, MemberDetailResponse } from "@/lib/types";

export default async function EditMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  let detail: MemberDetailResponse;
  let lookups: LookupsResponse;
  try {
    [detail, lookups] = await Promise.all([
      apiGetServer<MemberDetailResponse>(`/members/${id}`),
      apiGetServer<LookupsResponse>("/lookups")
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  return <MemberForm lookups={lookups} member={detail.member} />;
}
