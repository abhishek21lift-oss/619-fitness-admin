"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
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
import { apiGet, apiSend } from "@/lib/api";
import type { BranchListResponse, StaffRow } from "@/lib/types";

const roles = [
  { value: "front_desk", label: "Front desk" },
  { value: "trainer", label: "Trainer" }
];

const salaryPeriods = ["month", "day", "session", "hour"];

type FormState = {
  name: string;
  email: string;
  phone: string;
  designation: string;
  employeeType: string;
  serviceType: string;
  experienceYears: string;
  clientLimit: string;
  showInApp: boolean;
  salaryPaise: number;
  salaryPeriod: string;
  latePenaltyPaise: number;
  deductAbsent: boolean;
  address1: string;
  city: string;
  state: string;
  pincode: string;
  password: string;
  role: string;
  branchIds: number[];
};

function initialState(staff: StaffRow | undefined, homeBranchId: number): FormState {
  return {
    name: staff?.name ?? "",
    email: staff?.email ?? "",
    phone: staff?.phone ?? "",
    designation: staff?.designation ?? "",
    employeeType: staff?.employee_type ?? "",
    serviceType: staff?.service_type ?? "",
    experienceYears: staff?.experience_years != null ? String(staff.experience_years) : "",
    clientLimit: staff?.client_limit != null ? String(staff.client_limit) : "",
    showInApp: staff?.show_in_app ?? true,
    salaryPaise: staff?.salary_paise ?? 0,
    salaryPeriod: staff?.salary_period ?? "month",
    latePenaltyPaise: staff?.late_penalty_paise ?? 0,
    deductAbsent: staff?.deduct_absent ?? false,
    address1: staff?.address1 ?? "",
    city: staff?.city ?? "",
    state: staff?.state ?? "",
    pincode: staff?.pincode ?? "",
    password: "",
    role: staff?.role ?? "front_desk",
    branchIds: [...new Set([homeBranchId, ...(staff?.branch_ids ?? [])])]
  };
}

function numberOrNull(value: string) {
  return value === "" ? null : Number(value);
}

