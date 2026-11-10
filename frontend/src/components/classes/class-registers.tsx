"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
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
import { apiGet } from "@/lib/api";
import { addDaysISO, formatDate, todayISO } from "@/lib/format";
import type { ClassSessionsResponse } from "@/lib/types";

export function ClassRegisters({ initialData }: { initialData: ClassSessionsResponse }) {
  const defaults = { from: addDaysISO(todayISO(), -7), to: todayISO() };
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [status, setStatus] = useState("all");

  const query = useQuery({
    queryKey: ["class-sessions", "registers", from, to, status],
    queryFn: () =>
      apiGet<ClassSessionsResponse>(
        `/class-sessions?from=${from}&to=${to}${status === "all" ? "" : `&status=${status}`}`
      ),
    initialData:
      from === defaults.from && to === defaults.to && status === "all"
        ? initialData
        : undefined,
    placeholderData: (previous) => previous
  });

  const rows = query.data?.rows ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Registers</h1>
        <p className="text-sm text-muted-foreground">
          Attendance counts for every scheduled class.
        </p>
      </div>

      {query.error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {query.error.message}
        </p>
      )}

      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="registerFrom">From</Label>
            <Input
              id="registerFrom"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="registerTo">To</Label>
            <Input
              id="registerTo"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="registerStatus">Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger id="registerStatus" aria-label="Session status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="scheduled">Scheduled</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="deleted">Deleted</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {from > to && (
        <p className="text-sm text-destructive">The from date must be on or before the to date.</p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Sessions</CardTitle>
          <CardDescription>
            {rows.length === 0
              ? "No sessions match these filters."
              : `${rows.length} session${rows.length === 1 ? "" : "s"} in this range.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Batch</TableHead>
                <TableHead className="hidden md:table-cell">Trainer</TableHead>
                <TableHead>Attended</TableHead>
                <TableHead>No-show</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Register</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                    Nothing to show.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(row.date)}</TableCell>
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
                  <TableCell>{row.attended}</TableCell>
                  <TableCell>{row.no_show}</TableCell>
                  <TableCell>
                    <Badge variant={row.status === "cancelled" ? "destructive" : "outline"}>
                      {row.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/classes/bookings?session=${row.id}`}>
                        <ExternalLink />
                        Open
                      </Link>
                    </Button>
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
