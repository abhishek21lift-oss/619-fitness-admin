"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiGet, apiSend } from "@/lib/api";
import { formatINR } from "@/lib/format";
import type { PlanJson } from "@/lib/types";

type TenureUnit = "days" | "months" | "years";

type PlanForm = {
  name: string;
  description: string;
  tenureValue: string;
  tenureUnit: TenureUnit;
  pricePaise: number;
  discountPricePaise: number;
  freezeDays: string;
  sequence: string;
  terms: string;
};

const emptyForm: PlanForm = {
  name: "",
  description: "",
  tenureValue: "1",
  tenureUnit: "months",
  pricePaise: 0,
  discountPricePaise: 0,
  freezeDays: "0",
  sequence: "0",
  terms: ""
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

export function PlansPanel({ initialData }: { initialData: PlanJson[] }) {
  const { user, csrfToken } = useSession();
  const queryClient = useQueryClient();
  const canWrite = user.role === "owner" || user.role === "manager";
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PlanJson | null>(null);
  const [form, setForm] = useState<PlanForm>(emptyForm);

  const query = useQuery({
    queryKey: ["plans"],
    queryFn: () => apiGet<{ rows: PlanJson[] }>("/plans"),
    initialData: { rows: initialData },
    placeholderData: (previous) => previous
  });
  const plans = query.data.rows;

  const save = useMutation({
    mutationFn: () =>
      apiSend<{ plan: PlanJson }>(editing ? `/plans/${editing.id}` : "/plans", {
        method: editing ? "PATCH" : "POST",
        csrfToken,
        body: planBody()
      }),
    onSuccess: () => {
      toast.success(editing ? "Plan updated" : "Plan created");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["plans"] });
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  const toggle = useMutation({
    mutationFn: (plan: PlanJson) =>
      apiSend<{ plan: PlanJson }>(`/plans/${plan.id}/toggle`, { csrfToken }),
    onSuccess: () => {
      toast.success("Plan updated");
      queryClient.invalidateQueries({ queryKey: ["plans"] });
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  function update(patch: Partial<PlanForm>) {
    setForm((previous) => ({ ...previous, ...patch }));
  }

  function openCreate() {
    save.reset();
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(plan: PlanJson) {
    save.reset();
    setEditing(plan);
    setForm({
      name: plan.name,
      description: plan.description ?? "",
      tenureValue: String(plan.tenure_value),
      tenureUnit: plan.tenure_unit as TenureUnit,
      pricePaise: plan.price_paise,
      discountPricePaise: plan.discount_price_paise,
      freezeDays: String(plan.freeze_days),
      sequence: String(plan.sequence),
      terms: plan.terms ?? ""
    });
    setOpen(true);
  }

  function planBody() {
    const plan = editing;
    return {
      name: form.name.trim(),
      description: form.description.trim() || null,
      categories: plan?.categories_json ?? [],
      showInApp: plan?.show_in_app ?? true,
      restrictBuy: plan?.restrict_buy ?? false,
      allowClassBooking: plan?.allow_class_booking ?? true,
      disableMsgs: plan?.disable_msgs ?? false,
      tenureValue: Math.max(1, Number(form.tenureValue) || 1),
      tenureUnit: form.tenureUnit,
      isOneTime: plan?.is_one_time ?? false,
      freezeDays: Math.max(0, Number(form.freezeDays) || 0),
      weeklyClassLimit: plan?.weekly_class_limit ?? 0,
      isFreeTrial: plan?.is_free_trial ?? false,
      pricePaise: form.pricePaise,
      discountPricePaise: form.discountPricePaise || undefined,
      planDiscountPaise: plan
        ? Math.max(0, plan.discount_price_paise - plan.total_price_paise)
        : 0,
      sequence: Math.max(0, Number(form.sequence) || 0),
      image: plan?.image ?? null,
      appointmentType: plan?.appointment_type ?? null,
      terms: form.terms.trim() || null,
      trainerIds: plan?.trainer_ids ?? []
    };
  }

  const columns = canWrite ? 6 : 5;

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {plans.length} plan{plans.length === 1 ? "" : "s"}
          </p>
          {canWrite && (
            <Button size="sm" onClick={openCreate}>
              <Plus />
              New plan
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
              <TableHead>Tenure</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Subscribers</TableHead>
              <TableHead>Status</TableHead>
              {canWrite && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
            {plans.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns} className="h-24 text-center text-sm text-muted-foreground">
                  No plans yet.
                </TableCell>
              </TableRow>
            )}
            {plans.map((plan) => (
              <TableRow key={plan.id}>
                <TableCell>
                  <p className="font-medium">{plan.name}</p>
                  {plan.description && (
                    <p className="max-w-xs truncate text-xs text-muted-foreground">{plan.description}</p>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {plan.tenure_value}{" "}
                  {plan.tenure_value === 1
                    ? plan.tenure_unit.replace(/s$/, "")
                    : plan.tenure_unit}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatINR(plan.discount_price_paise > 0 ? plan.discount_price_paise : plan.price_paise)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{plan.subscriber_count}</TableCell>
                <TableCell>
                  <StatusBadge status={plan.active ? "active" : "inactive"} />
                </TableCell>
                {canWrite && (
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(plan)}>
                        <Pencil />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(plan)}
                      >
                        {plan.active ? "Deactivate" : "Activate"}
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit plan" : "New plan"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update the plan details. Existing subscriptions keep their billed amounts."
                : "Create a plan members can buy."}
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="plan-name" className="sm:col-span-2">
                <Input
                  id="plan-name"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </Field>
              <Field label="Description" htmlFor="plan-description" className="sm:col-span-2">
                <Textarea
                  id="plan-description"
                  rows={2}
                  value={form.description}
                  onChange={(event) => update({ description: event.target.value })}
                />
              </Field>
              <Field label="Tenure value" htmlFor="plan-tenure-value">
                <Input
                  id="plan-tenure-value"
                  type="number"
                  min="1"
                  required
                  value={form.tenureValue}
                  onChange={(event) => update({ tenureValue: event.target.value })}
                />
              </Field>
              <Field label="Tenure unit" htmlFor="plan-tenure-unit">
                <Select
                  value={form.tenureUnit}
                  onValueChange={(value) => update({ tenureUnit: value as TenureUnit })}
                >
                  <SelectTrigger id="plan-tenure-unit" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="days">Days</SelectItem>
                    <SelectItem value="months">Months</SelectItem>
                    <SelectItem value="years">Years</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Price" htmlFor="plan-price">
                <MoneyInput
                  id="plan-price"
                  value={form.pricePaise}
                  onChange={(pricePaise) => update({ pricePaise })}
                />
              </Field>
              <Field label="Discount price" htmlFor="plan-discount-price">
                <MoneyInput
                  id="plan-discount-price"
                  value={form.discountPricePaise}
                  onChange={(discountPricePaise) => update({ discountPricePaise })}
                />
              </Field>
              <Field label="Freeze days" htmlFor="plan-freeze-days">
                <Input
                  id="plan-freeze-days"
                  type="number"
                  min="0"
                  value={form.freezeDays}
                  onChange={(event) => update({ freezeDays: event.target.value })}
                />
              </Field>
              <Field label="Sequence" htmlFor="plan-sequence">
                <Input
                  id="plan-sequence"
                  type="number"
                  min="0"
                  value={form.sequence}
                  onChange={(event) => update({ sequence: event.target.value })}
                />
              </Field>
              <Field label="Terms" htmlFor="plan-terms" className="sm:col-span-2">
                <Textarea
                  id="plan-terms"
                  rows={3}
                  value={form.terms}
                  onChange={(event) => update({ terms: event.target.value })}
                />
              </Field>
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
                {save.isPending ? "Saving…" : editing ? "Save plan" : "Create plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