export function StaffFormDialog({
  staff,
  onClose
}: {
  staff?: StaffRow;
  onClose: () => void;
}) {
  const { csrfToken, user } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(() =>
    initialState(staff, staff?.branch_id ?? user.branch_id)
  );

  const branchesQuery = useQuery({
    queryKey: ["branches"],
    queryFn: () => apiGet<BranchListResponse>("/branches"),
    enabled: user.role === "owner"
  });

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        designation: form.designation.trim(),
        employeeType: form.employeeType.trim(),
        serviceType: form.serviceType.trim(),
        experienceYears: numberOrNull(form.experienceYears),
        clientLimit: numberOrNull(form.clientLimit),
        showInApp: form.showInApp,
        salaryPaise: form.salaryPaise,
        salaryPeriod: form.salaryPeriod,
        latePenaltyPaise: form.latePenaltyPaise,
        deductAbsent: form.deductAbsent,
        address1: form.address1.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        ...(user.role === "owner" ? { branchIds: form.branchIds } : {})
      };
      if (staff) {
        return apiSend(`/staff/${staff.id}`, {
          method: "PATCH",
          csrfToken,
          body: { ...body, ...(form.password ? { password: form.password } : {}) }
        });
      }
      return apiSend("/staff", {
        csrfToken,
        body: { ...body, role: form.role, password: form.password }
      });
    },
    onSuccess: () => {
      toast.success(staff ? "Staff member updated" : "Staff member created");
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      router.refresh();
      onClose();
    }
  });

  const passwordTooShort = form.password.length > 0 && form.password.length < 8;
  const disabled =
    save.isPending ||
    !form.name.trim() ||
    !form.email.trim() ||
    passwordTooShort ||
    (!staff && form.password.length < 8);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{staff ? "Edit staff" : "New staff"}</DialogTitle>
          <DialogDescription>
            {staff ? "Update identity, employment and salary details." : "Create a front-desk or trainer account."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="staffName">Name</Label>
              <Input
                id="staffName"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffEmail">Email</Label>
              <Input
                id="staffEmail"
                type="email"
                value={form.email}
                onChange={(event) => update("email", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffPhone">Phone</Label>
              <Input
                id="staffPhone"
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffDesignation">Designation</Label>
              <Input
                id="staffDesignation"
                value={form.designation}
                onChange={(event) => update("designation", event.target.value)}
              />
            </div>
            {!staff && (
              <div className="space-y-2">
                <Label htmlFor="staffRole">Role</Label>
                <Select value={form.role} onValueChange={(value) => update("role", value)}>
                  <SelectTrigger id="staffRole" aria-label="Role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="staffEmployeeType">Employment type</Label>
              <Input
                id="staffEmployeeType"
                placeholder="Full time"
                value={form.employeeType}
                onChange={(event) => update("employeeType", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffServiceType">Service type</Label>
              <Input
                id="staffServiceType"
                value={form.serviceType}
                onChange={(event) => update("serviceType", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffExperience">Experience (years)</Label>
              <Input
                id="staffExperience"
                type="number"
                min={0}
                value={form.experienceYears}
                onChange={(event) => update("experienceYears", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffClientLimit">Client limit</Label>
              <Input
                id="staffClientLimit"
                type="number"
                min={0}
                value={form.clientLimit}
                onChange={(event) => update("clientLimit", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffSalary">Salary</Label>
              <MoneyInput
                id="staffSalary"
                value={form.salaryPaise}
                onChange={(paise) => update("salaryPaise", paise)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffSalaryPeriod">Salary period</Label>
              <Select
                value={form.salaryPeriod}
                onValueChange={(value) => update("salaryPeriod", value)}
              >
                <SelectTrigger id="staffSalaryPeriod" aria-label="Salary period">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {salaryPeriods.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffLatePenalty">Late penalty</Label>
              <MoneyInput
                id="staffLatePenalty"
                value={form.latePenaltyPaise}
                onChange={(paise) => update("latePenaltyPaise", paise)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="staffAddress">Address</Label>
              <Input
                id="staffAddress"
                value={form.address1}
                onChange={(event) => update("address1", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffCity">City</Label>
              <Input
                id="staffCity"
                value={form.city}
                onChange={(event) => update("city", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staffPincode">Pincode</Label>
              <Input
                id="staffPincode"
                value={form.pincode}
                onChange={(event) => update("pincode", event.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={form.showInApp}
                onChange={(event) => update("showInApp", event.target.checked)}
              />
              Show in app
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={form.deductAbsent}
                onChange={(event) => update("deductAbsent", event.target.checked)}
              />
              Deduct absent days
            </label>
          </div>

          {user.role === "owner" && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Allowed branches</legend>
              <p className="text-xs text-muted-foreground">
                The home branch is always included.
              </p>
              {branchesQuery.isLoading && (
                <p className="text-xs text-muted-foreground">Loading branches…</p>
              )}
              {branchesQuery.data?.rows.map((branch) => {
                const homeBranchId = staff?.branch_id ?? user.branch_id;
                const isHome = branch.id === homeBranchId;
                const checked = isHome || form.branchIds.includes(branch.id);
                return (
                  <label key={branch.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={checked}
                      disabled={isHome}
                      onChange={(event) =>
                        update(
                          "branchIds",
                          event.target.checked
                            ? [...form.branchIds, branch.id]
                            : form.branchIds.filter((id) => id !== branch.id)
                        )
                      }
                    />
                    {branch.name}
                    {isHome && <span className="text-xs text-muted-foreground">(home)</span>}
                  </label>
                );
              })}
            </fieldset>
          )}

          <div className="space-y-2">
            <Label htmlFor="staffPassword">
              {staff ? "New password (optional)" : "Password"}
            </Label>
            <Input
              id="staffPassword"
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(event) => update("password", event.target.value)}
            />
            {passwordTooShort && (
              <p className="text-sm text-destructive">Password must be at least 8 characters.</p>
            )}
          </div>

          {save.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {save.error.message}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={disabled}>
              {save.isPending ? "Saving…" : staff ? "Save changes" : "Create staff"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
