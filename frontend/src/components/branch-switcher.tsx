"use client";

import { useEffect, useId } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { useSession } from "@/components/session-provider";
import { readBranchCookie, writeBranchCookie } from "@/lib/branch-cookie";
import { cn } from "@/lib/utils";

export function BranchSwitcher({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { user, branches } = useSession();
  const branchId = useId();

  useEffect(() => {
    const stored = readBranchCookie();
    if (stored != null && !branches.some((branch) => branch.id === stored)) {
      writeBranchCookie(user.branch_id);
      window.location.reload();
    }
  }, [branches, user.branch_id]);

  if (branches.length < 2) return null;

  return (
    <div className={cn("space-y-1.5", tone === "dark" && "mb-4")}>
      <label
        htmlFor={branchId}
        className={
          tone === "dark"
            ? "text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55"
            : "text-[13px] text-[var(--ios-secondary)]"
        }
      >
        Branch
      </label>
      <Select
        value={String(user.branch_id)}
        onValueChange={(value) => {
          writeBranchCookie(Number(value));
          window.location.reload();
        }}
      >
        <SelectTrigger
          id={branchId}
          aria-label="Active branch"
          className={
            tone === "dark"
              ? "w-full border-white/15 bg-white/8 text-white/80 hover:bg-white/10 focus-visible:ring-white/70"
              : "h-11 w-full rounded-[10px] border-0 bg-[var(--ios-fill)] px-3 text-[17px] text-[var(--ios-label)]"
          }
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {branches.map((branch) => (
            <SelectItem key={branch.id} value={String(branch.id)}>
              {branch.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
