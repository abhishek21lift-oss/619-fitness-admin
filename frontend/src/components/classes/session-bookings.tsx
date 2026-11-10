"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Ticket } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { addDaysISO, formatDate, formatDateTime, todayISO } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  BookingRow,
  ClassSessionRow,
  ClassSessionsResponse,
  MembersResponse,
  SessionBookingsResponse
} from "@/lib/types";

const statuses = ["booked", "attended", "no_show", "cancelled", "waiting"];

function statusLabel(status: string) {
  return status.replace("_", " ");
}

function statusVariant(status: string) {
  if (status === "cancelled" || status === "no_show") return "destructive" as const;
  if (status === "waiting") return "secondary" as const;
  return "outline" as const;
}

export function SessionBookings({
  initialSessions,
  initialSessionId
}: {
  initialSessions: ClassSessionsResponse;
  initialSessionId?: number;
}) {
  const { user, csrfToken } = useSession();
  const queryClient = useQueryClient();
  const canWrite = can(user, "classes:write");

  const defaults = { from: addDaysISO(todayISO(), -7), to: todayISO() };
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [selectedOverride, setSelectedOverride] = useState<number | null>(
    initialSessionId ?? null
  );
  const [search, setSearch] = useState("");

  const sessionsQuery = useQuery({
    queryKey: ["class-sessions", from, to],
    queryFn: () =>
      apiGet<ClassSessionsResponse>(`/class-sessions?from=${from}&to=${to}`),
    initialData:
      from === defaults.from && to === defaults.to ? initialSessions : undefined,
    placeholderData: (previous) => previous
  });

  const rows = sessionsQuery.data?.rows ?? [];
  const selected: ClassSessionRow | null =
    rows.find((row) => row.id === selectedOverride) ?? rows[0] ?? null;
  const sessionId = selected?.id ?? null;

  const detailQuery = useQuery({
    queryKey: ["class-session", sessionId],
    queryFn: () => apiGet<SessionBookingsResponse>(`/class-sessions/${sessionId}`),
    enabled: sessionId !== null
  });

  const term = search.trim();
  const searchQuery = useQuery({
    queryKey: ["members", term],
    queryFn: () =>
      apiGet<MembersResponse>(
        `/members?q=${encodeURIComponent(term)}&status=active&limit=20`
      ),
    enabled: canWrite && term.length >= 2
  });

  const book = useMutation({
    mutationFn: (clientId: number) =>
      apiSend<{ booking: BookingRow }>(`/class-sessions/${sessionId}/bookings`, {
        csrfToken,
        body: { clientId }
      }),
    onSuccess: (result) => {
      toast.success(
        result.booking.status === "waiting"
          ? "Class is full — member added to the waiting list"
          : "Member booked into the class"
      );
      setSearch("");
      queryClient.invalidateQueries({ queryKey: ["class-session", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["class-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["bookings", "waiting"] });
    }
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      apiSend(`/bookings/${id}/status`, { csrfToken, body: { status } }),
    onSuccess: () => {
      toast.success("Booking status updated");
      queryClient.invalidateQueries({ queryKey: ["class-session", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["class-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["bookings", "waiting"] });
    }
  });

  const detail = detailQuery.data;
  const bookings = detail?.bookings ?? [];
  const count = detail?.session ?? selected;
  const error = sessionsQuery.error ?? detailQuery.error ?? book.error ?? setStatus.error;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Class bookings</h1>
        <p className="text-sm text-muted-foreground">
          Book members into scheduled classes and update the register.
        </p>
      </div>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error.message}
        </p>
      )}

      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="bookingsFrom">From</Label>
            <Input
              id="bookingsFrom"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="bookingsTo">To</Label>
            <Input
              id="bookingsTo"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="bookingsSession">Class session</Label>
            <Select
              value={sessionId ? String(sessionId) : undefined}
              onValueChange={(value) => setSelectedOverride(Number(value))}
              disabled={rows.length === 0}
            >
              <SelectTrigger id="bookingsSession" aria-label="Class session">
                <SelectValue placeholder="No sessions in this range" />
              </SelectTrigger>
              <SelectContent>
                {rows.map((row) => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    {formatDate(row.date)} · {row.start_time} · {row.batch_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {from > to && (
        <p className="text-sm text-destructive">The from date must be on or before the to date.</p>
      )}

      {selected && count && (
        <Card>
          <CardHeader>
            <CardTitle>{selected.batch_name}</CardTitle>
            <CardDescription>
              {formatDate(selected.date)} · {selected.start_time}–{selected.end_time} ·{" "}
              {selected.trainer_name ?? "No trainer"} · {selected.room || "No room"}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <p className="text-muted-foreground">Capacity</p>
              <p className="font-medium">{selected.capacity === 0 ? "Unlimited" : selected.capacity}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Booked</p>
              <p className="font-medium">{count.booked}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Waiting</p>
              <p className="font-medium">{count.waiting}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Status</p>
              <p className="font-medium capitalize">{selected.status}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {canWrite && sessionId && (
        <Card>
          <CardHeader>
            <CardTitle>Add a booking</CardTitle>
            <CardDescription>
              Search active members by name, code or phone. Full classes move to the waiting list.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search members"
                className="pl-8"
                aria-label="Search members to book"
              />
            </div>
            {term.length >= 2 && (
              <div className="max-h-64 divide-y rounded-lg border">
                {searchQuery.isLoading && (
                  <p className="p-3 text-sm text-muted-foreground">Searching…</p>
                )}
                {!searchQuery.isLoading && (searchQuery.data?.rows.length ?? 0) === 0 && (
                  <p className="p-3 text-sm text-muted-foreground">
                    No active members match this search.
                  </p>
                )}
                {searchQuery.data?.rows.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {[member.first_name, member.last_name].filter(Boolean).join(" ")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {member.code} · {member.phone}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => book.mutate(member.id)}
                      disabled={book.isPending}
                    >
                      <Ticket />
                      Book
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Register</CardTitle>
          <CardDescription>
            {bookings.length === 0
              ? "No bookings for this class yet."
              : `${bookings.length} booking${bookings.length === 1 ? "" : "s"} for this class.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Booked at</TableHead>
                {canWrite && <TableHead className="text-right">Update</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody className={detailQuery.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {bookings.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 5 : 4}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No bookings yet.
                  </TableCell>
                </TableRow>
              )}
              {bookings.map((booking) => (
                <TableRow key={booking.id}>
                  <TableCell>
                    <p className="font-medium">
                      {[booking.first_name, booking.last_name].filter(Boolean).join(" ")}
                    </p>
                    <p className="text-xs text-muted-foreground">{booking.client_code}</p>
                  </TableCell>
                  <TableCell>{booking.phone}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(booking.status)} className="capitalize">
                      {statusLabel(booking.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(booking.booked_at)}
                  </TableCell>
                  {canWrite && (
                    <TableCell className="text-right">
                      <Select
                        value={booking.status}
                        onValueChange={(status) =>
                          setStatus.mutate({ id: booking.id, status })
                        }
                        disabled={setStatus.isPending}
                      >
                        <SelectTrigger
                          size="sm"
                          className="ml-auto w-32 capitalize"
                          aria-label={`Status for ${booking.first_name}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {statuses.map((status) => (
                            <SelectItem key={status} value={status} className="capitalize">
                              {statusLabel(status)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
