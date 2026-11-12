"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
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
import type { SmsRechargeJson } from "@/lib/types";

export function SmsRechargeManager({
  initialRecharges,
  credits,
  used,
  balance
}: {
  initialRecharges: SmsRechargeJson[];
  credits: number;
  used: number;
  balance: number;
}) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const canWrite = can(user, "sms:write");
  const [recharges, setRecharges] = useState(initialRecharges);
  const [summary, setSummary] = useState({ credits, used, balance });
  const [creditCount, setCreditCount] = useState(1);
  const [amountPaise, setAmountPaise] = useState(0);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recharge = useMutation({
    mutationFn: () =>
      apiSend<SmsRechargeJson>("/messaging/sms/recharges", {
        method: "POST",
        csrfToken,
        body: { credits: creditCount, amountPaise, reference }
      }),
    onSuccess: (created) => {
      toast.success(`${created.credits} SMS credits recorded locally`);
      setRecharges((current) => [created, ...current]);
      setSummary((current) => ({
        ...current,
        credits: current.credits + created.credits,
        balance: current.balance + created.credits
      }));
      setCreditCount(1);
      setAmountPaise(0);
      setReference("");
      setError(null);
      router.refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">SMS recharges</h1>
        <p className="text-sm text-muted-foreground">
          Credits are recorded locally in the outbox ledger. No SMS provider is connected.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Credits purchased</CardDescription>
            <CardTitle className="text-2xl">{summary.credits}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>SMS used</CardDescription>
            <CardTitle className="text-2xl">{summary.used}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Balance</CardDescription>
            <CardTitle className="text-2xl">{summary.balance}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>Record a recharge</CardTitle>
            <CardDescription>
              Adds credits to this branch. Nothing is sent to a provider.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-3 sm:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                recharge.mutate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="recharge-credits">Credits</Label>
                <Input
                  id="recharge-credits"
                  type="number"
                  min={1}
                  max={1_000_000}
                  value={creditCount}
                  onChange={(event) => setCreditCount(Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="recharge-amount">Amount (₹)</Label>
                <MoneyInput
                  id="recharge-amount"
                  value={amountPaise}
                  onChange={setAmountPaise}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="recharge-reference">Reference</Label>
                <Input
                  id="recharge-reference"
                  maxLength={100}
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                />
              </div>
              <div className="sm:col-span-4">
                <Button type="submit" disabled={recharge.isPending || creditCount < 1}>
                  {recharge.isPending ? "Recording…" : "Record recharge"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Recharge history</CardTitle>
          <CardDescription>Newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Credits</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Reference</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recharges.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-muted-foreground">
                    No recharges recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                recharges.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDateTime(row.created_at)}</TableCell>
                    <TableCell>{row.credits}</TableCell>
                    <TableCell>{formatINR(row.amount_paise)}</TableCell>
                    <TableCell>{row.reference ?? "—"}</TableCell>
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
