"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogIn, LogOut, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckinDialog } from "@/components/attendance/checkin-dialog";
import { useSession } from "@/components/session-provider";
import { StatusBadge } from "@/components/members/status-badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiGet, apiSend } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { ListEmpty, ListRow, ListSection } from "@/components/ios/list-row";
import { PageHeader } from "@/components/ios/page-header";
import type { TrafficResponse } from "@/lib/types";

const statuses = ["active", "expired", "frozen", "inactive", "enquiry"];

function fullName(first: string, last: string | null) {
  return [first, last].filter(Boolean).join(" ");
}

function initials(first: string, last: string | null) {
  return `${first.slice(0, 1)}${last ? last.slice(0, 1) : ""}`.toUpperCase();
}

export function TrafficTable({ initialData }: { initialData: TrafficResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "attendance:write");

  const [from, setFrom] = useState(initialData.from);
  const [to, setTo] = useState(initialData.to);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [currentOnly, setCurrentOnly] = useState(false);
  const [checkinOpen, setCheckinOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useQuery({
    queryKey: ["attendance", "traffic", { from, to, q: debouncedSearch, status, currentOnly }],
    queryFn: () => {
      const params = new URLSearchParams({ from, to });
      if (debouncedSearch) params.set("q", debouncedSearch);
      if (status) params.set("status", status);
      if (currentOnly) params.set("current", "1");
      return apiGet<TrafficResponse>(`/attendance/traffic?${params.toString()}`);
    },
    initialData:
      from === initialData.from &&
      to === initialData.to &&
      !debouncedSearch &&
      !status &&
      !currentOnly
        ? initialData
        : undefined,
    placeholderData: (previous) => previous
  });

  const checkOut = useMutation({
    mutationFn: (attendanceId: number) =>
      apiSend(`/attendance/${attendanceId}/check-out`, { csrfToken }),
    onSuccess: () => {
      toast.success("Member checked out");
      queryClient.invalidateQueries({ queryKey: ["attendance"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.refresh();
    }
  });

  const data = query.data ?? initialData;
  const summary = data.summary;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Check-ins"
        subtitle="Members in the gym right now and daily footfall."
        actions={
          canWrite ? (
            <Button className="h-11" onClick={() => setCheckinOpen(true)}>
              <LogIn />
              Check in member
            </Button>
          ) : undefined
        }
      />

      <div className="space-y-3 md:hidden">
        <section className="ios-group">
          <div className="grid grid-cols-2 gap-px bg-[var(--ios-separator)]">
            {[
              { label: "Check-ins", value: summary.checkins },
              { label: "Currently in", value: summary.current }
            ].map((metric) => (
              <div key={metric.label} className="bg-[var(--ios-surface)] px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ios-secondary)]">
                  {metric.label}
                </p>
                <p className="mt-1 text-[28px] font-semibold leading-none tabular-nums tracking-[-0.03em]">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        </section>
        <section className="ios-group">
          <div className="grid grid-cols-3 gap-px bg-[var(--ios-separator)]">
            {[
              { label: "Men", value: summary.men },
              { label: "Women", value: summary.women },
              { label: "Other", value: summary.other }
            ].map((metric) => (
              <div key={metric.label} className="bg-[var(--ios-surface)] px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ios-secondary)]">
                  {metric.label}
                </p>
                <p className="mt-1 text-[22px] font-semibold leading-none tabular-nums tracking-[-0.02em]">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="hidden gap-3 md:grid sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Check-ins", value: summary.checkins },
          { label: "Currently in", value: summary.current },
          { label: "Men", value: summary.men },
          { label: "Women", value: summary.women },
          { label: "Other", value: summary.other }
        ].map((card) => (
          <Card key={card.label}>
            <CardContent className="py-4">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {card.label}
              </p>
              <p className="text-2xl font-semibold">{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="trafficFrom" className="text-xs text-muted-foreground">
                From
              </Label>
              <Input
                id="trafficFrom"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="h-11 md:h-8"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="trafficTo" className="text-xs text-muted-foreground">
                To
              </Label>
              <Input
                id="trafficTo"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="h-11 md:h-8"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="trafficSearch" className="text-xs text-muted-foreground">
                Search
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="trafficSearch"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Name, phone or code"
                  className="ios-search w-full pl-9 text-base"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="trafficStatus" className="text-xs text-muted-foreground">
                Member status
              </Label>
              <Select
                value={status || "all"}
                onValueChange={(value) => setStatus(value === "all" ? "" : value)}
              >
                <SelectTrigger id="trafficStatus" aria-label="Member status" className="h-11 md:h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {statuses.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <label className="flex min-h-11 w-fit items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={currentOnly}
              onChange={(event) => setCurrentOnly(event.target.checked)}
            />
            Currently checked in only
          </label>

          {query.isError && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <span>{query.error.message}</span>
              <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                Retry
              </Button>
            </div>
          )}
          {checkOut.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {checkOut.error.message}
            </p>
          )}

          <div className="hidden md:block">
            <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Plan</TableHead>
                <TableHead>Check-in</TableHead>
                <TableHead>Check-out</TableHead>
                <TableHead className="hidden md:table-cell">Source</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {!query.isPending && data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">
                    No check-ins in this range.
                  </TableCell>
                </TableRow>
              )}
              {query.isPending &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow key={`skeleton-${index}`}>
                    <TableCell colSpan={7}>
                      <div className="h-5 animate-pulse rounded bg-muted" />
                    </TableCell>
                  </TableRow>
                ))}
              {!query.isPending &&
                data.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link
                        href={`/members/${row.client_id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {[row.first_name, row.last_name].filter(Boolean).join(" ")}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {row.client_code} · {row.phone}
                      </p>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.client_status} />
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {row.plan_name || "—"}
                      {row.end_date && (
                        <p className="text-xs text-muted-foreground">ends {row.end_date}</p>
                      )}
                    </TableCell>
                    <TableCell>{formatDateTime(row.checkin_at)}</TableCell>
                    <TableCell>
                      {row.checkout_at ? (
                        formatDateTime(row.checkout_at)
                      ) : (
                        <span className="text-muted-foreground">Open</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-muted-foreground">
                      {row.source}
                      {row.batch_name ? ` · ${row.batch_name}` : ""}
                    </TableCell>
                    <TableCell className="text-right">
                      {canWrite && !row.checkout_at && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => checkOut.mutate(row.id)}
                          disabled={checkOut.isPending && checkOut.variables === row.id}
                        >
                          <LogOut />
                          Check out
                        </Button>
                      )}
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
                    <div className="h-10 w-full animate-pulse rounded bg-muted" />
                  </div>
                ))}

              {!query.isPending && data.rows.length === 0 && (
                <ListEmpty>No check-ins in this range.</ListEmpty>
              )}

              {!query.isPending &&
                data.rows.map((row) => {
                  const name = fullName(row.first_name, row.last_name);
                  return (
                    <ListRow
                      key={row.id}
                      leading={
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--ios-fill)] text-[13px] font-semibold text-[var(--ios-tint)]">
                          {initials(row.first_name, row.last_name)}
                        </span>
                      }
                      title={
                        <Link
                          href={`/members/${row.client_id}`}
                          className="hover:underline"
                        >
                          {name}
                        </Link>
                      }
                      subtitle={
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate">
                            {row.client_code} · {row.phone} · {row.source}
                          </span>
                          <StatusBadge status={row.client_status} />
                        </span>
                      }
                      trailing={
                        <div className="flex flex-col items-end gap-1.5">
                          <span className="text-[11px] text-[var(--ios-secondary)]">
                            {formatDateTime(row.checkin_at)}
                          </span>
                          {canWrite && !row.checkout_at && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="min-h-11"
                              aria-label={`Check out ${name}`}
                              onClick={() => checkOut.mutate(row.id)}
                              disabled={checkOut.isPending && checkOut.variables === row.id}
                            >
                              <LogOut />
                              Check out
                            </Button>
                          )}
                        </div>
                      }
                    />
                  );
                })}
            </ListSection>
          </div>
        </CardContent>
      </Card>

      <CheckinDialog open={checkinOpen} onOpenChange={setCheckinOpen} />
    </div>
  );
}
