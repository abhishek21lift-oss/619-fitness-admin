"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatDateTime, formatINR } from "@/lib/format";
import type { OrderListResponse } from "@/lib/types";

const ORDER_STATUSES = ["pending", "confirmed", "collected", "cancelled"] as const;
const PAYMENT_STATUSES = ["pending", "paid", "cancelled", "failed"] as const;

type AppliedFilters = {
  from: string;
  to: string;
  status: string;
  paymentStatus: string;
  q: string;
};

function badgeVariant(value: string) {
  if (value === "cancelled" || value === "failed") return "destructive" as const;
  if (value === "pending") return "secondary" as const;
  return "default" as const;
}

export function OrderTable({
  initialData,
  initialFrom,
  initialTo
}: {
  initialData: OrderListResponse;
  initialFrom: string;
  initialTo: string;
}) {
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [status, setStatus] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState<AppliedFilters>({
    from: initialFrom,
    to: initialTo,
    status: "all",
    paymentStatus: "all",
    q: ""
  });

  const isInitial =
    page === 1 &&
    applied.from === initialFrom &&
    applied.to === initialTo &&
    applied.status === "all" &&
    applied.paymentStatus === "all" &&
    applied.q === "";

  const query = useQuery({
    queryKey: ["orders", page, applied],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: "25",
        from: applied.from,
        to: applied.to
      });
      if (applied.status !== "all") params.set("status", applied.status);
      if (applied.paymentStatus !== "all") params.set("paymentStatus", applied.paymentStatus);
      if (applied.q) params.set("q", applied.q);
      return apiGet<OrderListResponse>(`/orders?${params.toString()}`);
    },
    initialData: isInitial ? initialData : undefined,
    placeholderData: (previous) => previous
  });
  const data = query.data ?? initialData;
  const totalPages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
        <p className="text-sm text-muted-foreground">Store orders for this branch.</p>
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
            <p className="text-sm text-muted-foreground">Total</p>
            <p className="text-xl font-semibold">{formatINR(data.totals.total_paise)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted-foreground">Received</p>
            <p className="text-xl font-semibold">{formatINR(data.totals.received_paise)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted-foreground">Balance</p>
            <p className="text-xl font-semibold">{formatINR(data.totals.balance_paise)}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setApplied({ from, to, status, paymentStatus, q: search.trim() });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="orders-from">From</Label>
              <Input
                id="orders-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="orders-to">To</Label>
              <Input
                id="orders-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="orders-status">Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="orders-status" className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {ORDER_STATUSES.map((value) => (
                    <SelectItem key={value} value={value} className="capitalize">
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="orders-payment-status">Payment status</Label>
              <Select value={paymentStatus} onValueChange={setPaymentStatus}>
                <SelectTrigger id="orders-payment-status" className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {PAYMENT_STATUSES.map((value) => (
                    <SelectItem key={value} value={value} className="capitalize">
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="orders-search">Search</Label>
              <Input
                id="orders-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Customer, phone or order #"
                className="w-56"
                maxLength={100}
              />
            </div>
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Store</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Received</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {data.rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-24 text-center text-sm text-muted-foreground">
                    No orders in this range.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">#{row.id}</TableCell>
                    <TableCell>{formatDateTime(row.created_at)}</TableCell>
                    <TableCell>{row.client_name ?? "Walk-in"}</TableCell>
                    <TableCell>{row.store_name ?? "—"}</TableCell>
                    <TableCell>{row.item_count}</TableCell>
                    <TableCell>{formatINR(row.total_paise)}</TableCell>
                    <TableCell>{formatINR(row.received_paise)}</TableCell>
                    <TableCell>{formatINR(row.balance_paise)}</TableCell>
                    <TableCell>
                      <Badge variant={badgeVariant(row.payment_status)} className="capitalize">
                        {row.payment_status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={badgeVariant(row.status)} className="capitalize">
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/store/orders/${row.id}`}>View</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {data.total} order{data.total === 1 ? "" : "s"}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <span>
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
