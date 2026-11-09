"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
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
import type { TargetsResponse } from "@/lib/types";

type Draft = { targetPaise: number; achievedPaise: number };

export function TargetsTable({ initialData }: { initialData: TargetsResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "staff:write");

  const [period, setPeriod] = useState(initialData.period);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});

  const query = useQuery({
    queryKey: ["staff", "targets", period],
    queryFn: () =>
      apiGet<TargetsResponse>(`/staff/targets?period=${encodeURIComponent(period)}`),
    initialData: period === initialData.period ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const save = useMutation({
    mutationFn: () => {
      const data = query.data ?? initialData;
      return apiSend("/staff/targets", {
        method: "PUT",
        csrfToken,
        body: {
          period,
          rows: data.rows.map((row) => {
            const draft = drafts[row.user_id];
            return {
              userId: row.user_id,
              targetPaise: draft?.targetPaise ?? row.target_paise,
              achievedPaise: draft?.achievedPaise ?? row.achieved_paise
            };
          })
        }
      });
    },
    onSuccess: () => {
      toast.success("Targets saved");
      setDrafts({});
      queryClient.invalidateQueries({ queryKey: ["staff", "targets"] });
      router.refresh();
    }
  });

  const data = query.data ?? initialData;

  function update(userId: number, row: (typeof data.rows)[number], patch: Partial<Draft>) {
    setDrafts((current) => ({
      ...current,
      [userId]: {
        targetPaise: current[userId]?.targetPaise ?? row.target_paise,
        achievedPaise: current[userId]?.achievedPaise ?? row.achieved_paise,
        ...patch
      }
    }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Targets</h1>
          <p className="text-sm text-muted-foreground">
            Monthly target and achieved amounts for active staff.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="targetPeriod" className="text-xs text-muted-foreground">
              Period
            </Label>
            <Input
              id="targetPeriod"
              type="month"
              value={period}
              onChange={(event) => {
                setPeriod(event.target.value);
                setDrafts({});
              }}
            />
          </div>
          {canWrite && (
            <Button onClick={() => save.mutate()} disabled={save.isPending || !period}>
              <Save />
              {save.isPending ? "Saving…" : "Save all"}
            </Button>
          )}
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
      {save.error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {save.error.message}
        </p>
      )}

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Achieved</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-sm text-muted-foreground">
                    No active staff in this branch.
                  </TableCell>
                </TableRow>
              )}
              {data.rows.map((row) => {
                const draft = drafts[row.user_id];
                const target = draft?.targetPaise ?? row.target_paise;
                const achieved = draft?.achievedPaise ?? row.achieved_paise;
                return (
                  <TableRow key={row.user_id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="capitalize text-muted-foreground">
                      {row.role.replace("_", " ")}
                    </TableCell>
                    <TableCell>
                      {canWrite ? (
                        <MoneyInput
                          id={`target-${row.user_id}`}
                          aria-label={`Target for ${row.name}`}
                          value={target}
                          onChange={(paise) => update(row.user_id, row, { targetPaise: paise })}
                        />
                      ) : (
                        formatINR(target)
                      )}
                    </TableCell>
                    <TableCell>
                      {canWrite ? (
                        <MoneyInput
                          id={`achieved-${row.user_id}`}
                          aria-label={`Achieved for ${row.name}`}
                          value={achieved}
                          onChange={(paise) => update(row.user_id, row, { achievedPaise: paise })}
                        />
                      ) : (
                        formatINR(achieved)
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
