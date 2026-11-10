import { notFound } from "next/navigation";
import { ProgramMembers } from "@/components/programs/program-members";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { ProgramMembersResponse } from "@/lib/types";

export default async function ProgramMembersPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  let initialData: ProgramMembersResponse;
  try {
    initialData = await apiGetServer<ProgramMembersResponse>(`/programs/${id}/members`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  return <ProgramMembers initialData={initialData} />;
}
