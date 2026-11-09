"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Plus,
  Search
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { StatusBadge } from "@/components/members/status-badge";
import { Badge } from "@/components/ui/badge";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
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
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiSend } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  EnquiriesResponse,
  EnquiryLookups,
  EnquiryRow
} from "@/lib/types";

const pageSize = 25;

const statuses = [
  { value: "all", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "converted", label: "Converted" },
  { value: "lost", label: "Lost" },
  { value: "deleted", label: "Deleted" }
];

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

const emptyFollowup = {
  assignedTo: "",
  response: "Follow up Again",
  convertibility: "Warm",
  dueDate: todayISO(),
  contactType: "Phone",
  notes: ""
};

export function EnquiriesTable({
  initialData,
  lookups
}: {
  initialData: EnquiriesResponse;
  lookups: EnquiryLookups;
}) {
  const { user, csrfToken } = useSession();
  const queryClient = useQueryClient();
  const canWrite = can(user, "enquiries:write");

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [followupFor, setFollowupFor] = useState<EnquiryRow | null>(null);
  const [followupForm, setFollowupForm] = useState(emptyFollowup);
  const [lostFor, setLostFor] = useState<EnquiryRow | null>(null);
  const [lostReason, setLostReason] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useQuery({
    queryKey: ["enquiries", { q: debouncedSearch, status, page }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (debouncedSearch) params.set("q", debouncedSearch);
      if (status) params.set("status", status);
      return apiGet<EnquiriesResponse>(`/enquiries?${params.toString()}`);
    },
    initialData: page === 1 && !debouncedSearch && !status ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["enquiries"] });
    queryClient.invalidateQueries({ queryKey: ["followups"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  }

  const addFollowup = useMutation({
    mutationFn: () =>
      apiSend(`/enquiries/${followupFor?.id}/followups`, {
        csrfToken,
        body: {
          assignedTo: followupForm.assignedTo ? Number(followupForm.assignedTo) : null,
          response: followupForm.response,
          convertibility: followupForm.convertibility,
          dueDate: followupForm.dueDate,
          contactType: followupForm.contactType,
          notes: followupForm.notes || null
        }
      }),
    onSuccess: () => {
      toast.success("Follow-up added");
      setFollowupFor(null);
      refresh();
    }
  });

  const markLost = useMutation({
    mutationFn: () =>
      apiSend(`/enquiries/${lostFor?.id}/lost`, {
        csrfToken,
        body: { reason: lostReason || null }
      }),
    onSuccess: () => {
      toast.success("Enquiry marked lost");
      setLostFor(null);
      setLostReason("");
      refresh();
    }
  });

  const remove = useMutation({
    mutationFn: (enquiry: EnquiryRow) =>
      apiSend(`/enquiries/${enquiry.id}/delete`, { csrfToken }),
    onSuccess: () => {
      toast.success("Enquiry removed");
      refresh();
    }
  });

  const data = query.data ?? initialData;
  const firstRow = data.total === 0 ? 0 : (data.page - 1) * data.limit + 1;
  const lastRow = Math.min(data.total, data.page * data.limit);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Enquiries</h1>
          <p className="text-sm text-muted-foreground">
            Track leads, follow up and convert them into memberships.
          </p>
        </div>
        {canWrite && (
          <Button asChild>
            <Link href="/enquiries/new">
              <Plus />
              New enquiry
            </Link>
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, phone or enquiry code"
                aria-label="Search enquiries"
                className="pl-8"
              />
            </div>
            <Select
              value={status || "all"}
              onValueChange={(value) => {
                setStatus(value === "all" ? "" : value);
                setPage(1);
              }}
            >
              <SelectTrigger className="sm:w-44" aria-label="Filter by status">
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

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Client</TableHead>
                <TableHead className="hidden md:table-cell">Date</TableHead>
                <TableHead className="hidden lg:table-cell">Source</TableHead>
                <TableHead className="hidden lg:table-cell">Handled by</TableHead>
                <TableHead className="hidden md:table-cell">Next follow-up</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {query.isPending &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow key={`skeleton-${index}`}>
                    <TableCell colSpan={8}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!query.isPending && data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">
                    No enquiries match these filters.
                  </TableCell>
                </TableRow>
              )}

              {!query.isPending &&
                data.rows.map((enquiry) => (
                  <TableRow key={enquiry.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {enquiry.code}
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/members/${enquiry.client_id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {[enquiry.first_name, enquiry.last_name].filter(Boolean).join(" ")}
                      </Link>
                      <p className="text-xs text-muted-foreground">{enquiry.phone}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {formatDate(enquiry.date)}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {enquiry.source_promo || "—"}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-muted-foreground">
                      {enquiry.handled_by_name || "—"}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {enquiry.next_followup ? (
                        <div>
                          <p>{formatDate(enquiry.next_followup)}</p>
                          <p className="text-xs text-muted-foreground">
                            {enquiry.next_assignee || "Unassigned"}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge status={enquiry.status} />
                        <Badge variant="secondary">{enquiry.stage}</Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${enquiry.code}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem asChild>
                            <Link href={`/members/${enquiry.client_id}`}>Open client</Link>
                          </DropdownMenuItem>
                          {canWrite && enquiry.status === "open" && (
                            <>
                              <DropdownMenuItem
                                onSelect={() => {
                                  setFollowupForm(emptyFollowup);
                                  addFollowup.reset();
                                  setFollowupFor(enquiry);
                                }}
                              >
                                Add follow-up
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Link href={`/members/${enquiry.client_id}?enquiry=${enquiry.id}&enquiryCode=${encodeURIComponent(enquiry.code)}`}>
                                  Convert to member
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onSelect={() => {
                                  setLostReason("");
                                  markLost.reset();
                                  setLostFor(enquiry);
                                }}
                              >
                                Mark lost
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => {
                                  if (
                                    window.confirm(
                                      `Delete enquiry ${enquiry.code}? This keeps the client record.`
                                    )
                                  ) {
                                    remove.mutate(enquiry);
                                  }
                                }}
                              >
                                Delete enquiry
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {firstRow}–{lastRow} of {data.total}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={data.page <= 1}
              >
                <ChevronLeft />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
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

      <Dialog open={followupFor !== null} onOpenChange={(open) => !open && setFollowupFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add follow-up</DialogTitle>
            <DialogDescription>
              {followupFor ? `${followupFor.code} · ${followupFor.first_name}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              addFollowup.mutate();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="followupAssignee">Assigned to</Label>
                <Select
                  value={followupForm.assignedTo || "me"}
                  onValueChange={(value) =>
                    setFollowupForm((current) => ({
                      ...current,
                      assignedTo: value === "me" ? "" : value
                    }))
                  }
                >
                  <SelectTrigger id="followupAssignee" className="w-full" aria-label="Assigned to">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="me">Me</SelectItem>
                    {lookups.staff.map((staff) => (
                      <SelectItem key={staff.id} value={String(staff.id)}>
                        {staff.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="followupDue">Due date</Label>
                <Input
                  id="followupDue"
                  type="date"
                  value={followupForm.dueDate}
                  onChange={(event) =>
                    setFollowupForm((current) => ({ ...current, dueDate: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="followupResponse">Response</Label>
                <Select
                  value={followupForm.response}
                  onValueChange={(value) =>
                    setFollowupForm((current) => ({ ...current, response: value }))
                  }
                >
                  <SelectTrigger id="followupResponse" className="w-full" aria-label="Response">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {lookups.responses.map((response) => (
                      <SelectItem key={response} value={response}>
                        {response}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="followupConvertibility">Convertibility</Label>
                <Select
                  value={followupForm.convertibility}
                  onValueChange={(value) =>
                    setFollowupForm((current) => ({ ...current, convertibility: value }))
                  }
                >
                  <SelectTrigger
                    id="followupConvertibility"
                    className="w-full"
                    aria-label="Convertibility"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {lookups.convertibility.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="followupContact">Contact type</Label>
                <Input
                  id="followupContact"
                  value={followupForm.contactType}
                  onChange={(event) =>
                    setFollowupForm((current) => ({ ...current, contactType: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="followupNotes">Notes</Label>
                <Textarea
                  id="followupNotes"
                  rows={2}
                  value={followupForm.notes}
                  onChange={(event) =>
                    setFollowupForm((current) => ({ ...current, notes: event.target.value }))
                  }
                />
              </div>
            </div>
            {addFollowup.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {addFollowup.error.message}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFollowupFor(null)}
                disabled={addFollowup.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={addFollowup.isPending}>
                {addFollowup.isPending ? "Saving…" : "Add follow-up"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={lostFor !== null} onOpenChange={(open) => !open && setLostFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark enquiry lost</DialogTitle>
            <DialogDescription>
              {lostFor ? `${lostFor.code} · ${lostFor.first_name}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              markLost.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="lostReason">Reason</Label>
              <Textarea
                id="lostReason"
                rows={3}
                placeholder="Chose another gym, budget, no response…"
                value={lostReason}
                onChange={(event) => setLostReason(event.target.value)}
              />
            </div>
            {markLost.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {markLost.error.message}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLostFor(null)}
                disabled={markLost.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={markLost.isPending}>
                {markLost.isPending ? "Saving…" : "Mark lost"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
