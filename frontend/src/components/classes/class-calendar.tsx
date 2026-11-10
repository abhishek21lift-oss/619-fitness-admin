"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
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
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  BatchRow,
  ClassSessionRow,
  ClassSessionsResponse,
  LookupUser
} from "@/lib/types";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const statuses = ["scheduled", "completed", "cancelled", "deleted"];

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

type SessionForm = {
  batchId: string;
  date: string;
  startTime: string;
  endTime: string;
  capacity: string;
  room: string;
  trainerId: string;
};

export function ClassCalendar({
  month,
  date,
  initialSessions,
  batches,
  trainers
}: {
  month: string;
  date: string;
  initialSessions: ClassSessionsResponse;
  batches: BatchRow[];
  trainers: LookupUser[];
}) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "classes:write");

  const [scheduleDate, setScheduleDate] = useState<string | null>(null);
  const [form, setForm] = useState<SessionForm>({
    batchId: "",
    date,
    startTime: "18:00",
    endTime: "19:00",
    capacity: "0",
    room: "",
    trainerId: ""
  });

  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(daysInMonth).padStart(2, "0")}`;

  const query = useQuery({
    queryKey: ["class-sessions", month],
    queryFn: () =>
      apiGet<ClassSessionsResponse>(
        `/class-sessions?from=${monthStart}&to=${monthEnd}`
      ),
    initialData: month === initialSessions.from.slice(0, 7) ? initialSessions : undefined,
    placeholderData: (previous) => previous
  });

  const rows = query.data?.rows ?? [];

  const create = useMutation({
    mutationFn: () =>
      apiSend("/class-sessions", {
        csrfToken,
        body: {
          batchId: Number(form.batchId),
          date: form.date,
          startTime: form.startTime || undefined,
          endTime: form.endTime || undefined,
          capacity: form.capacity === "" ? undefined : Number(form.capacity),
          room: form.room.trim() || null,
          trainerId: form.trainerId ? Number(form.trainerId) : null
        }
      }),
    onSuccess: () => {
      toast.success("Class scheduled");
      setScheduleDate(null);
      queryClient.invalidateQueries({ queryKey: ["class-sessions"] });
      router.refresh();
    }
  });
  const changeStatus = useMutation({
    mutationFn: ({ id, next }: { id: number; next: string }) =>
      apiSend(`/class-sessions/${id}/status`, { csrfToken, body: { status: next } }),
    onSuccess: () => {
      toast.success("Class status updated");
      queryClient.invalidateQueries({ queryKey: ["class-sessions"] });
      router.refresh();
    }
  });

  const byDate = new Map<string, ClassSessionRow[]>();
  for (const row of rows) {
    byDate.set(row.date, [...(byDate.get(row.date) ?? []), row]);
  }

  const monthLabel = new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric"
  });
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1)
  ];
  const dayRows = rows.filter((row) => row.date === date);

  function openSchedule(day: string) {
    const first = batches[0];
    setForm({
      batchId: first ? String(first.id) : "",
      date: day,
      startTime: first?.slots[0]?.start_time ?? "18:00",
      endTime: first?.slots[0]?.end_time ?? "19:00",
      capacity: String(first?.capacity ?? 0),
      room: first?.room ?? "",
      trainerId: first?.trainer_id ? String(first.trainer_id) : ""
    });
    create.reset();
    setScheduleDate(day);
  }

  function selectBatch(batchId: string) {
    const batch = batches.find((entry) => String(entry.id) === batchId);
    setForm((current) => ({
      ...current,
      batchId,
      startTime: batch?.slots[0]?.start_time ?? current.startTime,
      endTime: batch?.slots[0]?.end_time ?? current.endTime,
      capacity: String(batch?.capacity ?? 0),
      room: batch?.room ?? "",
      trainerId: batch?.trainer_id ? String(batch.trainer_id) : ""
    }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Class calendar</h1>
          <p className="text-sm text-muted-foreground">
            Scheduled sessions, trainers and seat usage for the month.
          </p>
        </div>
        {canWrite && (
          <Button onClick={() => openSchedule(date)} disabled={batches.length === 0}>
            <Plus />
            Schedule class
          </Button>
        )}
      </div>

      {canWrite && batches.length === 0 && (
        <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Create an active batch before scheduling classes.
        </p>
      )}
      {(query.error || create.error || changeStatus.error) && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {(query.error ?? create.error ?? changeStatus.error)?.message}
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
                    href={`/classes/calendar?month=${shiftMonth(month, -1)}&date=${shiftMonth(month, -1)}-01`}
                    aria-label="Previous month"
                  >
                    <ChevronLeft />
                  </Link>
                </Button>
                <Button variant="outline" size="xs" asChild>
                  <Link href={`/classes/calendar?month=${todayISO().slice(0, 7)}&date=${todayISO()}`}>
                    Today
                  </Link>
                </Button>
                <Button variant="outline" size="icon-sm" asChild>
                  <Link
                    href={`/classes/calendar?month=${shiftMonth(month, 1)}&date=${shiftMonth(month, 1)}-01`}
                    aria-label="Next month"
                  >
                    <ChevronRight />
                  </Link>
                </Button>
              </div>
            </div>
            <CardDescription>Click a day to see or schedule its classes.</CardDescription>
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
                const sessions = byDate.get(iso) ?? [];
                const selected = iso === date;
                return (
                  <Link
                    key={iso}
                    href={`/classes/calendar?month=${month}&date=${iso}`}
                    className={[
                      "flex min-h-16 flex-col gap-0.5 rounded-lg border p-1 text-xs transition-colors hover:bg-muted",
                      selected
                        ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                        : sessions.length > 0
                          ? "border-border bg-muted/40"
                          : "border-transparent"
                    ].join(" ")}
                    aria-label={`${formatDate(iso)}, ${sessions.length} class(es)`}
                  >
                    <span className="font-medium">{day}</span>
                    {sessions.slice(0, 2).map((session) => (
                      <span
                        key={session.id}
                        className={
                          selected
                            ? "truncate text-[10px] text-primary-foreground/80"
                            : "truncate text-[10px] text-muted-foreground"
                        }
                      >
                        {session.start_time} {session.batch_name}
                      </span>
                    ))}
                    {sessions.length > 2 && (
                      <span
                        className={
                          selected
                            ? "text-[10px] text-primary-foreground/80"
                            : "text-[10px] text-muted-foreground"
                        }
                      >
                        +{sessions.length - 2} more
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
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle>{formatDate(date)}</CardTitle>
                <CardDescription>
                  {dayRows.length === 0
                    ? "No classes scheduled."
                    : `${dayRows.length} class${dayRows.length === 1 ? "" : "es"} ordered by start time.`}
                </CardDescription>
              </div>
              {canWrite && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openSchedule(date)}
                  disabled={batches.length === 0}
                >
                  <Plus />
                  Schedule
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead className="hidden md:table-cell">Trainer</TableHead>
                  <TableHead>Seats</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
                {dayRows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                      Nothing scheduled for this day.
                    </TableCell>
                  </TableRow>
                )}
                {dayRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {row.start_time}–{row.end_time}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{row.batch_name}</p>
                      <p className="text-xs text-muted-foreground">{row.room || "No room"}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {row.trainer_name ?? "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {row.booked} booked
                      {row.waiting > 0 ? ` · ${row.waiting} waiting` : ""}
                      <span className="text-muted-foreground">
                        {" / "}
                        {row.capacity === 0 ? "∞" : row.capacity}
                      </span>
                    </TableCell>
                    <TableCell>
                      {canWrite ? (
                        <Select
                          value={row.status}
                          onValueChange={(value) =>
                            changeStatus.mutate({ id: row.id, next: value })
                          }
                          disabled={changeStatus.isPending}
                        >
                          <SelectTrigger
                            size="sm"
                            className="w-32 capitalize"
                            aria-label={`Status for ${row.batch_name} at ${row.start_time}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {statuses.map((status) => (
                              <SelectItem key={status} value={status}>
                                {status}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-sm capitalize">{row.status}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={scheduleDate !== null}
        onOpenChange={(open) => {
          if (!open) setScheduleDate(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Schedule class</DialogTitle>
            <DialogDescription>
              Times default from the batch slot; change them for a one-off session.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="sessionBatch">Batch</Label>
              <Select value={form.batchId} onValueChange={selectBatch}>
                <SelectTrigger id="sessionBatch" aria-label="Batch">
                  <SelectValue placeholder="Choose batch" />
                </SelectTrigger>
                <SelectContent>
                  {batches.map((batch) => (
                    <SelectItem key={batch.id} value={String(batch.id)}>
                      {batch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="sessionDate">Date</Label>
                <Input
                  id="sessionDate"
                  type="date"
                  value={form.date}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, date: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sessionCapacity">Capacity</Label>
                <Input
                  id="sessionCapacity"
                  type="number"
                  min={0}
                  value={form.capacity}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, capacity: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sessionStart">Start time</Label>
                <Input
                  id="sessionStart"
                  type="time"
                  value={form.startTime}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, startTime: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sessionEnd">End time</Label>
                <Input
                  id="sessionEnd"
                  type="time"
                  value={form.endTime}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, endTime: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sessionRoom">Room</Label>
                <Input
                  id="sessionRoom"
                  value={form.room}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, room: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sessionTrainer">Trainer</Label>
                <Select
                  value={form.trainerId || "none"}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      trainerId: value === "none" ? "" : value
                    }))
                  }
                >
                  <SelectTrigger id="sessionTrainer" aria-label="Trainer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No trainer</SelectItem>
                    {trainers.map((trainer) => (
                      <SelectItem key={trainer.id} value={String(trainer.id)}>
                        {trainer.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {form.endTime <= form.startTime && (
              <p className="text-sm text-destructive">End time must be after the start time.</p>
            )}
            {create.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {create.error.message}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setScheduleDate(null)}
                disabled={create.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  create.isPending ||
                  !form.batchId ||
                  !form.date ||
                  form.endTime <= form.startTime
                }
              >
                {create.isPending ? "Scheduling…" : "Schedule class"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
