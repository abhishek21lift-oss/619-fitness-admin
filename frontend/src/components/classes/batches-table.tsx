"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Power, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiSend } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { BatchesResponse, BatchRow } from "@/lib/types";

const shortDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function daysLabel(batch: BatchRow) {
  return batch.slots
    .map((slot) => shortDays[slot.weekday] ?? "?")
    .filter((day, index, all) => all.indexOf(day) === index)
    .join(", ");
}

export function BatchesTable({ initialData }: { initialData: BatchesResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "classes:write");

  const toggle = useMutation({
    mutationFn: (id: number) =>
      apiSend(`/batches/${id}/toggle`, { csrfToken }),
    onSuccess: () => {
      toast.success("Batch availability updated");
      queryClient.invalidateQueries({ queryKey: ["batches"] });
      router.refresh();
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Batches</h1>
          <p className="text-sm text-muted-foreground">
            Recurring class groups, their trainers and weekly slots.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/classes/calendar">Calendar</Link>
          </Button>
          {canWrite && (
            <Button asChild>
              <Link href="/classes/new">
                <Plus />
                New batch
              </Link>
            </Button>
          )}
        </div>
      </div>

      {toggle.error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {toggle.error.message}
        </p>
      )}

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch</TableHead>
                <TableHead>Days</TableHead>
                <TableHead className="hidden md:table-cell">Trainer</TableHead>
                <TableHead className="hidden lg:table-cell">Service</TableHead>
                <TableHead>Members</TableHead>
                <TableHead>Capacity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {initialData.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                    No batches yet.
                  </TableCell>
                </TableRow>
              )}
              {initialData.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-medium">{row.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.room || "No room"}
                      {row.slots[0] ? ` · ${row.slots[0].start_time}–${row.slots[0].end_time}` : ""}
                    </p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{daysLabel(row) || "—"}</TableCell>
                  <TableCell className="hidden md:table-cell">{row.trainer_name ?? "—"}</TableCell>
                  <TableCell className="hidden lg:table-cell">{row.service_name ?? "—"}</TableCell>
                  <TableCell>{row.members}</TableCell>
                  <TableCell>{row.capacity === 0 ? "Unlimited" : row.capacity}</TableCell>
                  <TableCell>
                    <Badge variant={row.active ? "default" : "secondary"}>
                      {row.active ? "active" : "inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon-sm" asChild>
                        <Link href={`/classes/${row.id}/members`} aria-label={`Members of ${row.name}`}>
                          <Users />
                        </Link>
                      </Button>
                      {canWrite && (
                        <>
                          <Button variant="ghost" size="icon-sm" asChild>
                            <Link href={`/classes/${row.id}/edit`} aria-label={`Edit ${row.name}`}>
                              <Pencil />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${row.active ? "Disable" : "Enable"} ${row.name}`}
                            onClick={() => toggle.mutate(row.id)}
                            disabled={toggle.isPending && toggle.variables === row.id}
                          >
                            <Power />
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
