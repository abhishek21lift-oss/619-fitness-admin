"use client";

import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { apiDownload, apiGet } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { FacilityFeedbackResponse } from "@/lib/types";

export function FeedbackPanel({ initialData }: { initialData: FacilityFeedbackResponse }) {
  const [from, setFrom] = useState(initialData.from);
  const [to, setTo] = useState(initialData.to);

  const query = useQuery({
    queryKey: ["facility-feedback", from, to],
    queryFn: () =>
      apiGet<FacilityFeedbackResponse>(
        `/facility/feedback?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      ),
    initialData,
    placeholderData: (previous) => previous
  });
  const data = query.data ?? initialData;

  async function download() {
    try {
      await apiDownload(
        `/facility/feedback/csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        "feedback.csv"
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The CSV could not be downloaded.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Feedback</h1>
          <p className="text-sm text-muted-foreground">
            General member feedback for the selected Kolkata date range.
          </p>
        </div>
        <Button variant="outline" onClick={download}>
          <Download />
          Download CSV
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Date range</CardTitle>
          <CardDescription>Defaults to the last 90 days.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="facility-feedback-from">From</Label>
              <Input
                id="facility-feedback-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="facility-feedback-to">To</Label>
              <Input
                id="facility-feedback-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>Feedback</CardDescription>
            <CardTitle className="text-2xl">{data.summary.count}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Average rating</CardDescription>
            <CardTitle className="text-2xl">{data.summary.average ?? "—"}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Responses</CardTitle>
          <CardDescription>
            {data.total} response{data.total === 1 ? "" : "s"} in this range.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Feedback</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                    No feedback in this range.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      {[row.first_name, row.last_name].filter(Boolean).join(" ") ||
                        row.client_code ||
                        "—"}
                    </TableCell>
                    <TableCell>{row.email ?? "—"}</TableCell>
                    <TableCell>{row.rating ?? "—"}</TableCell>
                    <TableCell className="max-w-md">{row.body ?? "—"}</TableCell>
                    <TableCell>{formatDateTime(row.created_at)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
