"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { apiGet, apiSend } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { PayrollResponse, PayrollRow, PayrollSummary } from "@/lib/types";

type Draft = { incentivesPaise: number; deductionsPaise: number };

export function PayrollTable({ initialData }: { initialData: PayrollResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "payroll:write");

  const [month, setMonth] = useState(initialData.month);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});

  const query = useQuery({
    queryKey: ["payroll", month],
    queryFn: () => apiGet<PayrollResponse>(`/payroll?month=${encodeURIComponent(month)}`),
    initialData: month === initialData.month ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const generate = useMutation({
    mutationFn: () =>
      apiSend<PayrollResponse>("/payroll/generate", { csrfToken, body: { month } }),
    onSuccess: (data) => {
      queryClient.setQueryData(["payroll", month], data);
      setDrafts({});
      toast.success("Payroll generated");
      router.refresh();
    }
  });

  const save = useMutation({
    mutationFn: (row: PayrollRow) => {
      const draft = drafts[row.id];
      return apiSend<PayrollRow>(`/payroll/${row.id}`, {
        method: "PATCH",
        csrfToken,
        body: {
          incentivesPaise: draft?.incentivesPaise ?? row.incentives_paise,
          deductionsPaise: draft?.deductionsPaise ?? row.deductions_paise
        }
      });
    },
    onSuccess: (_data, row) => {
      setDrafts((current) => {
        const next = { ...current };
        delete next[row.id];
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["payroll"] });
      router.refresh();
      toast.success("Payroll saved");
    }
  });

  const pay = useMutation({
    mutationFn: (id: number) =>
      apiSend<PayrollRow>(`/payroll/${id}/pay`, { csrfToken }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payroll"] });
      router.refresh();
      toast.success("Payroll paid");
    }
  });

  const data = query.data ?? initialData;
  const error = query.error ?? save.error ?? pay.error;

  function updateDraft(row: PayrollRow, patch: Partial<Draft>) {
    setDrafts((current) => ({
      ...current,
      [row.id]: {
        incentivesPaise: current[row.id]?.incentivesPaise ?? row.incentives_paise,
        deductionsPaise: current[row.id]?.deductionsPaise ?? row.deductions_paise,
        ...patch
      }
    }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Payroll</h1>
          <p className="text-sm text-muted-foreground">
            Monthly payroll for this branch.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="payrollMonth" className="text-xs text-muted-foreground">
              Month
            </Label>
            <Input
              id="payrollMonth"
              type="month"
              value={month}
              onChange={(event) => {
                setMonth(event.target.value);
                setDrafts({});
              }}
            />
          </div>
          {canWrite && (
            <Button onClick={() => generate.mutate()} disabled={generate.isPending || !month}>
              {generate.isPending ? "Generating…" : "Generate"}
            </Button>
          )}
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error.message}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TotalCard label="Base" value={data.summary.base_paise} />
        <TotalCard label="Incentives" value={data.summary.incentives_paise} />
        <TotalCard label="Deductions" value={data.summary.deductions_paise} />
        <TotalCard label="Net" value={data.summary.net_paise} />
      </div>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Base</TableHead>
                <TableHead>Incentives</TableHead>
                <TableHead>Deductions</TableHead>
                <TableHead>Net</TableHead>
                <TableHead>Status</TableHead>
                {canWrite && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {data.rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 8 : 7}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No payroll rows for this month. Generate payroll to create them.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((row) => {
                  const pending = row.status === "pending";
                  const draft = drafts[row.id];
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell className="capitalize text-muted-foreground">
                        {row.role.replace("_", " ")}
                      </TableCell>
                      <TableCell>{formatINR(row.base_paise)}</TableCell>
                      <TableCell>
                        {pending && canWrite ? (
                          <MoneyInput
                            id={`incentives-${row.id}`}
                            aria-label={`Incentives for ${row.name}`}
                            value={draft?.incentivesPaise ?? row.incentives_paise}
                            onChange={(paise) => updateDraft(row, { incentivesPaise: paise })}
                          />
                        ) : (
                          formatINR(row.incentives_paise)
                        )}
                      </TableCell>
                      <TableCell>
                        {pending && canWrite ? (
                          <MoneyInput
                            id={`deductions-${row.id}`}
                            aria-label={`Deductions for ${row.name}`}
                            value={draft?.deductionsPaise ?? row.deductions_paise}
                            onChange={(paise) => updateDraft(row, { deductionsPaise: paise })}
                          />
                        ) : (
                          formatINR(row.deductions_paise)
                        )}
                      </TableCell>
                      <TableCell>{formatINR(row.net_paise)}</TableCell>
                      <TableCell>
                        <Badge variant={pending ? "outline" : "secondary"} className="capitalize">
                          {row.status}
                        </Badge>
                      </TableCell>
                      {canWrite && (
                        <TableCell className="text-right">
                          {pending && (
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={!draft || save.isPending}
                                onClick={() => save.mutate(row)}
                              >
                                Save
                              </Button>
                              <Button
                                size="sm"
                                disabled={pay.isPending}
                                onClick={() => pay.mutate(row.id)}
                              >
                                Pay
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function TotalCard({ label, value }: { label: keyof PayrollSummary | string; value: number }) {
  return (
    <Card>
      <CardContent>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold">{formatINR(value)}</p>
      </CardContent>
    </Card>
  );
}
