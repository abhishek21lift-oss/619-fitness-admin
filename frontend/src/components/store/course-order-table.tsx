"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import type { CourseOrdersResponse } from "@/lib/types";

type AppliedFilters = {
  from: string;
  to: string;
  q: string;
};

export function CourseOrderTable({ initialData }: { initialData: CourseOrdersResponse }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState<AppliedFilters>({ from: "", to: "", q: "" });

  const isInitial = applied.from === "" && applied.to === "" && applied.q === "";

  const query = useQuery({
    queryKey: ["course-orders", applied],
    queryFn: () => {
      const params = new URLSearchParams();
      if (applied.from) params.set("from", applied.from);
      if (applied.to) params.set("to", applied.to);
      if (applied.q) params.set("q", applied.q);
      const suffix = params.toString();
      return apiGet<CourseOrdersResponse>(`/store/course-orders${suffix ? `?${suffix}` : ""}`);
    },
    initialData: isInitial ? initialData : undefined,
    placeholderData: (previous) => previous
  });
  const data = query.data ?? initialData;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Course orders</h1>
        <p className="text-sm text-muted-foreground">
          Read-only register of course enrolments for this branch.
        </p>
      </div>

      {query.isError && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <span>{query.error.message}</span>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent>
            <p className="text-sm text-muted-foreground">Course orders</p>
            <p className="text-xl font-semibold">{data.summary.count}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted-foreground">Recorded value</p>
            <p className="text-xl font-semibold">{formatINR(data.summary.value_paise)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted-foreground">Free enrolments</p>
            <p className="text-xl font-semibold">{data.summary.free_count}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setApplied({ from, to, q: search.trim() });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="course-orders-from">From</Label>
              <Input
                id="course-orders-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="course-orders-to">To</Label>
              <Input
                id="course-orders-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="course-orders-search">Search</Label>
              <Input
                id="course-orders-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Member, phone or course"
                className="w-56"
                maxLength={100}
              />
            </div>
            <Button type="submit" variant="outline">
              Search
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFrom("");
                setTo("");
                setSearch("");
                setApplied({ from: "", to: "", q: "" });
              }}
            >
              Clear
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice date</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>Validity</TableHead>
                <TableHead>Sale amount</TableHead>
                <TableHead>Payment status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {data.rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">
                    No course orders in this range.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDateTime(row.joined_at)}</TableCell>
                    <TableCell className="font-medium">
                      {row.client_name ?? row.client_code}
                    </TableCell>
                    <TableCell>{row.program_name}</TableCell>
                    <TableCell>{formatDate(row.start_date)}</TableCell>
                    <TableCell>{formatDate(row.end_date)}</TableCell>
                    <TableCell>{formatINR(row.price_paise)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={row.fee_status === "free" ? "secondary" : "default"}
                        className="capitalize"
                      >
                        {row.fee_status === "free" ? "Free" : "Not collected"}
                      </Badge>
                    </TableCell>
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
