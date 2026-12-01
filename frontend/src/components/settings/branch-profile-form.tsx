"use client";

import { useMutation } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { ApiError, apiSend } from "@/lib/api";
import type { BranchProfileJson } from "@/lib/types";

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
  gstNo: string;
  currency: string;
  timezone: string;
};

function toForm(branch: BranchProfileJson): FormState {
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
    gstNo: branch.gst_no ?? "",
    currency: branch.currency,
    timezone: branch.timezone
  };
}

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

export function BranchProfileForm({ initialBranch }: { initialBranch: BranchProfileJson }) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => toForm(initialBranch));

  const save = useMutation({
    mutationFn: () =>
      apiSend<BranchProfileJson>("/settings/branch", {
        method: "PATCH",
        csrfToken,
        body: form
      }),
    onSuccess: (branch) => {
      toast.success("Branch profile saved");
      setForm(toForm(branch));
      router.refresh();
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  function update(patch: Partial<FormState>) {
    setForm((previous) => ({ ...previous, ...patch }));
  }

  return (
    <div className="space-y-6">
      <Link
        href="/settings"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to settings
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Branch profile</h1>
        <p className="text-sm text-muted-foreground">
          This fitness center&apos;s identity, address and contact details.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Shown on receipts, invoices and the member app.</CardDescription>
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
                  minLength={2}
                  maxLength={20}
                />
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
              <div className="space-y-2">
                <Label htmlFor="branch-gstin">GSTIN</Label>
                <Input
                  id="branch-gstin"
                  value={form.gstNo}
                  onChange={(event) => update({ gstNo: event.target.value })}
                  maxLength={15}
                />
                <p className="text-xs text-muted-foreground">
                  15-character GSTIN, leave blank if not registered
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="branch-currency">Currency</Label>
                <Select
                  value={form.currency}
                  onValueChange={(value) => update({ currency: value })}
                >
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
                  required
                  maxLength={64}
                />
              </div>
            </div>

            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save profile"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
