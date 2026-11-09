"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiGet } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/format";
import type { DuesResponse } from "@/lib/types";

const pageSize = 25;

export function DuesTable({ initialData }: { initialData: DuesResponse }) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useQuery({
    queryKey: ["dues", { q: debouncedSearch, page }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (debouncedSearch) params.set("q", debouncedSearch);
      return apiGet<DuesResponse>(`/billing/dues?${params.toString()}`);
    },
    initialData: page === 1 && !debouncedSearch ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const data = query.data ?? initialData;
  const firstRow = data.total === 0 ? 0 : (data.page - 1) * data.limit + 1;
  const lastRow = Math.min(data.total, data.page * data.limit);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dues</h1>
        <p className="text-sm text-muted-foreground">Subscriptions with an outstanding balance.</p>
      </div>

      <Card size="sm">
        <CardContent>
          <p className="text-xs text-muted-foreground">Total outstanding</p>
          <p className="text-xl font-semibold tabular-nums">{formatINR(data.total_paise)}</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search member, phone, code or subscription"
              aria-label="Search dues"
              className="pl-8"
            />
          </div>

          {query.isError && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <span>{query.error.message}</span>
              <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                Retry
              </Button>
            </div>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>End date</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Written off</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                    No outstanding dues.
                  </TableCell>
                </TableRow>
              )}
              {data.rows.map((subscription) => (
                <TableRow key={subscription.id}>
                  <TableCell>
                    <Link
                      href={`/members/${subscription.client_id}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {subscription.client_name || `Member #${subscription.client_id}`}
                    </Link>
                    {subscription.client_phone && (
                      <p className="text-xs text-muted-foreground">{subscription.client_phone}</p>
                    )}
                  </TableCell>
                  <TableCell>{subscription.plan_name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(subscription.end_date)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatINR(subscription.total_amount_paise)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatINR(subscription.paid_paise)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatINR(subscription.written_off_paise ?? 0)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatINR(subscription.balance_paise)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/members/${subscription.client_id}`}>Collect</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {firstRow}–{lastRow} of {data.total}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={data.page <= 1}
              >
                <ChevronLeft />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => current + 1)}
                disabled={data.page * data.limit >= data.total}
              >
                Next
                <ChevronRight />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
