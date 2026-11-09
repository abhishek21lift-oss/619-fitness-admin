"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AppointmentDialog } from "@/components/appointments/appointment-dialog";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  AppointmentLookups,
  AppointmentRow,
  AppointmentsResponse
} from "@/lib/types";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function shiftMonth(month: string, delta: number) {
  const [year, monthNumber] = month.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

function todayISO() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function label(value: string) {
  return value.replace("_", " ");
}

export function AppointmentsCalendar({
  month,
  date,
  initialMonthData,
  initialDayData,
  lookups
}: {
  month: string;
  date: string;
  initialMonthData: AppointmentsResponse;
  initialDayData: AppointmentsResponse;
  lookups: AppointmentLookups;
}) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "appointments:write");

  const [status, setStatus] = useState("");
  const [purpose, setPurpose] = useState("");
  const [staffId, setStaffId] = useState("");
  const [dialogFor, setDialogFor] = useState<AppointmentRow | null | undefined>(undefined);

  const monthStart = `${month}-01`;
  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const monthEnd = `${month}-${String(daysInMonth).padStart(2, "0")}`;
  const hasFilters = Boolean(status || purpose || staffId);

  const monthQuery = useQuery({
    queryKey: ["appointments", "month", month],
    queryFn: () =>
      apiGet<AppointmentsResponse>(
        `/appointments?from=${monthStart}&to=${monthEnd}`
      ),
    initialData: month === initialMonthData.from.slice(0, 7) ? initialMonthData : undefined,
    placeholderData: (previous) => previous
  });

  const dayQuery = useQuery({
    queryKey: ["appointments", "day", date, { status, purpose, staffId }],
    queryFn: () => {
      const params = new URLSearchParams({ from: date, to: date });
      if (status) params.set("status", status);
      if (purpose) params.set("purpose", purpose);
      if (staffId) params.set("staffId", staffId);
      return apiGet<AppointmentsResponse>(`/appointments?${params.toString()}`);
    },
    initialData:
      !hasFilters && date === initialDayData.from ? initialDayData : undefined,
    placeholderData: (previous) => previous
  });

  const changeStatus = useMutation({
    mutationFn: ({ id, next }: { id: number; next: string }) =>
      apiSend(`/appointments/${id}/status`, {
        csrfToken,
        body: { status: next }
      }),
    onSuccess: () => {
      toast.success("Appointment status updated");
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      router.refresh();
    }
  });

  const remove = useMutation({
    mutationFn: (id: number) =>
      apiSend(`/appointments/${id}`, { method: "DELETE", csrfToken }),
    onSuccess: () => {
      toast.success("Appointment deleted");
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      router.refresh();
    }
  });

  const monthRows = monthQuery.data?.rows ?? [];
  const counts = new Map<string, number>();
  for (const row of monthRows) {
    counts.set(row.date, (counts.get(row.date) ?? 0) + 1);
  }

  const dayRows = (dayQuery.data?.rows ?? []).filter((row) => row.date === date);
  const monthLabel = new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric"
  });
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1)
  ];

  function requestDelete(row: AppointmentRow) {
    const name = [row.first_name, row.last_name].filter(Boolean).join(" ") || "this client";
    if (window.confirm(`Delete the ${row.start_time} appointment for ${name}?`)) {
      remove.mutate(row.id);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Appointments</h1>
          <p className="text-sm text-muted-foreground">
            Day view, room bookings and client meetings for this branch.
          </p>
        </div>
        {canWrite && (
          <Button onClick={() => setDialogFor(null)}>
            <Plus />
            New appointment
          </Button>
        )}
      </div>

      {(changeStatus.error || remove.error) && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {(changeStatus.error ?? remove.error)?.message}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>{monthLabel}</CardTitle>
              <div className="flex gap-1">
                <Button variant="outline" size="icon-sm" asChild>
                  <Link
                    href={`/appointments?month=${shiftMonth(month, -1)}&date=${shiftMonth(month, -1)}-01`}
                    aria-label="Previous month"
                  >
                    <ChevronLeft />
                  </Link>
                </Button>
                <Button variant="outline" size="xs" asChild>
                  <Link href={`/appointments?month=${todayISO().slice(0, 7)}&date=${todayISO()}`}>
                    Today
                  </Link>
                </Button>
                <Button variant="outline" size="icon-sm" asChild>
                  <Link
                    href={`/appointments?month=${shiftMonth(month, 1)}&date=${shiftMonth(month, 1)}-01`}
                    aria-label="Next month"
                  >
                    <ChevronRight />
                  </Link>
                </Button>
              </div>
            </div>
            <CardDescription>Appointments per day in the selected month.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
              {weekdays.map((weekday) => (
                <div key={weekday} className="py-1">
                  {weekday}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, index) => {
                if (day === null) return <div key={`blank-${index}`} />;
                const iso = `${month}-${String(day).padStart(2, "0")}`;
                const count = counts.get(iso) ?? 0;
                const selected = iso === date;
                return (
                  <Link
                    key={iso}
                    href={`/appointments?month=${month}&date=${iso}`}
                    className={[
                      "flex min-h-14 flex-col items-center justify-center rounded-lg border text-sm transition-colors hover:bg-muted",
                      selected
                        ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                        : count > 0
                          ? "border-border bg-muted/40"
                          : "border-transparent"
                    ].join(" ")}
                    aria-label={`${formatDate(iso)}, ${count} appointment(s)`}
                  >
                    <span className="font-medium">{day}</span>
                    {count > 0 && (
                      <span
                        className={
                          selected
                            ? "text-[11px] text-primary-foreground/80"
                            : "text-[11px] text-muted-foreground"
                        }
                      >
                        {count} appt
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{formatDate(date)}</CardTitle>
            <CardDescription>
              {dayRows.length === 0
                ? "No appointments for this day."
                : `${dayRows.length} appointment${dayRows.length === 1 ? "" : "s"} ordered by start time.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="appointmentStatusFilter" className="text-xs text-muted-foreground">
                  Status
                </Label>
                <Select
                  value={status || "all"}
                  onValueChange={(value) => setStatus(value === "all" ? "" : value)}
                >
                  <SelectTrigger id="appointmentStatusFilter" aria-label="Filter by status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {lookups.statuses.map((option) => (
                      <SelectItem key={option} value={option}>
                        {label(option)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="appointmentPurposeFilter" className="text-xs text-muted-foreground">
                  Purpose
                </Label>
                <Select
                  value={purpose || "all"}
                  onValueChange={(value) => setPurpose(value === "all" ? "" : value)}
                >
                  <SelectTrigger id="appointmentPurposeFilter" aria-label="Filter by purpose">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All purposes</SelectItem>
                    {lookups.purposes.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="appointmentStaffFilter" className="text-xs text-muted-foreground">
                  Handler
                </Label>
                <Select
                  value={staffId || "all"}
                  onValueChange={(value) => setStaffId(value === "all" ? "" : value)}
                >
                  <SelectTrigger id="appointmentStaffFilter" aria-label="Filter by handler">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All staff</SelectItem>
                    {lookups.staff.map((member) => (
                      <SelectItem key={member.id} value={String(member.id)}>
                        {member.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {dayQuery.isError && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                <span>{dayQuery.error.message}</span>
                <Button variant="outline" size="sm" onClick={() => dayQuery.refetch()}>
                  Retry
                </Button>
              </div>
            )}

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead className="hidden lg:table-cell">Purpose</TableHead>
                  <TableHead className="hidden md:table-cell">Handler</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={dayQuery.isFetching ? "opacity-60 transition-opacity" : undefined}>
                {dayRows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                      No appointments match these filters.
                    </TableCell>
                  </TableRow>
                )}
                {dayRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {row.start_time}–{row.end_time}
                    </TableCell>
                    <TableCell>
                      {row.client_id ? (
                        <Link href={`/members/${row.client_id}`} className="font-medium hover:underline">
                          {[row.first_name, row.last_name].filter(Boolean).join(" ")}
                        </Link>
                      ) : (
                        <span className="font-medium">Deleted member</span>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {row.client_code ?? "—"} · {row.phone ?? "—"}
                      </p>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <p>{row.purpose}</p>
                      {row.room && (
                        <p className="text-xs text-muted-foreground">{row.room}</p>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {row.staff_name ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={row.status}
                        onValueChange={(value) => changeStatus.mutate({ id: row.id, next: value })}
                        disabled={!canWrite || changeStatus.isPending}
                      >
                        <SelectTrigger
                          size="sm"
                          className="w-32 capitalize"
                          aria-label={`Status for ${row.first_name ?? "appointment"} at ${row.start_time}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {lookups.statuses.map((option) => (
                            <SelectItem key={option} value={option}>
                              {label(option)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-right">
                      {canWrite && (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Edit appointment"
                            onClick={() => setDialogFor(row)}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Delete appointment"
                            onClick={() => requestDelete(row)}
                            disabled={remove.isPending && remove.variables === row.id}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {dialogFor !== undefined && (
        <AppointmentDialog
          key={dialogFor?.id ?? `new-${date}`}
          appointment={dialogFor ?? undefined}
          date={date}
          lookups={lookups}
          onClose={() => setDialogFor(undefined)}
        />
      )}
    </div>
  );
}
