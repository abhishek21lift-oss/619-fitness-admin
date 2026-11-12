"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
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
import { apiErrorText, apiGet, apiSend } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { Branch, BranchListResponse, BranchResponse } from "@/lib/types";

const currencies = [
  { code: "INR", label: "Indian Rupee (₹)" },
  { code: "USD", label: "US Dollar ($)" },
  { code: "CHF", label: "Swiss Franc (CHF)" },
  { code: "EUR", label: "Euro (€)" },
  { code: "AED", label: "UAE Dirham (د.إ)" },
  { code: "SCR", label: "Seychelles Rupee (SCR)" },
  { code: "KWD", label: "Kuwaiti Dinar (KWD)" },
  { code: "MAD", label: "Moroccan Dirham (MAD)" },
  { code: "OMR", label: "Omani Rial (OMR)" },
  { code: "QAR", label: "Qatari Riyal (QAR)" },
  { code: "PKR", label: "Pakistani Rupee (PKR)" }
];

type FormState = {
  name: string;
  code: string;
  address1: string;
  address2: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  currency: string;
  timezone: string;
};

function emptyForm(): FormState {
  return {
    name: "",
    code: "",
    address1: "",
    address2: "",
    city: "",
    state: "",
    pincode: "",
    phone: "",
    email: "",
    currency: "INR",
    timezone: "Asia/Kolkata"
  };
}

function formFor(branch: Branch): FormState {
  return {
    name: branch.name,
    code: branch.code,
    address1: branch.address1 ?? "",
    address2: branch.address2 ?? "",
    city: branch.city ?? "",
    state: branch.state ?? "",
    pincode: branch.pincode ?? "",
    phone: branch.phone ?? "",
    email: branch.email ?? "",
    currency: branch.currency ?? "INR",
    timezone: branch.timezone ?? "Asia/Kolkata"
  };
}

export function BranchesTable({ initialData }: { initialData: BranchListResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "branches:write");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: () => apiGet<BranchListResponse>("/branches"),
    initialData
  });

  const rows = branchesQuery.data?.rows ?? initialData.rows;

  function openCreate() {
    save.reset();
    setEditing(null);
    setForm(emptyForm());
    setOpen(true);
  }

  function openEdit(branch: Branch) {
    save.reset();
    setEditing(branch);
    setForm(formFor(branch));
    setOpen(true);
  }

  function update(patch: Partial<FormState>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  const save = useMutation({
    mutationFn: () =>
      apiSend<BranchResponse>(editing ? `/branches/${editing.id}` : "/branches", {
        method: editing ? "PATCH" : "POST",
        csrfToken,
        body: {
          name: form.name.trim(),
          code: form.code.trim(),
          address1: form.address1,
          address2: form.address2,
          city: form.city,
          state: form.state,
          pincode: form.pincode,
          phone: form.phone,
          email: form.email,
          currency: form.currency,
          timezone: form.timezone
        }
      }),
    onSuccess: () => {
      toast.success(editing ? "Branch updated" : "Branch created");
      queryClient.invalidateQueries({ queryKey: ["branches"] });
      router.refresh();
      setOpen(false);
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Branches</h1>
          <p className="text-sm text-muted-foreground">
            Every gym location and its contact details.
          </p>
        </div>
        {canWrite && (
          <Button onClick={openCreate}>
            <Plus />
            New branch
          </Button>
        )}
      </div>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Branch</TableHead>
                <TableHead>Code</TableHead>
                <TableHead className="hidden md:table-cell">Phone</TableHead>
                <TableHead className="hidden lg:table-cell">Currency</TableHead>
                {canWrite && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody className={branchesQuery.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 5 : 4}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No branches yet.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((branch) => (
                <TableRow key={branch.id}>
                  <TableCell>
                    <p className="font-medium">{branch.name}</p>
                    <p className="text-xs text-muted-foreground">{branch.city || "No city"}</p>
                  </TableCell>
                  <TableCell>{branch.code}</TableCell>
                  <TableCell className="hidden md:table-cell">{branch.phone || "—"}</TableCell>
                  <TableCell className="hidden lg:table-cell">{branch.currency || "—"}</TableCell>
                  {canWrite && (
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${branch.name}`}
                        onClick={() => openEdit(branch)}
                      >
                        <Pencil />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit branch" : "New branch"}</DialogTitle>
            <DialogDescription>
              {editing ? "Update this branch's details." : "Add a gym location."}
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
              <div className="space-y-2">
                <Label htmlFor="branch-name">Name</Label>
                <Input
                  id="branch-name"
                  value={form.name}
                  onChange={(event) => update({ name: event.target.value })}
                  required
                  maxLength={120}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-code">Code</Label>
                <Input
                  id="branch-code"
                  value={form.code}
                  onChange={(event) => update({ code: event.target.value })}
                  required
                  maxLength={20}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="branch-address1">Address line 1</Label>
              <Input
                id="branch-address1"
                value={form.address1}
                onChange={(event) => update({ address1: event.target.value })}
                maxLength={160}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="branch-address2">Address line 2</Label>
              <Input
                id="branch-address2"
                value={form.address2}
                onChange={(event) => update({ address2: event.target.value })}
                maxLength={160}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="branch-city">City</Label>
                <Input
                  id="branch-city"
                  value={form.city}
                  onChange={(event) => update({ city: event.target.value })}
                  maxLength={80}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-state">State</Label>
                <Input
                  id="branch-state"
                  value={form.state}
                  onChange={(event) => update({ state: event.target.value })}
                  maxLength={80}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-pincode">Pincode</Label>
                <Input
                  id="branch-pincode"
                  value={form.pincode}
                  onChange={(event) => update({ pincode: event.target.value })}
                  maxLength={10}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-phone">Phone</Label>
                <Input
                  id="branch-phone"
                  value={form.phone}
                  onChange={(event) => update({ phone: event.target.value })}
                  maxLength={20}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="branch-email">Email</Label>
              <Input
                id="branch-email"
                type="email"
                value={form.email}
                onChange={(event) => update({ email: event.target.value })}
                maxLength={160}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="branch-currency">Currency</Label>
                <Select value={form.currency} onValueChange={(value) => update({ currency: value })}>
                  <SelectTrigger id="branch-currency" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {currencies.map((currency) => (
                      <SelectItem key={currency.code} value={currency.code}>
                        {currency.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-timezone">Timezone</Label>
                <Input
                  id="branch-timezone"
                  value={form.timezone}
                  onChange={(event) => update({ timezone: event.target.value })}
                  maxLength={64}
                />
              </div>
            </div>
            {save.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {apiErrorText(save.error)}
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
    </div>
  );
}
