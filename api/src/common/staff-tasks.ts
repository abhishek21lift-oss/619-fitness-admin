import { dateOnly } from "./dates.js";
import type { Prisma } from "../generated/prisma/client.js";

export type StaffTaskInput = {
  branchId: number;
  clientId?: number | null;
  kind: string;
  title: string;
  body?: string | null;
  dueDate: string;
  metadata: Prisma.InputJsonValue;
  dedupePath: string[];
  dedupeValue: string | number;
};

function dedupeFilter(
  branchId: number,
  kind: string,
  dedupePath: string[],
  dedupeValue: string | number
): Prisma.StaffTaskWhereInput {
  return {
    branchId,
    kind,
    status: "open",
    metadata: { path: dedupePath, equals: dedupeValue }
  };
}

export async function upsertStaffTask(
  tx: Prisma.TransactionClient,
  input: StaffTaskInput
): Promise<{ id: number; created: boolean }> {
  const where = dedupeFilter(input.branchId, input.kind, input.dedupePath, input.dedupeValue);
  const data = {
    clientId: input.clientId ?? null,
    title: input.title,
    body: input.body ?? null,
    dueDate: dateOnly(input.dueDate),
    metadata: input.metadata
  };
  const existing = await tx.staffTask.findFirst({ where });
  if (existing) {
    await tx.staffTask.update({ where: { id: existing.id }, data });
    return { id: existing.id, created: false };
  }
  const created = await tx.staffTask.create({
    data: {
      branchId: input.branchId,
      kind: input.kind,
      status: "open",
      ...data
    }
  });
  return { id: created.id, created: true };
}

export async function closeStaffTasks(
  tx: Prisma.TransactionClient,
  branchId: number,
  kind: string,
  dedupePath: string[],
  dedupeValue: string | number
): Promise<void> {
  await tx.staffTask.updateMany({
    where: dedupeFilter(branchId, kind, dedupePath, dedupeValue),
    data: { status: "done" }
  });
}
