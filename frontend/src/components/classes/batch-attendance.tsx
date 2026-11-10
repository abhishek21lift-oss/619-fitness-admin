"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiGet } from "@/lib/api";
import { addDaysISO, todayISO } from "@/lib/format";
import type { BatchAttendanceResponse } from "@/lib/types";

export function BatchAttendance({ initialData }: { initialData: BatchAttendanceResponse }) {
  const defaults = { from: addDaysISO(todayISO(), -29), to: todayISO() };
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);

  const query = useQuery({
    queryKey: ["batches", "attendance", from, to],
    queryFn: () =>
      apiGet<BatchAttendanceResponse>(`/batches/attendance?from=${from}&to=${to}`),
    initialData: from === defaults.from && to === defaults.to ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const rows = query.data?.rows ?? [];
  const checkins = rows.reduce((sum, row) => sum + row.checkins, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Batch attendance</h1>
        <p className="text-sm text-muted-foreground">
          Check-ins and unique visitors per batch for the selected range.
        </p>
      </div>

      {query.error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {query.error.message}
        </p>
      )}

      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="batchAttendanceFrom">From</Label>
            <Input
              id="batchAttendanceFrom"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="batchAttendanceTo">To</Label>
            <Input
              id="batchAttendanceTo"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {from > to && (
        <p className="text-sm text-destructive">The from date must be on or before the to date.</p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Batches</CardTitle>
          <CardDescription>
            {rows.length === 0
              ? "No batches yet."
              : `${checkins} check-in${checkins === 1 ? "" : "s"} across ${rows.length} batch${rows.length === 1 ? "" : "es"}.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch</TableHead>
                <TableHead>Members</TableHead>
                <TableHead>Check-ins</TableHead>
                <TableHead>Unique visitors</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-sm text-muted-foreground">
                    No batches to show.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.batch_id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell>{row.members}</TableCell>
                  <TableCell>{row.checkins}</TableCell>
                  <TableCell>{row.unique_visitors}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
