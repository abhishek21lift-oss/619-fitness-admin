"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiSend } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { LeaveResponse, LeaveRow, StaffRow } from "@/lib/types";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function statusVariant(status: string) {
  if (status === "approved") return "default" as const;
  if (status === "rejected") return "destructive" as const;
  return "secondary" as const;
}

export function LeaveTable({
  initialData,
  staff
}: {
  initialData: LeaveResponse;
  staff: StaffRow[];
}) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "staff:write");

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    userId: "",
    fromDate: todayISO(),
    toDate: todayISO(),
    reason: ""
  });

  const query = useQuery({
    queryKey: ["staff", "leave"],
    queryFn: () => apiGet<LeaveResponse>("/staff/leave-requests"),
    initialData
  });

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["staff", "leave"] });
    router.refresh();
  }

  const create = useMutation({
    mutationFn: () =>
      apiSend("/staff/leave-requests", {
        csrfToken,
        body: {
          userId: Number(form.userId),
          fromDate: form.fromDate,
          toDate: form.toDate,
          reason: form.reason || null
        }
      }),
    onSuccess: () => {
      toast.success("Leave request created");
      setCreateOpen(false);
      refresh();
    }
  });

  const decide = useMutation({
    mutationFn: ({ row, status }: { row: LeaveRow; status: "approved" | "rejected" }) =>
      apiSend(`/staff/leave-requests/${row.id}/status`, {
        csrfToken,
        body: { status }
      }),
    onSuccess: (_result, variables) => {
      toast.success(`Leave ${variables.status}`);
      refresh();
    }
  });

  const data = query.data ?? initialData;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Leave requests</h1>
          <p className="text-sm text-muted-foreground">
            Staff leave requests and decisions for this branch.
          </p>
        </div>
        {canWrite && (
          <Button
            onClick={() => {
              setForm({
                userId: staff[0] ? String(staff[0].id) : "",
                fromDate: todayISO(),
                toDate: todayISO(),
                reason: ""
              });
              create.reset();
              setCreateOpen(true);
            }}
          >
            <Plus />
            New leave request
          </Button>
        )}
      </div>

      {query.isError && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <span>{query.error.message}</span>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Retry
          </Button>
        </div>
      )}
      {decide.error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {decide.error.message}
        </p>
      )}

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead className="hidden lg:table-cell">Reason</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                    No leave requests yet.
                  </TableCell>
                </TableRow>
              )}
              {data.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-medium">{row.name}</p>
                    <p className="text-xs text-muted-foreground capitalize">
                      {row.role.replace("_", " ")}
                    </p>
                  </TableCell>
                  <TableCell>{formatDate(row.from_date)}</TableCell>
                  <TableCell>{formatDate(row.to_date)}</TableCell>
                  <TableCell className="hidden lg:table-cell text-muted-foreground">
                    {row.reason || "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(row.status)} className="capitalize">
                      {row.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {canWrite && row.status === "pending" ? (
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Approve leave for ${row.name}`}
                          onClick={() => decide.mutate({ row, status: "approved" })}
                          disabled={decide.isPending}
                        >
                          <Check />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Reject leave for ${row.name}`}
                          onClick={() => decide.mutate({ row, status: "rejected" })}
                          disabled={decide.isPending}
                        >
                          <X />
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {row.decided_by ? "Decided" : "—"}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) create.reset();
          setCreateOpen(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New leave request</DialogTitle>
            <DialogDescription>Choose a staff member and date range.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="leaveUser">Staff</Label>
              <Select
                value={form.userId}
                onValueChange={(value) => setForm((current) => ({ ...current, userId: value }))}
              >
                <SelectTrigger id="leaveUser" aria-label="Staff">
                  <SelectValue placeholder="Choose staff" />
                </SelectTrigger>
                <SelectContent>
                  {staff.map((row) => (
                    <SelectItem key={row.id} value={String(row.id)}>
                      {row.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="leaveFrom">From</Label>
                <Input
                  id="leaveFrom"
                  type="date"
                  value={form.fromDate}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, fromDate: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="leaveTo">To</Label>
                <Input
                  id="leaveTo"
                  type="date"
                  value={form.toDate}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, toDate: event.target.value }))
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="leaveReason">Reason</Label>
              <Textarea
                id="leaveReason"
                rows={2}
                value={form.reason}
                onChange={(event) =>
                  setForm((current) => ({ ...current, reason: event.target.value }))
                }
              />
            </div>

            {create.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {create.error.message}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={create.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  create.isPending ||
                  !form.userId ||
                  !form.fromDate ||
                  !form.toDate ||
                  form.fromDate > form.toDate
                }
              >
                {create.isPending ? "Saving…" : "Create request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
