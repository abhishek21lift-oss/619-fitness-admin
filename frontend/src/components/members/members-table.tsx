"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, Search, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { StatusBadge } from "@/components/members/status-badge";
import { ListEmpty, ListRow, ListSection } from "@/components/ios/list-row";
import { PageHeader } from "@/components/ios/page-header";
import { apiGet } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { MembersResponse } from "@/lib/types";

const pageSize = 25;

function fullName(first: string, last: string | null) {
  return [first, last].filter(Boolean).join(" ");
}

function initials(first: string, last: string | null) {
  return `${first.slice(0, 1)}${last ? last.slice(0, 1) : ""}`.toUpperCase();
}

const statuses = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "enquiry", label: "Enquiry" },
  { value: "frozen", label: "Frozen" },
  { value: "expired", label: "Expired" },
  { value: "inactive", label: "Inactive" }
];

export function MembersTable({ initialData }: { initialData: MembersResponse }) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useQuery({
    queryKey: ["members", { q: debouncedSearch, status, page }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (debouncedSearch) params.set("q", debouncedSearch);
      if (status) params.set("status", status);
      return apiGet<MembersResponse>(`/members?${params.toString()}`);
    },
    initialData:
      page === 1 && !debouncedSearch && !status ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const data = query.data ?? initialData;
  const firstRow = data.total === 0 ? 0 : (data.page - 1) * data.limit + 1;
  const lastRow = Math.min(data.total, data.page * data.limit);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Members"
        subtitle="Search, filter and open member profiles."
        actions={
          <>
            <Button variant="outline" asChild className="h-11">
              <Link href="/members/referrals">
                <Users />
                Referrals
              </Link>
            </Button>
            <Button asChild className="h-11">
              <Link href="/members/new">
                <Plus />
                New member
              </Link>
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, phone, code or email"
                aria-label="Search members"
                className="ios-search w-full pl-9 text-base"
              />
            </div>
            <Select
              value={status || "all"}
              onValueChange={(value) => {
                setStatus(value === "all" ? "" : value);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-11 sm:w-44" aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statuses.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {query.isError && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <span>{query.error.message}</span>
              <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                Retry
              </Button>
            </div>
          )}

          <div className="hidden md:block">
            <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="hidden md:table-cell">Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Trainer</TableHead>
                <TableHead className="hidden text-right md:table-cell">Membership ends</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {query.isPending &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow key={`skeleton-${index}`}>
                    <TableCell colSpan={6}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!query.isPending && data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                    No members match these filters.
                  </TableCell>
                </TableRow>
              )}

              {!query.isPending &&
                data.rows.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">{member.code}</TableCell>
                    <TableCell>
                      <Link
                        href={`/members/${member.id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {[member.first_name, member.last_name].filter(Boolean).join(" ")}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{member.phone}</TableCell>
                    <TableCell>
                      <StatusBadge status={member.status} />
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">
                      {member.trainer_name || "—"}
                    </TableCell>
                    <TableCell className="hidden text-right text-muted-foreground md:table-cell">
                      {formatDate(member.membership_end)}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
          </div>

          <div className="md:hidden">
            <ListSection>
              {query.isPending &&
                Array.from({ length: 3 }).map((_, index) => (
                  <div key={`skeleton-${index}`} className="ios-row">
                    <Skeleton className="h-10 w-full" />
                  </div>
                ))}

              {!query.isPending && data.rows.length === 0 && (
                <ListEmpty>No members match these filters.</ListEmpty>
              )}

              {!query.isPending &&
                data.rows.map((member) => (
                  <ListRow
                    key={member.id}
                    href={`/members/${member.id}`}
                    leading={
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--ios-fill)] text-[13px] font-semibold text-[var(--ios-tint)]">
                        {initials(member.first_name, member.last_name)}
                      </span>
                    }
                    title={fullName(member.first_name, member.last_name)}
                    subtitle={`${member.code} · ${member.phone}${
                      member.trainer_name ? ` · ${member.trainer_name}` : ""
                    }`}
                    trailing={<StatusBadge status={member.status} />}
                  />
                ))}
            </ListSection>
          </div>

          <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] text-[var(--ios-secondary)] md:text-sm md:text-muted-foreground">
              Showing {firstRow}–{lastRow} of {data.total}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="lg"
                className="min-h-11 min-w-11"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={data.page <= 1}
              >
                <ChevronLeft />
                Previous
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="min-h-11 min-w-11"
                onClick={() => setPage((current) => current + 1)}
                disabled={data.page * data.limit >= data.total}
              >
                Next
                <ChevronRight />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
