"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { formatDate, formatINR } from "@/lib/format";
import type { ReceiptResponse } from "@/lib/types";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium tabular-nums">{value}</span>
    </div>
  );
}

export function ReceiptPrint({ receipt }: { receipt: ReceiptResponse }) {
  const { payment, subscription, client, branch, payments, balance_paise } = receipt;
  const name = [client.first_name, client.last_name].filter(Boolean).join(" ");
  const address = [branch.address1, branch.address2, branch.city, branch.state, branch.pincode]
    .filter(Boolean)
    .join(", ");
  const selling = subscription?.selling_price_paise ?? payment.total_paise;
  const discount = subscription?.discount_paise ?? payment.discount_paise;
  const coupon = subscription?.coupon_discount_paise ?? 0;
  const cgst = subscription?.cgst_paise ?? payment.cgst_paise;
  const sgst = subscription?.sgst_paise ?? payment.sgst_paise;
  const total = subscription?.total_amount_paise ?? payment.total_paise;
  const paid = subscription?.paid_paise ?? payment.amount_paise;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/members/${client.id}`}>
            <ArrowLeft />
            Back to member
          </Link>
        </Button>
        <Button onClick={() => window.print()}>
          <Printer />
          Print
        </Button>
      </div>

      <Card className="mx-auto max-w-3xl print:max-w-none print:border-0 print:shadow-none">
        <CardContent className="space-y-6 p-8 print:p-0">
          <div className="flex flex-wrap items-start justify-between gap-6 border-b pb-6">
            <div className="space-y-1">
              <Image
                src="/brand/brand-logo.png"
                alt="619 Fitness Studio"
                width={945}
                height={598}
                className="mb-2 h-12 w-auto"
              />
              <h1 className="text-xl font-semibold tracking-tight">{branch.name}</h1>
              {address && <p className="max-w-xs text-sm text-muted-foreground">{address}</p>}
              <p className="text-sm text-muted-foreground">
                {[branch.phone, branch.email].filter(Boolean).join(" · ")}
              </p>
              {branch.gst_no && (
                <p className="text-sm text-muted-foreground">GSTIN: {branch.gst_no}</p>
              )}
            </div>
            <div className="space-y-1 text-right">
              <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Receipt
              </p>
              <p className="font-mono text-lg font-semibold">{payment.receipt_no}</p>
              {payment.invoice_no && (
                <p className="font-mono text-xs text-muted-foreground">
                  Invoice {payment.invoice_no}
                </p>
              )}
              <p className="text-sm text-muted-foreground">{formatDate(payment.paid_at)}</p>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {payment.status}
              </p>
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Billed to
              </p>
              <p className="mt-1 font-medium">{name}</p>
              <p className="font-mono text-xs text-muted-foreground">{client.code}</p>
              <p className="text-sm text-muted-foreground">{client.phone}</p>
              {client.email && <p className="text-sm text-muted-foreground">{client.email}</p>}
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Membership
              </p>
              <p className="mt-1 font-medium">{subscription?.plan_name || "Services"}</p>
              {subscription && (
                <p className="text-sm text-muted-foreground">
                  {formatDate(subscription.start_date)} – {formatDate(subscription.end_date)}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>{subscription?.plan_name || "Plan"}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(selling)}</TableCell>
                </TableRow>
                {discount > 0 && (
                  <TableRow>
                    <TableCell>Discount</TableCell>
                    <TableCell className="text-right tabular-nums">−{formatINR(discount)}</TableCell>
                  </TableRow>
                )}
                {coupon > 0 && (
                  <TableRow>
                    <TableCell>
                      Coupon{subscription?.coupon_code ? ` (${subscription.coupon_code})` : ""}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">−{formatINR(coupon)}</TableCell>
                  </TableRow>
                )}
                <TableRow>
                  <TableCell>CGST</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(cgst)}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>SGST</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(sgst)}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">Bill total</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatINR(total)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div className="ml-auto max-w-xs space-y-1">
            <Row label="Paid across receipts" value={formatINR(paid)} />
            <div className="flex justify-between gap-6 border-t pt-1 text-sm">
              <span className="font-medium">Balance</span>
              <span className="text-right font-semibold tabular-nums">
                {formatINR(balance_paise)}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Payment history
            </p>
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Receipt</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs">{row.receipt_no}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(row.paid_at)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{row.mode}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatINR(row.amount_paise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {payment.notes && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Notes
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{payment.notes}</p>
            </div>
          )}

          {subscription?.terms && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Terms
              </p>
              <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                {subscription.terms}
              </p>
            </div>
          )}

          <p className="border-t pt-4 text-center text-xs text-muted-foreground">
            This is a computer generated receipt.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
