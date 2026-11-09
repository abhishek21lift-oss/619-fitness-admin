"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { StatusBadge } from "@/components/members/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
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
import { ApiError, apiGet, apiSend } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/format";
import type { ComboJson, PlanJson } from "@/lib/types";

type ComboForm = {
  name: string;
  pricePaise: number;
  validFrom: string;
  validTo: string;
  planIds: number[];
};

const emptyForm: ComboForm = {
  name: "",
  pricePaise: 0,
  validFrom: "",
  validTo: "",
  planIds: []
};

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

function Field({
  label,
  htmlFor,
  className,
  children
}: {
  label: string;
  htmlFor: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className ? `space-y-2 ${className}` : "space-y-2"}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

function validity(from: string | null, to: string | null) {
  if (!from && !to) return "Always";
  if (from && !to) return `From ${formatDate(from)}`;
  if (!from && to) return `Until ${formatDate(to)}`;
  return `${formatDate(from)} – ${formatDate(to)}`;
}

export function CombosPanel({
  initialData,
  initialPlans
}: {
  initialData: ComboJson[];
  initialPlans: PlanJson[];
}) {
  const { user, csrfToken } = useSession();
  const queryClient = useQueryClient();
  const canWrite = user.role === "owner" || user.role === "manager";
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ComboForm>(emptyForm);

  const query = useQuery({
    queryKey: ["combos"],
    queryFn: () => apiGet<{ rows: ComboJson[] }>("/combos"),
    initialData: { rows: initialData },
    placeholderData: (previous) => previous
  });
  const combos = query.data.rows;

  const plansQuery = useQuery({
    queryKey: ["plans"],
    queryFn: () => apiGet<{ rows: PlanJson[] }>("/plans"),
    initialData: { rows: initialPlans },
    placeholderData: (previous) => previous
  });
  const plans = plansQuery.data.rows;

  const save = useMutation({
    mutationFn: () =>
      apiSend<{ combo: ComboJson }>("/combos", {
        csrfToken,
        body: {
          name: form.name.trim(),
          pricePaise: form.pricePaise,
          validFrom: form.validFrom || undefined,
          validTo: form.validTo || undefined,
          planIds: form.planIds
        }
      }),
    onSuccess: () => {
      toast.success("Combo created");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["combos"] });
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  function update(patch: Partial<ComboForm>) {
    setForm((previous) => ({ ...previous, ...patch }));
  }

  function openCreate() {
    save.reset();
    setForm(emptyForm);
    setOpen(true);
  }

  function togglePlan(planId: number) {
    update({
      planIds: form.planIds.includes(planId)
        ? form.planIds.filter((id) => id !== planId)
        : [...form.planIds, planId]
    });
  }

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {combos.length} combo{combos.length === 1 ? "" : "s"}
          </p>
          {canWrite && (
            <Button size="sm" onClick={openCreate}>
              <Plus />
              New combo
            </Button>
          )}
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
              <TableHead>Name</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead>Plans</TableHead>
              <TableHead>Validity</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
            {combos.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                  No combos yet.
                </TableCell>
              </TableRow>
            )}
            {combos.map((combo) => (
              <TableRow key={combo.id}>
                <TableCell className="font-medium">{combo.name}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(combo.price_paise)}</TableCell>
                <TableCell className="max-w-sm whitespace-normal text-muted-foreground">
                  {combo.plan_names || "—"}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {validity(combo.valid_from, combo.valid_to)}
                </TableCell>
                <TableCell>
                  <StatusBadge status={combo.active ? "active" : "inactive"} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>New combo</DialogTitle>
            <DialogDescription>Bundle plans into a single offer.</DialogDescription>
          </DialogHeader>

          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="combo-name" className="sm:col-span-2">
                <Input
                  id="combo-name"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </Field>
              <Field label="Price" htmlFor="combo-price">
                <MoneyInput
                  id="combo-price"
                  value={form.pricePaise}
                  onChange={(pricePaise) => update({ pricePaise })}
                />
              </Field>
              <div />
              <Field label="Valid from" htmlFor="combo-valid-from">
                <Input
                  id="combo-valid-from"
                  type="date"
                  value={form.validFrom}
                  onChange={(event) => update({ validFrom: event.target.value })}
                />
              </Field>
              <Field label="Valid to" htmlFor="combo-valid-to">
                <Input
                  id="combo-valid-to"
                  type="date"
                  value={form.validTo}
                  onChange={(event) => update({ validTo: event.target.value })}
                />
              </Field>
              <div className="space-y-2 sm:col-span-2">
                <Label>Plans</Label>
                <div className="max-h-40 space-y-2 overflow-y-auto rounded-lg border p-3">
                  {plans.length === 0 && (
                    <p className="text-sm text-muted-foreground">No plans yet.</p>
                  )}
                  {plans.map((plan) => (
                    <label key={plan.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 rounded border-input"
                        checked={form.planIds.includes(plan.id)}
                        onChange={() => togglePlan(plan.id)}
                      />
                      <span>{plan.name}</span>
                      <span className="text-muted-foreground">
                        {formatINR(
                          plan.discount_price_paise > 0 ? plan.discount_price_paise : plan.price_paise
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {save.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {errorMessage(save.error)}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={save.isPending}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Create combo"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
