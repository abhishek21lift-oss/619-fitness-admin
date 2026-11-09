"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { apiGet, apiSend } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { StaffAttendanceResponse } from "@/lib/types";

const statuses = ["present", "absent", "leave", "half_day"] as const;

function badgeVariant(status: string) {
  if (status === "present") return "default" as const;
  if (status === "absent") return "destructive" as const;
  if (status === "leave") return "secondary" as const;
  return "outline" as const;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function StaffAttendanceGrid({ initialData }: { initialData: StaffAttendanceResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "attendance:write");

  const [month, setMonth] = useState(initialData.month);
  const [markOpen, setMarkOpen] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [status, setStatus] = useState<(typeof statuses)[number]>("present");
  const [selected, setSelected] = useState<number[]>([]);

  const query = useQuery({
    queryKey: ["attendance", "staff", month],
    queryFn: () =>
      apiGet<StaffAttendanceResponse>(
        `/attendance/staff${month ? `?month=${encodeURIComponent(month)}` : ""}`
      ),
    initialData: month === initialData.month ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const mark = useMutation({
    mutationFn: () =>
      apiSend<{ saved: number }>("/attendance/staff/mark", {
        csrfToken,
        body: { date, status, userIds: selected }
      }),
    onSuccess: (result) => {
      toast.success(`${result.saved} attendance record(s) saved`);
      setMarkOpen(false);
      setSelected([]);
      queryClient.invalidateQueries({ queryKey: ["attendance", "staff"] });
      router.refresh();
    }
  });

  const data = query.data ?? initialData;

  function toggle(id: number) {
    setSelected((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Staff attendance</h1>
          <p className="text-sm text-muted-foreground">
            Monthly present, absent, leave and half-day records.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="staffMonth" className="text-xs text-muted-foreground">
              Month
            </Label>
            <Input
              id="staffMonth"
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </div>
          {canWrite && (
            <Button
              onClick={() => {
                setDate(todayISO());
                setStatus("present");
                setSelected([]);
                mark.reset();
                setMarkOpen(true);
              }}
            >
              Mark attendance
            </Button>
          )}
        </div>
      </div>

      {query.isError && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <span>{query.error.message}</span>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Retry
          </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
          <CardDescription>Counts for {data.month}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Present</TableHead>
                <TableHead>Absent</TableHead>
                <TableHead>Leave</TableHead>
                <TableHead>Half day</TableHead>
                <TableHead>Records</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.summary.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="h-20 text-center text-sm text-muted-foreground">
                    No active staff in this branch.
                  </TableCell>
                </TableRow>
              )}
              {data.summary.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="capitalize text-muted-foreground">{row.role}</TableCell>
                  <TableCell>{row.present}</TableCell>
                  <TableCell>{row.absent}</TableCell>
                  <TableCell>{row.leave}</TableCell>
                  <TableCell>{row.half_day}</TableCell>
                  <TableCell>{row.records}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Daily records</CardTitle>
          <CardDescription>Newest first</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Staff</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Check-in</TableHead>
                <TableHead>Check-out</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="h-20 text-center text-sm text-muted-foreground">
                    No attendance marked for this month.
                  </TableCell>
                </TableRow>
              )}
              {data.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.date}</TableCell>
                  <TableCell>
                    <p className="font-medium">{row.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.designation || row.role}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge variant={badgeVariant(row.status)}>{row.status}</Badge>
                  </TableCell>
                  <TableCell>{row.checkin_at ? formatDateTime(row.checkin_at) : "—"}</TableCell>
                  <TableCell>{row.checkout_at ? formatDateTime(row.checkout_at) : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={markOpen} onOpenChange={setMarkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark attendance</DialogTitle>
            <DialogDescription>Choose a date, status and staff members.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              mark.mutate();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="markDate">Date</Label>
                <Input
                  id="markDate"
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="markStatus">Status</Label>
                <Select
                  value={status}
                  onValueChange={(value) => setStatus(value as (typeof statuses)[number])}
                >
                  <SelectTrigger id="markStatus" aria-label="Status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statuses.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option.replace("_", " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Staff</Label>
              <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border p-3">
                {data.users.length === 0 && (
                  <p className="text-sm text-muted-foreground">No active staff.</p>
                )}
                {data.users.map((staff) => (
                  <label key={staff.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={selected.includes(staff.id)}
                      onChange={() => toggle(staff.id)}
                    />
                    {staff.name}
                    <span className="text-xs text-muted-foreground">{staff.role}</span>
                  </label>
                ))}
              </div>
            </div>

            {mark.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {mark.error.message}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setMarkOpen(false)}
                disabled={mark.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mark.isPending || selected.length === 0 || !date}>
                {mark.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
