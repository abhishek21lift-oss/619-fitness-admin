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
import { ApiError, apiGet, apiSend } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/format";
import type { CouponJson } from "@/lib/types";

type CouponType = "percent" | "flat";

type CouponForm = {
  code: string;
  name: string;
  type: CouponType;
  value: number;
  validFrom: string;
  validTo: string;
  minAmountPaise: number;
  usageLimit: string;
};

const emptyForm: CouponForm = {
  code: "",
  name: "",
  type: "percent",
  value: 0,
  validFrom: "",
  validTo: "",
  minAmountPaise: 0,
  usageLimit: "0"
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

export function CouponsPanel({ initialData }: { initialData: CouponJson[] }) {
  const { user, csrfToken } = useSession();
  const queryClient = useQueryClient();
  const canWrite = user.role === "owner" || user.role === "manager";
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CouponJson | null>(null);
  const [form, setForm] = useState<CouponForm>(emptyForm);

  const query = useQuery({
    queryKey: ["coupons"],
    queryFn: () => apiGet<{ rows: CouponJson[] }>("/coupons"),
    initialData: { rows: initialData },
    placeholderData: (previous) => previous
  });
  const coupons = query.data.rows;

  const save = useMutation({
    mutationFn: () =>
      apiSend<{ coupon: CouponJson }>(editing ? `/coupons/${editing.id}` : "/coupons", {
        method: editing ? "PATCH" : "POST",
        csrfToken,
        body: {
          code: form.code.trim(),
          name: form.name.trim() || null,
          type: form.type,
          value: form.value,
          validFrom: form.validFrom || undefined,
          validTo: form.validTo || undefined,
          minAmountPaise: form.minAmountPaise,
          usageLimit: Math.max(0, Number(form.usageLimit) || 0)
        }
      }),
    onSuccess: () => {
      toast.success(editing ? "Coupon updated" : "Coupon created");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  const toggle = useMutation({
    mutationFn: (coupon: CouponJson) =>
      apiSend<{ coupon: CouponJson }>(`/coupons/${coupon.id}/toggle`, { csrfToken }),
    onSuccess: () => {
      toast.success("Coupon updated");
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  function update(patch: Partial<CouponForm>) {
    setForm((previous) => ({ ...previous, ...patch }));
  }

  function openCreate() {
    save.reset();
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(coupon: CouponJson) {
    save.reset();
    setEditing(coupon);
    setForm({
      code: coupon.code,
      name: coupon.name ?? "",
      type: coupon.type,
      value: coupon.value,
      validFrom: coupon.valid_from ?? "",
      validTo: coupon.valid_to ?? "",
      minAmountPaise: coupon.min_amount_paise ?? 0,
      usageLimit: String(coupon.usage_limit ?? 0)
    });
    setOpen(true);
  }

  const columns = canWrite ? 6 : 5;

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {coupons.length} coupon{coupons.length === 1 ? "" : "s"}
          </p>
          {canWrite && (
            <Button size="sm" onClick={openCreate}>
              <Plus />
              New coupon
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
              <TableHead>Code</TableHead>
              <TableHead>Offer</TableHead>
              <TableHead>Validity</TableHead>
              <TableHead className="text-right">Used / limit</TableHead>
              <TableHead>Status</TableHead>
              {canWrite && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
            {coupons.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns} className="h-24 text-center text-sm text-muted-foreground">
                  No coupons yet.
                </TableCell>
              </TableRow>
            )}
            {coupons.map((coupon) => (
              <TableRow key={coupon.id}>
                <TableCell>
                  <p className="font-mono text-xs font-medium">{coupon.code}</p>
                  {coupon.name && <p className="text-xs text-muted-foreground">{coupon.name}</p>}
                </TableCell>
                <TableCell>
                  {coupon.type === "percent" ? `${coupon.value}% off` : `${formatINR(coupon.value)} off`}
                  {coupon.min_amount_paise ? (
                    <span className="block text-xs text-muted-foreground">
                      Min {formatINR(coupon.min_amount_paise)}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {validity(coupon.valid_from, coupon.valid_to)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {coupon.used_count} / {coupon.usage_limit || "∞"}
                </TableCell>
                <TableCell>
                  <StatusBadge status={coupon.active ? "active" : "inactive"} />
                </TableCell>
                {canWrite && (
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(coupon)}>
                        <Pencil />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(coupon)}
                      >
                        {coupon.active ? "Deactivate" : "Activate"}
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
            <DialogTitle>{editing ? "Edit coupon" : "New coupon"}</DialogTitle>
            <DialogDescription>
              Percent coupons take a percentage off the bill. Flat coupons take a paise amount off.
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
              <Field label="Code" htmlFor="coupon-code">
                <Input
                  id="coupon-code"
                  required
                  maxLength={40}
                  value={form.code}
                  onChange={(event) => update({ code: event.target.value })}
                />
              </Field>
              <Field label="Name" htmlFor="coupon-name">
                <Input
                  id="coupon-name"
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </Field>
              <Field label="Type" htmlFor="coupon-type">
                <Select
                  value={form.type}
                  onValueChange={(value) => update({ type: value as CouponType, value: 0 })}
                >
                  <SelectTrigger id="coupon-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">Percent</SelectItem>
                    <SelectItem value="flat">Flat</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label={form.type === "percent" ? "Percent off" : "Amount off"} htmlFor="coupon-value">
                {form.type === "percent" ? (
                  <Input
                    id="coupon-value"
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={form.value}
                    onChange={(event) => update({ value: Number(event.target.value) })}
                  />
                ) : (
                  <MoneyInput
                    id="coupon-value"
                    value={form.value}
                    onChange={(value) => update({ value })}
                  />
                )}
              </Field>
              <Field label="Valid from" htmlFor="coupon-valid-from">
                <Input
                  id="coupon-valid-from"
                  type="date"
                  value={form.validFrom}
                  onChange={(event) => update({ validFrom: event.target.value })}
                />
              </Field>
              <Field label="Valid to" htmlFor="coupon-valid-to">
                <Input
                  id="coupon-valid-to"
                  type="date"
                  value={form.validTo}
                  onChange={(event) => update({ validTo: event.target.value })}
                />
              </Field>
              <Field label="Minimum bill" htmlFor="coupon-min-amount">
                <MoneyInput
                  id="coupon-min-amount"
                  value={form.minAmountPaise}
                  onChange={(minAmountPaise) => update({ minAmountPaise })}
                />
              </Field>
              <Field label="Usage limit (0 = unlimited)" htmlFor="coupon-usage-limit">
                <Input
                  id="coupon-usage-limit"
                  type="number"
                  min="0"
                  value={form.usageLimit}
                  onChange={(event) => update({ usageLimit: event.target.value })}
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
                {save.isPending ? "Saving…" : editing ? "Save coupon" : "Create coupon"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
