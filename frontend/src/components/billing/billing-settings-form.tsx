"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { StatusBadge } from "@/components/members/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { ApiError, apiGet, apiSend } from "@/lib/api";
import type { BillingSettings, ServiceJson } from "@/lib/types";

type SettingsForm = {
  cgstRate: string;
  sgstRate: string;
  expiringDays: string;
  freezeMaxDays: string;
  receiptPrefix: string;
  invoicePrefix: string;
  dunningRetryDays: string;
};

function toForm(settings: BillingSettings): SettingsForm {
  return {
    cgstRate: String(settings.cgst_rate),
    sgstRate: String(settings.sgst_rate),
    expiringDays: String(settings.expiring_days),
    freezeMaxDays: String(settings.freeze_max_days),
    receiptPrefix: settings.receipt_prefix,
    invoicePrefix: settings.invoice_prefix,
    dunningRetryDays: String(settings.dunning_retry_days)
  };
}

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

export function BillingSettingsForm({
  initialSettings,
  initialServices
}: {
  initialSettings: BillingSettings;
  initialServices: ServiceJson[];
}) {
  const { user, csrfToken } = useSession();
  const queryClient = useQueryClient();
  const canWrite = user.role === "owner" || user.role === "manager";
  const [form, setForm] = useState<SettingsForm>(() => toForm(initialSettings));
  const [serviceName, setServiceName] = useState("");
  const [serviceCategory, setServiceCategory] = useState("");

  const settingsQuery = useQuery({
    queryKey: ["billing-settings"],
    queryFn: () => apiGet<BillingSettings>("/billing/settings"),
    initialData: initialSettings,
    placeholderData: (previous) => previous
  });
  const settings = settingsQuery.data;

  const servicesQuery = useQuery({
    queryKey: ["services"],
    queryFn: () => apiGet<{ rows: ServiceJson[] }>("/services"),
    initialData: { rows: initialServices },
    placeholderData: (previous) => previous
  });
  const services = servicesQuery.data.rows;

  const save = useMutation({
    mutationFn: () =>
      apiSend<BillingSettings>("/billing/settings", {
        method: "PATCH",
        csrfToken,
        body: {
          cgstRate: Number(form.cgstRate),
          sgstRate: Number(form.sgstRate),
          expiringDays: Number(form.expiringDays),
          freezeMaxDays: Number(form.freezeMaxDays),
          receiptPrefix: form.receiptPrefix.trim(),
          invoicePrefix: form.invoicePrefix.trim(),
          dunningRetryDays: Number(form.dunningRetryDays)
        }
      }),
    onSuccess: (updated) => {
      toast.success("Billing settings saved");
      queryClient.setQueryData(["billing-settings"], updated);
      queryClient.invalidateQueries({ queryKey: ["billing-settings"] });
      setForm(toForm(updated));
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  const addService = useMutation({
    mutationFn: () =>
      apiSend<{ service: ServiceJson }>("/services", {
        csrfToken,
        body: {
          name: serviceName.trim(),
          category: serviceCategory.trim() || null
        }
      }),
    onSuccess: () => {
      toast.success("Service added");
      setServiceName("");
      setServiceCategory("");
      queryClient.invalidateQueries({ queryKey: ["services"] });
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  const toggleService = useMutation({
    mutationFn: (service: ServiceJson) =>
      apiSend<{ service: ServiceJson }>(`/services/${service.id}/toggle`, { csrfToken }),
    onSuccess: () => {
      toast.success("Service updated");
      queryClient.invalidateQueries({ queryKey: ["services"] });
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  function update(patch: Partial<SettingsForm>) {
    setForm((previous) => ({ ...previous, ...patch }));
  }

  return (
    <div className="space-y-6">
      <Link
        href="/memberships"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to memberships
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing settings</h1>
        <p className="text-sm text-muted-foreground">
          Tax rates, expiry windows, receipt numbering and services.
          {!canWrite && " This page is read-only for your role."}
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Taxes &amp; numbering</CardTitle>
            <CardDescription>Used by new sales and receipts.</CardDescription>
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
                  <Label htmlFor="settings-cgst">CGST rate (%)</Label>
                  <Input
                    id="settings-cgst"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    required
                    disabled={!canWrite}
                    value={form.cgstRate}
                    onChange={(event) => update({ cgstRate: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-sgst">SGST rate (%)</Label>
                  <Input
                    id="settings-sgst"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    required
                    disabled={!canWrite}
                    value={form.sgstRate}
                    onChange={(event) => update({ sgstRate: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-expiring">Expiring days</Label>
                  <Input
                    id="settings-expiring"
                    type="number"
                    min="0"
                    max="365"
                    required
                    disabled={!canWrite}
                    value={form.expiringDays}
                    onChange={(event) => update({ expiringDays: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-freeze">Freeze max days</Label>
                  <Input
                    id="settings-freeze"
                    type="number"
                    min="0"
                    max="365"
                    required
                    disabled={!canWrite}
                    value={form.freezeMaxDays}
                    onChange={(event) => update({ freezeMaxDays: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-dunning">Dunning retry days</Label>
                  <Input
                    id="settings-dunning"
                    type="number"
                    min="1"
                    max="30"
                    required
                    disabled={!canWrite}
                    value={form.dunningRetryDays}
                    onChange={(event) => update({ dunningRetryDays: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-receipt-prefix">Receipt prefix</Label>
                  <Input
                    id="settings-receipt-prefix"
                    required
                    maxLength={12}
                    pattern="[A-Za-z0-9_\-]{1,12}"
                    disabled={!canWrite}
                    value={form.receiptPrefix}
                    onChange={(event) => update({ receiptPrefix: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-invoice-prefix">Invoice prefix</Label>
                  <Input
                    id="settings-invoice-prefix"
                    required
                    maxLength={12}
                    pattern="[A-Za-z0-9_\-]{1,12}"
                    disabled={!canWrite}
                    value={form.invoicePrefix}
                    onChange={(event) => update({ invoicePrefix: event.target.value })}
                  />
                </div>
              </div>

              <dl className="grid gap-3 rounded-lg bg-muted p-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Next receipt no</dt>
                  <dd className="font-mono text-sm">{settings.next_receipt_no}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Next invoice no</dt>
                  <dd className="font-mono text-sm">{settings.next_invoice_no}</dd>
                </div>
              </dl>

              {save.error && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {errorMessage(save.error)}
                </p>
              )}

              {canWrite && (
                <div className="flex justify-end">
                  <Button type="submit" disabled={save.isPending}>
                    {save.isPending ? "Saving…" : "Save settings"}
                  </Button>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Services</CardTitle>
            <CardDescription>Extra services sold with memberships.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canWrite && (
              <form
                className="flex flex-col gap-2 sm:flex-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  addService.mutate();
                }}
              >
                <Input
                  required
                  maxLength={120}
                  aria-label="Service name"
                  placeholder="Service name"
                  value={serviceName}
                  onChange={(event) => setServiceName(event.target.value)}
                />
                <Input
                  maxLength={120}
                  aria-label="Service category"
                  placeholder="Category (optional)"
                  value={serviceCategory}
                  onChange={(event) => setServiceCategory(event.target.value)}
                />
                <Button type="submit" disabled={addService.isPending || !serviceName.trim()}>
                  <Plus />
                  Add
                </Button>
              </form>
            )}

            {servicesQuery.isError && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                <span>{servicesQuery.error.message}</span>
                <Button variant="outline" size="sm" onClick={() => servicesQuery.refetch()}>
                  Retry
                </Button>
              </div>
            )}

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  {canWrite && <TableHead className="text-right">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody
                className={servicesQuery.isFetching ? "opacity-60 transition-opacity" : undefined}
              >
                {services.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={canWrite ? 4 : 3}
                      className="h-24 text-center text-sm text-muted-foreground"
                    >
                      No services yet.
                    </TableCell>
                  </TableRow>
                )}
                {services.map((service) => (
                  <TableRow key={service.id}>
                    <TableCell className="font-medium">{service.name}</TableCell>
                    <TableCell className="text-muted-foreground">{service.category || "—"}</TableCell>
                    <TableCell>
                      <StatusBadge status={service.active ? "active" : "inactive"} />
                    </TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={toggleService.isPending}
                          onClick={() => toggleService.mutate(service)}
                        >
                          {service.active ? "Deactivate" : "Activate"}
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
