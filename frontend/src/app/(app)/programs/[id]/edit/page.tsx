import { notFound } from "next/navigation";
import { ProgramForm } from "@/components/programs/program-form";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { LookupsResponse, ProgramResponse } from "@/lib/types";

export default async function EditProgramPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  let data: ProgramResponse;
  let lookups: LookupsResponse;
  try {
    [data, lookups] = await Promise.all([
      apiGetServer<ProgramResponse>(`/programs/${id}`),
      apiGetServer<LookupsResponse>("/lookups")
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  return <ProgramForm program={data.program} trainers={lookups.trainers} />;
}
