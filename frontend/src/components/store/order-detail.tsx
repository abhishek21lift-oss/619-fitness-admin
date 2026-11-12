"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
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
import { apiErrorText, apiSend } from "@/lib/api";
import { formatDateTime, formatINR } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { OrderItemJson, OrderJson } from "@/lib/types";

const ORDER_STATUSES = ["pending", "confirmed", "collected", "cancelled"] as const;
const PAYMENT_STATUSES = ["pending", "paid", "cancelled", "failed"] as const;
const PAYMENT_TYPES = ["Online", "Cash", "Card", "UPI"] as const;

function badgeVariant(value: string) {
  if (value === "cancelled" || value === "failed") return "destructive" as const;
  if (value === "pending") return "secondary" as const;
  return "default" as const;
}

export function OrderDetail({ order, items }: { order: OrderJson; items: OrderItemJson[] }) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "store:write");
  const router = useRouter();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState(order.status);
  const [paymentStatus, setPaymentStatus] = useState(order.payment_status);
  const [paymentType, setPaymentType] = useState(
    order.payment_type && PAYMENT_TYPES.includes(order.payment_type as (typeof PAYMENT_TYPES)[number])
      ? order.payment_type
      : "Cash"
  );
  const [receivedPaise, setReceivedPaise] = useState(order.received_paise);

  const save = useMutation({
    mutationFn: () =>
      apiSend<{ order: OrderJson; items: OrderItemJson[] }>(`/orders/${order.id}`, {
        method: "PATCH",
        csrfToken,
        body: { status, paymentStatus, paymentType, receivedPaise }
      }),
    onSuccess: () => {
      toast.success("Order updated");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      router.refresh();
    }
  });

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/store/orders"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
        >
          <ArrowLeft className="size-4" />
          Back to orders
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Order #{order.id}</h1>
          <Badge variant={badgeVariant(order.status)} className="capitalize">
            {order.status}
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-sm text-muted-foreground">Customer</dt>
              <dd className="font-medium">{order.client_name ?? "Walk-in"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Phone</dt>
              <dd className="font-medium">{order.phone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Store</dt>
              <dd className="font-medium">{order.store_name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Created</dt>
              <dd className="font-medium">{formatDateTime(order.created_at)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Total</dt>
              <dd className="font-medium">{formatINR(order.total_paise)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Received</dt>
              <dd className="font-medium">{formatINR(order.received_paise)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Balance</dt>
              <dd className="font-medium">{formatINR(order.balance_paise)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Payment type</dt>
              <dd className="font-medium">{order.payment_type ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Payment status</dt>
              <dd>
                <Badge variant={badgeVariant(order.payment_status)} className="capitalize">
                  {order.payment_status}
                </Badge>
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Qty</TableHead>
                <TableHead>Unit price</TableHead>
                <TableHead>Line total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-sm text-muted-foreground">
                    No items on this order.
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.product_name ?? "—"}</TableCell>
                    <TableCell>{item.qty}</TableCell>
                    <TableCell>{formatINR(item.price_paise)}</TableCell>
                    <TableCell>{formatINR(item.line_total_paise)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {canWrite && (
        <Card>
          <CardHeader>
            <CardTitle>Update order</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                save.mutate();
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="order-status">Status</Label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger id="order-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ORDER_STATUSES.map((value) => (
                        <SelectItem key={value} value={value} className="capitalize">
                          {value}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="order-payment-status">Payment status</Label>
                  <Select value={paymentStatus} onValueChange={setPaymentStatus}>
                    <SelectTrigger id="order-payment-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_STATUSES.map((value) => (
                        <SelectItem key={value} value={value} className="capitalize">
                          {value}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="order-payment-type">Payment type</Label>
                  <Select value={paymentType} onValueChange={setPaymentType}>
                    <SelectTrigger id="order-payment-type" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_TYPES.map((value) => (
                        <SelectItem key={value} value={value}>
                          {value}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="order-received">Received</Label>
                  <MoneyInput
                    id="order-received"
                    value={receivedPaise}
                    onChange={setReceivedPaise}
                  />
                </div>
              </div>
              {save.error && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {apiErrorText(save.error)}
                </p>
              )}
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save changes"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
