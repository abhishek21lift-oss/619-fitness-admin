"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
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
import { formatDate, formatDateTime } from "@/lib/format";
import type { WaitingListResponse } from "@/lib/types";

export function WaitingList({ initialData }: { initialData: WaitingListResponse }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Waiting list</h1>
        <p className="text-sm text-muted-foreground">
          Members waiting for a seat. Promote them from the class register when space opens.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Waiting bookings</CardTitle>
          <CardDescription>
            {initialData.rows.length === 0
              ? "Nobody is waiting for a class."
              : `${initialData.rows.length} member${initialData.rows.length === 1 ? "" : "s"} waiting.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Requested</TableHead>
                <TableHead className="text-right">Open</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {initialData.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                    The waiting list is empty.
                  </TableCell>
                </TableRow>
              )}
              {initialData.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-medium">{row.batch_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(row.date)} · {row.start_time}–{row.end_time}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">
                      {[row.first_name, row.last_name].filter(Boolean).join(" ")}
                    </p>
                    <p className="text-xs text-muted-foreground">{row.client_code}</p>
                  </TableCell>
                  <TableCell>{row.phone}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">waiting</Badge>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDateTime(row.booked_at)}
                    </p>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon-sm" asChild>
                      <Link
                        href={`/classes/bookings?session=${row.session_id}`}
                        aria-label={`Open register for ${row.batch_name}`}
                      >
                        <ExternalLink />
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
