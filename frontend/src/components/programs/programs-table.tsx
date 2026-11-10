"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Power, Search, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { apiSend } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { ProgramsResponse } from "@/lib/types";

export function ProgramsTable({ initialData }: { initialData: ProgramsResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "classes:write");

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  const toggle = useMutation({
    mutationFn: (id: number) => apiSend(`/programs/${id}/toggle`, { csrfToken }),
    onSuccess: () => {
      toast.success("Program availability updated");
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      router.refresh();
    }
  });

  const term = search.trim().toLowerCase();
  const rows = initialData.rows.filter((row) => {
    if (activeFilter === "1" && !row.active) return false;
    if (activeFilter === "0" && row.active) return false;
    if (!term) return true;
    return [row.name, row.description, row.schedule, row.trainer_name]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(term));
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Programs</h1>
          <p className="text-sm text-muted-foreground">
            Structured programs, their trainer, dates and enrolled members.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/programs/attendance">Attendance</Link>
          </Button>
          {canWrite && (
            <Button asChild>
              <Link href="/programs/new">
                <Plus />
                New program
              </Link>
            </Button>
          )}
        </div>
      </div>

      {toggle.error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {toggle.error.message}
        </p>
      )}

      <Card>
        <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search programs"
              className="pl-8"
              aria-label="Search programs"
            />
          </div>
          <Select value={activeFilter} onValueChange={setActiveFilter}>
            <SelectTrigger className="w-40" aria-label="Program status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All programs</SelectItem>
              <SelectItem value="1">Active</SelectItem>
              <SelectItem value="0">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Program</TableHead>
                <TableHead className="hidden md:table-cell">Trainer</TableHead>
                <TableHead className="hidden lg:table-cell">Schedule</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Enrolled</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                    No programs match this filter.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-medium">{row.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.description || "No description"}
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {row.trainer_name ?? "—"}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">{row.schedule ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {row.start_date || row.end_date
                      ? `${formatDate(row.start_date)} – ${formatDate(row.end_date)}`
                      : "Open ended"}
                  </TableCell>
                  <TableCell>
                    {row.enrolled}/{row.capacity === 0 ? "∞" : row.capacity}
                  </TableCell>
                  <TableCell>{formatINR(row.price_paise)}</TableCell>
                  <TableCell>
                    <Badge variant={row.active ? "default" : "secondary"}>
                      {row.active ? "active" : "inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon-sm" asChild>
                        <Link
                          href={`/programs/${row.id}/members`}
                          aria-label={`Members of ${row.name}`}
                        >
                          <Users />
                        </Link>
                      </Button>
                      {canWrite && (
                        <>
                          <Button variant="ghost" size="icon-sm" asChild>
                            <Link href={`/programs/${row.id}/edit`} aria-label={`Edit ${row.name}`}>
                              <Pencil />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${row.active ? "Disable" : "Enable"} ${row.name}`}
                            onClick={() => toggle.mutate(row.id)}
                            disabled={toggle.isPending && toggle.variables === row.id}
                          >
                            <Power />
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
