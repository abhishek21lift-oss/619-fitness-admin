"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Power, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { StaffFormDialog } from "@/components/staff/staff-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiGet, apiSend } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { StaffResponse, StaffRow } from "@/lib/types";

const roles = ["manager", "front_desk", "trainer"];

export function StaffTable({ initialData }: { initialData: StaffResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "staff:write");

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");
  const [formFor, setFormFor] = useState<StaffRow | null | undefined>(undefined);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useQuery({
    queryKey: ["staff", { q: debouncedSearch, role, active }],
    queryFn: () => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("q", debouncedSearch);
      if (role) params.set("role", role);
      if (active) params.set("active", active);
      return apiGet<StaffResponse>(`/staff${params.size ? `?${params.toString()}` : ""}`);
    },
    initialData: !debouncedSearch && !role && !active ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const toggle = useMutation({
    mutationFn: (id: number) => apiSend(`/staff/${id}/toggle`, { csrfToken }),
    onSuccess: () => {
      toast.success("Staff status updated");
      queryClient.invalidateQueries({ queryKey: ["staff"] });
      router.refresh();
    }
  });

  function toggleTarget(row: StaffRow) {
    if (row.id === user.id) {
      toast.error("You cannot disable your own account.");
      return;
    }
    toggle.mutate(row.id);
  }

  const data = query.data ?? initialData;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Staff</h1>
          <p className="text-sm text-muted-foreground">
            Front desk, trainers and managers for this branch.
          </p>
        </div>
        {canWrite && (
          <Button onClick={() => setFormFor(null)}>
            <Plus />
            New staff
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="staffSearch" className="text-xs text-muted-foreground">
                Search
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="staffSearch"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Name, email or phone"
                  className="pl-8"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="staffRoleFilter" className="text-xs text-muted-foreground">
                Role
              </Label>
              <Select
                value={role || "all"}
                onValueChange={(value) => setRole(value === "all" ? "" : value)}
              >
                <SelectTrigger id="staffRoleFilter" aria-label="Filter by role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  {roles.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option.replace("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="staffActiveFilter" className="text-xs text-muted-foreground">
                Status
              </Label>
              <Select
                value={active || "all"}
                onValueChange={(value) => setActive(value === "all" ? "" : value)}
              >
                <SelectTrigger id="staffActiveFilter" aria-label="Filter by active status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All staff</SelectItem>
                  <SelectItem value="1">Active</SelectItem>
                  <SelectItem value="0">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {query.isError && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <span>{query.error.message}</span>
              <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                Retry
              </Button>
            </div>
          )}
          {toggle.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {toggle.error.message}
            </p>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="hidden lg:table-cell">Contact</TableHead>
                <TableHead className="hidden lg:table-cell">Designation</TableHead>
                <TableHead className="hidden md:table-cell">Clients</TableHead>
                <TableHead className="hidden md:table-cell">Upcoming</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {query.isPending &&
                Array.from({ length: 5 }).map((_, index) => (
                  <TableRow key={`skeleton-${index}`}>
                    <TableCell colSpan={8}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!query.isPending && data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                    No staff match these filters.
                  </TableCell>
                </TableRow>
              )}
              {!query.isPending &&
                data.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <p className="font-medium">{row.name}</p>
                      <p className="text-xs text-muted-foreground">{row.email}</p>
                    </TableCell>
                    <TableCell className="capitalize">{row.role.replace("_", " ")}</TableCell>
                    <TableCell className="hidden lg:table-cell text-muted-foreground">
                      {row.phone || "—"}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {row.designation || "—"}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{row.clients}</TableCell>
                    <TableCell className="hidden md:table-cell">{row.upcoming_classes}</TableCell>
                    <TableCell>
                      <Badge variant={row.is_active ? "default" : "secondary"}>
                        {row.is_active ? "active" : "inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {canWrite && (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${row.name}`}
                            onClick={() => setFormFor(row)}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${row.is_active ? "Disable" : "Enable"} ${row.name}`}
                            onClick={() => toggleTarget(row)}
                            disabled={toggle.isPending && toggle.variables === row.id}
                          >
                            <Power />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {formFor !== undefined && (
        <StaffFormDialog
          key={formFor?.id ?? "new"}
          staff={formFor ?? undefined}
          onClose={() => setFormFor(undefined)}
        />
      )}
    </div>
  );
}
