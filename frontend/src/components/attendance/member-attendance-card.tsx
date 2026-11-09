"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogIn, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiGet, apiSend } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { MemberAttendanceResponse } from "@/lib/types";

export function MemberAttendanceCard({
  memberId,
  initial
}: {
  memberId: number;
  initial: MemberAttendanceResponse | null;
}) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "attendance:write");

  const query = useQuery({
    queryKey: ["attendance", "member", memberId],
    queryFn: () => apiGet<MemberAttendanceResponse>(`/attendance/members/${memberId}`),
    initialData: initial ?? undefined
  });

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["attendance"] });
    queryClient.invalidateQueries({ queryKey: ["member", memberId] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    router.refresh();
  }

  const checkIn = useMutation({
    mutationFn: () =>
      apiSend("/attendance/check-in", { csrfToken, body: { clientId: memberId } }),
    onSuccess: refresh
  });

  const checkOut = useMutation({
    mutationFn: (attendanceId: number) =>
      apiSend(`/attendance/${attendanceId}/check-out`, { csrfToken }),
    onSuccess: refresh
  });

  const data = query.data;
  const current = data?.current ?? null;
  const rows = (data?.rows ?? []).slice(0, 10);
  const error = checkIn.error ?? checkOut.error;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Attendance</CardTitle>
        <CardDescription>Check-ins and recent visits</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {current ? (
          <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">
                Checked in {formatDateTime(current.checkin_at)}
              </p>
              <p className="text-xs text-muted-foreground">
                {current.source}
                {current.batch_name ? ` · ${current.batch_name}` : ""}
                {current.plan_name ? ` · ${current.plan_name}` : ""}
              </p>
            </div>
            {canWrite && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => checkOut.mutate(current.id)}
                disabled={checkOut.isPending}
              >
                <LogOut />
                {checkOut.isPending ? "Checking out…" : "Check out"}
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">Not checked in right now.</p>
            {canWrite && (
              <Button size="sm" onClick={() => checkIn.mutate()} disabled={checkIn.isPending}>
                <LogIn />
                {checkIn.isPending ? "Checking in…" : "Check in"}
              </Button>
            )}
          </div>
        )}

        {error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error.message}
          </p>
        )}

        {rows.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Check-in</TableHead>
                <TableHead>Check-out</TableHead>
                <TableHead className="hidden sm:table-cell">Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{formatDateTime(row.checkin_at)}</TableCell>
                  <TableCell>
                    {row.checkout_at ? (
                      formatDateTime(row.checkout_at)
                    ) : (
                      <span className="text-muted-foreground">Open</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground">
                    {row.source}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-sm text-muted-foreground">No visits recorded yet.</p>
        )}
      </CardContent>
    </Card>
  );
}
