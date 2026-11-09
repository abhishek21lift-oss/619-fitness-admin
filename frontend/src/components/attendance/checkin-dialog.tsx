"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { StatusBadge } from "@/components/members/status-badge";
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
import { apiGet, apiSend } from "@/lib/api";
import type { Member, MembersResponse } from "@/lib/types";

export function CheckinDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selected, setSelected] = useState<Member | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setSelected(null);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const members = useQuery({
    queryKey: ["members", "checkin", debouncedSearch],
    queryFn: () =>
      apiGet<MembersResponse>(
        `/members?q=${encodeURIComponent(debouncedSearch)}&limit=10`
      ),
    enabled: open
  });

  const checkIn = useMutation({
    mutationFn: () =>
      apiSend("/attendance/check-in", { csrfToken, body: { clientId: selected?.id } }),
    onSuccess: () => {
      toast.success("Member checked in");
      queryClient.invalidateQueries({ queryKey: ["attendance"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.refresh();
      onOpenChange(false);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setSearch("");
          setDebouncedSearch("");
          setSelected(null);
          checkIn.reset();
        }
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Check in member</DialogTitle>
          <DialogDescription>Search by name, phone or member code.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search members"
              aria-label="Search members to check in"
              className="pl-8"
            />
          </div>

          {members.isFetching && (
            <p className="text-sm text-muted-foreground">Searching…</p>
          )}
          {members.isError && (
            <p className="text-sm text-destructive">{members.error.message}</p>
          )}

          <div className="max-h-64 space-y-1 overflow-y-auto">
            {(members.data?.rows ?? []).map((member) => (
              <button
                key={member.id}
                type="button"
                onClick={() => {
                  setSelected(member);
                  checkIn.reset();
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  selected?.id === member.id ? "border-primary bg-primary/5" : "hover:bg-muted"
                }`}
              >
                <span>
                  <span className="font-medium">
                    {[member.first_name, member.last_name].filter(Boolean).join(" ")}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {member.code} · {member.phone}
                  </span>
                </span>
                <StatusBadge status={member.status} />
              </button>
            ))}
            {members.isSuccess && members.data.rows.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No members match that search.
              </p>
            )}
          </div>

          {selected && (
            <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              <Label className="text-xs text-muted-foreground">Selected</Label>
              <p className="font-medium">
                {[selected.first_name, selected.last_name].filter(Boolean).join(" ")} ·{" "}
                {selected.code}
              </p>
            </div>
          )}

          {checkIn.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {checkIn.error.message}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={checkIn.isPending}>
            Cancel
          </Button>
          <Button onClick={() => checkIn.mutate()} disabled={!selected || checkIn.isPending}>
            {checkIn.isPending ? "Checking in…" : "Check in"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
