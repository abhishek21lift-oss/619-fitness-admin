"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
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
import { formatDate, formatINR, todayISO } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { ExpenseJson, ExpensesResponse } from "@/lib/types";

const MODES = ["Cash", "Online", "Credit Card", "Debit Card", "Paytm"];

type FormState = {
  category: string;
  vendorId: string;
  amountPaise: number;
  date: string;
  mode: string;
  notes: string;
};

function newForm(): FormState {
  return {
    category: "",
    vendorId: "none",
    amountPaise: 0,
    date: todayISO(),
    mode: "Cash",
    notes: ""
  };
}

function formFor(row: ExpenseJson): FormState {
  return {
    category: row.category,
    vendorId: row.vendor_id == null ? "none" : String(row.vendor_id),
    amountPaise: row.amount_paise,
    date: row.date,
    mode: row.mode ?? "Cash",
    notes: row.notes ?? ""
  };
}

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

export function ExpenseTable({
  initialData,
  vendors
}: {
  initialData: ExpensesResponse;
  vendors: Array<{ id: number; name: string }>;
}) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "expenses:write");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseJson | null>(null);
  const [deleting, setDeleting] = useState<ExpenseJson | null>(null);
  const [form, setForm] = useState<FormState>(newForm);

  const query = useQuery({
    queryKey: ["expenses", page, appliedQ],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (appliedQ) params.set("q", appliedQ);
      return apiGet<ExpensesResponse>(`/expenses?${params.toString()}`);
    },
    initialData: page === 1 && appliedQ === "" ? initialData : undefined,
    placeholderData: (previous) => previous
  });
  const data = query.data ?? initialData;
  const totalPages = Math.max(1, Math.ceil(data.total / data.limit));

  function openCreate() {
    setEditing(null);
    setForm(newForm());
    setOpen(true);
  }

  function openEdit(row: ExpenseJson) {
    setEditing(row);
    setForm(formFor(row));
    setOpen(true);
  }

  const save = useMutation({
    mutationFn: () =>
      apiSend(editing ? `/expenses/${editing.id}` : "/expenses", {
        method: editing ? "PATCH" : "POST",
        csrfToken,
        body: {
          category: form.category.trim(),
          vendorId: form.vendorId === "none" ? null : Number(form.vendorId),
          amountPaise: form.amountPaise,
          date: form.date,
          mode: form.mode,
          notes: form.notes
        }
      }),
    onSuccess: () => {
      toast.success("Expense saved");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      router.refresh();
    }
  });

  const remove = useMutation({
    mutationFn: () => apiSend(`/expenses/${deleting?.id}`, { method: "DELETE", csrfToken }),
    onSuccess: () => {
      toast.success("Expense deleted");
      setDeleting(null);
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      router.refresh();
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Expenses</h1>
          <p className="text-sm text-muted-foreground">Manage expenses for this branch.</p>
        </div>
        {canWrite && (
          <Button onClick={openCreate}>
            <Plus />
            New expense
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

      <Card>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setAppliedQ(search.trim());
            }}
          >
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search category, notes or vendor"
              className="max-w-sm"
              maxLength={100}
            />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Vendor</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Notes</TableHead>
                {canWrite && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 7 : 6}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No expenses yet.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDate(row.date)}</TableCell>
                    <TableCell className="font-medium">{row.category}</TableCell>
                    <TableCell>{row.vendor_name ?? "—"}</TableCell>
                    <TableCell>{row.mode ?? "—"}</TableCell>
                    <TableCell>{formatINR(row.amount_paise)}</TableCell>
                    <TableCell className="max-w-64 truncate">{row.notes ?? "—"}</TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Edit expense"
                            onClick={() => openEdit(row)}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Delete expense"
                            onClick={() => setDeleting(row)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {data.total} row{data.total === 1 ? "" : "s"}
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit expense" : "New expense"}</DialogTitle>
            <DialogDescription>
              {editing ? "Update this expense." : "Add an expense for this branch."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="expense-category">Category</Label>
              <Input
                id="expense-category"
                value={form.category}
                onChange={(event) =>
                  setForm((current) => ({ ...current, category: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-vendor">Vendor</Label>
              <Select
                value={form.vendorId}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, vendorId: value }))
                }
              >
                <SelectTrigger id="expense-vendor" className="w-full">
                  <SelectValue placeholder="Choose a vendor" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No vendor</SelectItem>
                  {vendors.map((vendor) => (
                    <SelectItem key={vendor.id} value={String(vendor.id)}>
                      {vendor.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-amount">Amount</Label>
              <MoneyInput
                id="expense-amount"
                value={form.amountPaise}
                onChange={(paise) =>
                  setForm((current) => ({ ...current, amountPaise: paise }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-date">Date</Label>
              <Input
                id="expense-date"
                type="date"
                value={form.date}
                onChange={(event) =>
                  setForm((current) => ({ ...current, date: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-mode">Mode</Label>
              <Select
                value={form.mode}
                onValueChange={(value) => setForm((current) => ({ ...current, mode: value }))}
              >
                <SelectTrigger id="expense-mode" className="w-full">
                  <SelectValue placeholder="Choose a mode" />
                </SelectTrigger>
                <SelectContent>
                  {MODES.map((mode) => (
                    <SelectItem key={mode} value={mode}>
                      {mode}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-notes">Notes</Label>
              <Textarea
                id="expense-notes"
                rows={3}
                value={form.notes}
                onChange={(event) =>
                  setForm((current) => ({ ...current, notes: event.target.value }))
                }
              />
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
                onClick={() => setOpen(false)}
                disabled={save.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(next) => !next && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete expense?</DialogTitle>
            <DialogDescription>This cannot be undone.</DialogDescription>
          </DialogHeader>
          {remove.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errorMessage(remove.error)}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleting(null)}
              disabled={remove.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
