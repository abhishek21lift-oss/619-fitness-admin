"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/members/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { formatDate, formatINR } from "@/lib/format";
import { ListEmpty, ListRow, ListSection } from "@/components/ios/list-row";
import { PageHeader } from "@/components/ios/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import type { PaymentsResponse, PlanJson } from "@/lib/types";

const pageSize = 25;

const modes = ["Cash", "UPI", "Card", "Online", "Cheque", "NEFT", "RazorPay", "Google Pay", "PhonePe"];

const statuses = [
  { value: "all", label: "All statuses" },
  { value: "paid", label: "Paid" },
  { value: "pending", label: "Pending" },
  { value: "cancelled", label: "Cancelled" }
];

export function PaymentsRegister({
  initialData,
  plans
}: {
  initialData: PaymentsResponse;
  plans: PlanJson[];
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mode, setMode] = useState("");
  const [status, setStatus] = useState("");
  const [planId, setPlanId] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const filtersActive = Boolean(debouncedSearch || from || to || mode || status || planId);

  const query = useQuery({
    queryKey: ["payments", { q: debouncedSearch, from, to, mode, status, planId, page }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (debouncedSearch) params.set("q", debouncedSearch);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (mode) params.set("mode", mode);
      if (status) params.set("status", status);
      if (planId) params.set("planId", planId);
      return apiGet<PaymentsResponse>(`/payments?${params.toString()}`);
    },
    initialData: page === 1 && !filtersActive ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const data = query.data ?? initialData;
  const firstRow = data.total === 0 ? 0 : (data.page - 1) * data.limit + 1;
  const lastRow = Math.min(data.total, data.page * data.limit);

  return (
    <div className="space-y-4">
      <PageHeader title="Payments" subtitle="Receipts, collections and outstanding bills." />

      <section className="ios-group">
        <div className="grid grid-cols-2 gap-px bg-[var(--ios-separator)] md:grid-cols-4">
          {[
            { label: "Total billed", value: data.summary.total_paise },
            { label: "Collected", value: data.summary.paid_paise },
            { label: "Cancelled", value: data.summary.cancelled_paise },
            { label: "Balance", value: data.summary.balance_paise }
          ].map((metric) => (
            <div key={metric.label} className="bg-[var(--ios-surface)] px-4 py-3.5">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ios-secondary)]">
                {metric.label}
              </p>
              <p className="mt-1 truncate text-[22px] font-semibold tabular-nums tracking-[-0.02em]">
                {formatINR(metric.value)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search receipt, invoice, member or phone"
                aria-label="Search payments"
                className="ios-search w-full pl-9 text-base"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                aria-label="Paid from"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
                className="h-11 w-36 md:h-10"
              />
              <Input
                type="date"
                aria-label="Paid to"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                  setPage(1);
                }}
                className="h-11 w-36 md:h-10"
              />
              <Select
                value={mode || "all"}
                onValueChange={(value) => {
                  setMode(value === "all" ? "" : value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-11 w-36 md:h-10" aria-label="Filter by mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All modes</SelectItem>
                  {modes.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={status || "all"}
                onValueChange={(value) => {
                  setStatus(value === "all" ? "" : value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-11 w-36 md:h-10" aria-label="Filter by status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statuses.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={planId || "all"}
                onValueChange={(value) => {
                  setPlanId(value === "all" ? "" : value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-11 w-40 md:h-10" aria-label="Filter by plan">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All plans</SelectItem>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={String(plan.id)}>
                      {plan.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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

          <div className="hidden md:block">
            <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Receipt no</TableHead>
                <TableHead>Invoice no</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Receipt</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                    No payments match these filters.
                  </TableCell>
                </TableRow>
              )}
              {data.rows.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell>
                    <Link
                      href={`/billing/receipts/${payment.id}`}
                      className="font-mono text-xs underline-offset-4 hover:underline"
                    >
                      {payment.receipt_no}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {payment.invoice_no || "—"}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/members/${payment.client_id}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {payment.client_name || `Member #${payment.client_id}`}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(payment.paid_at)}</TableCell>
                  <TableCell>{payment.mode}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatINR(payment.amount_paise)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={payment.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={`/billing/receipts/${payment.id}`}
                      className="text-sm underline-offset-4 hover:underline"
                    >
                      View
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>

          <div className="md:hidden">
            <ListSection>
              {query.isPending &&
                Array.from({ length: 3 }).map((_, index) => (
                  <div key={`skeleton-${index}`} className="ios-row">
                    <Skeleton className="h-10 w-full" />
                  </div>
                ))}

              {!query.isPending && data.rows.length === 0 && (
                <ListEmpty>No payments match these filters.</ListEmpty>
              )}

              {!query.isPending &&
                data.rows.map((payment) => (
                  <ListRow
                    key={payment.id}
                    href={`/billing/receipts/${payment.id}`}
                    title={payment.client_name || `Member #${payment.client_id}`}
                    subtitle={`${payment.receipt_no} · ${formatDate(payment.paid_at)} · ${payment.mode}`}
                    trailing={
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-[15px] font-semibold tabular-nums">
                          {formatINR(payment.amount_paise)}
                        </span>
                        <StatusBadge status={payment.status} />
                      </div>
                    }
                  />
                ))}
            </ListSection>
          </div>

          <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] text-[var(--ios-secondary)] md:text-sm md:text-muted-foreground">
              Showing {firstRow}–{lastRow} of {data.total}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="lg"
                className="min-h-11 min-w-11"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={data.page <= 1}
              >
                <ChevronLeft />
                Previous
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="min-h-11 min-w-11"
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
