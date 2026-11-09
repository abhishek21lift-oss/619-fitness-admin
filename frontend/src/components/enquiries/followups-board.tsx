"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, Check, CalendarClock, PhoneCall, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiSend } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { EnquiryLookups, FollowupRow, FollowupsResponse } from "@/lib/types";

const tabs = [
  { value: "open", label: "Open" },
  { value: "due", label: "Due" },
  { value: "missed", label: "Missed" },
  { value: "done", label: "Done" },
  { value: "closed", label: "Closed" },
  { value: "expected", label: "Expected" }
] as const;

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function clientName(row: FollowupRow) {
  return [row.first_name, row.last_name].filter(Boolean).join(" ");
}

export function FollowupsBoard({
  initialData,
  lookups
}: {
  initialData: FollowupsResponse;
  lookups: EnquiryLookups;
}) {
  const { user, csrfToken } = useSession();
  const queryClient = useQueryClient();
  const canWrite = can(user, "enquiries:write");

  const [tab, setTab] = useState("open");
  const [staffId, setStaffId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selected, setSelected] = useState<number[]>([]);

  const [completeFor, setCompleteFor] = useState<FollowupRow | null>(null);
  const [completeForm, setCompleteForm] = useState({
    outcome: "done",
    response: "Follow up Again",
    notes: ""
  });
  const [rescheduleFor, setRescheduleFor] = useState<FollowupRow | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(todayISO());
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferTo, setTransferTo] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    clientCode: "",
    type: "Enquiry",
    assignedTo: "",
    dueDate: todayISO(),
    contactType: "Phone",
    notes: ""
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useQuery({
    queryKey: ["followups", { tab, staffId, from, to, q: debouncedSearch }],
    queryFn: () => {
      const params = new URLSearchParams({ tab });
      if (staffId) params.set("staffId", staffId);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (debouncedSearch) params.set("q", debouncedSearch);
      return apiGet<FollowupsResponse>(`/followups?${params.toString()}`);
    },
    initialData:
      tab === "open" && !staffId && !from && !to && !debouncedSearch ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["followups"] });
    queryClient.invalidateQueries({ queryKey: ["enquiries"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  }

  function resetSelection() {
    setSelected([]);
  }

  const complete = useMutation({
    mutationFn: () =>
      apiSend(`/followups/${completeFor?.id}/complete`, {
        csrfToken,
        body: {
          outcome: completeForm.outcome,
          response: completeForm.response || null,
          notes: completeForm.notes || null
        }
      }),
    onSuccess: () => {
      toast.success("Follow-up updated");
      setCompleteFor(null);
      refresh();
    }
  });

  const reschedule = useMutation({
    mutationFn: () =>
      apiSend(`/followups/${rescheduleFor?.id}/reschedule`, {
        csrfToken,
        body: { dueDate: rescheduleDate }
      }),
    onSuccess: () => {
      toast.success("Follow-up rescheduled");
      setRescheduleFor(null);
      refresh();
    }
  });

  const tap = useMutation({
    mutationFn: (row: FollowupRow) =>
      apiSend(`/followups/${row.id}/tap`, { csrfToken }),
    onSuccess: () => {
      toast.success("Marked as tapped");
      refresh();
    }
  });

  const transfer = useMutation({
    mutationFn: () =>
      apiSend<{ moved: number }>("/followups/transfer", {
        csrfToken,
        body: { ids: selected, assignedTo: Number(transferTo) }
      }),
    onSuccess: (result) => {
      toast.success(`${result.moved} follow-up(s) transferred`);
      setTransferOpen(false);
      setTransferTo("");
      resetSelection();
      refresh();
    }
  });

  const addFollowup = useMutation({
    mutationFn: () =>
      apiSend("/followups", {
        csrfToken,
        body: {
          clientCode: addForm.clientCode.trim(),
          type: addForm.type,
          assignedTo: addForm.assignedTo ? Number(addForm.assignedTo) : null,
          dueDate: addForm.dueDate,
          contactType: addForm.contactType,
          notes: addForm.notes || null
        }
      }),
    onSuccess: () => {
      toast.success("Follow-up added");
      setAddOpen(false);
      refresh();
    }
  });

  const data = query.data ?? initialData;
  const openRows = data.rows.filter((row) => row.status === "open");
  const allSelected = openRows.length > 0 && openRows.every((row) => selected.includes(row.id));

  function toggleAll() {
    setSelected(allSelected ? [] : openRows.map((row) => row.id));
  }

  function toggleOne(id: number) {
    setSelected((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Follow-ups</h1>
          <p className="text-sm text-muted-foreground">
            Work the call list, reschedule, transfer and close leads.
          </p>
        </div>
        {canWrite && (
          <Button onClick={() => { setAddForm((current) => ({ ...current, dueDate: todayISO() })); addFollowup.reset(); setAddOpen(true); }}>
            <Plus />
            Add follow-up
          </Button>
        )}
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value);
          resetSelection();
        }}
      >
        <TabsList className="flex h-auto w-full flex-wrap justify-start">
          {tabs.map((entry) => (
            <TabsTrigger key={entry.value} value={entry.value} className="gap-1.5">
              {entry.label}
              <Badge variant="secondary">
                {data.counts[entry.value as keyof typeof data.counts]}
              </Badge>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, phone or code"
              aria-label="Search follow-ups"
            />
            <Select
              value={staffId || "all"}
              onValueChange={(value) => setStaffId(value === "all" ? "" : value)}
            >
              <SelectTrigger aria-label="Filter by assignee">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All staff</SelectItem>
                {lookups.staff.map((staff) => (
                  <SelectItem key={staff.id} value={String(staff.id)}>
                    {staff.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="space-y-1">
              <Label htmlFor="followupFrom" className="text-xs text-muted-foreground">
                Due from
              </Label>
              <Input
                id="followupFrom"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="followupTo" className="text-xs text-muted-foreground">
                Due to
              </Label>
              <Input
                id="followupTo"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
          </div>

          {canWrite && selected.length > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">{selected.length} selected</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={resetSelection}>
                  Clear
                </Button>
                <Button size="sm" onClick={() => setTransferOpen(true)}>
                  <ArrowRightLeft />
                  Transfer
                </Button>
              </div>
            </div>
          )}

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
                {canWrite && (
                  <TableHead className="w-8">
                    <input
                      type="checkbox"
                      className="size-4"
                      aria-label="Select all open follow-ups"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={openRows.length === 0}
                    />
                  </TableHead>
                )}
                <TableHead>Client</TableHead>
                <TableHead className="hidden lg:table-cell">Enquiry</TableHead>
                <TableHead>Due</TableHead>
                <TableHead className="hidden xl:table-cell">Expected</TableHead>
                <TableHead className="hidden lg:table-cell">Response</TableHead>
                <TableHead className="hidden lg:table-cell">Convertibility</TableHead>
                <TableHead className="hidden md:table-cell">Assignee</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {query.isPending &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow key={`skeleton-${index}`}>
                    <TableCell colSpan={canWrite ? 10 : 9}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!query.isPending && data.rows.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 10 : 9}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    Nothing in this tab.
                  </TableCell>
                </TableRow>
              )}

              {!query.isPending &&
                data.rows.map((row) => (
                  <TableRow key={row.id}>
                    {canWrite && (
                      <TableCell>
                        <input
                          type="checkbox"
                          className="size-4"
                          aria-label={`Select follow-up for ${clientName(row)}`}
                          checked={selected.includes(row.id)}
                          onChange={() => toggleOne(row.id)}
                          disabled={row.status !== "open"}
                        />
                      </TableCell>
                    )}
                    <TableCell>
                      <Link
                        href={`/members/${row.client_id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {clientName(row)}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {row.client_code} · {row.phone}
                      </p>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell font-mono text-xs text-muted-foreground">
                      {row.enquiry_code || row.type}
                    </TableCell>
                    <TableCell>
                      {formatDate(row.due_date)}
                      {row.completed_at && (
                        <p className="text-xs text-muted-foreground">
                          Done {formatDate(row.completed_at)}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden xl:table-cell">
                      {row.expected_date ? (
                        <div>
                          <p>{formatDate(row.expected_date)}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatINR(row.expected_amount_paise)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {row.response || "—"}
                      {row.notes && (
                        <p className="max-w-48 truncate text-xs text-muted-foreground">
                          {row.notes}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {row.convertibility || "—"}
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-muted-foreground">
                      {row.assigned_name || "Unassigned"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={row.status === "open" ? "default" : "secondary"}>
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {canWrite && row.status === "open" ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Complete follow-up for ${clientName(row)}`}
                            onClick={() => {
                              setCompleteForm({
                                outcome: "done",
                                response: row.response || "Follow up Again",
                                notes: ""
                              });
                              complete.reset();
                              setCompleteFor(row);
                            }}
                          >
                            <Check />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Reschedule follow-up for ${clientName(row)}`}
                            onClick={() => {
                              setRescheduleDate(row.due_date);
                              reschedule.reset();
                              setRescheduleFor(row);
                            }}
                          >
                            <CalendarClock />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Mark follow-up for ${clientName(row)} as tapped`}
                            onClick={() => tap.mutate(row)}
                            disabled={tap.isPending && tap.variables?.id === row.id}
                          >
                            <PhoneCall />
                          </Button>
                          <Button variant="ghost" size="sm" asChild>
                            <Link href={`/members/${row.client_id}`}>Open</Link>
                          </Button>
                        </div>
                      ) : (
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={`/members/${row.client_id}`}>Open</Link>
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={completeFor !== null} onOpenChange={(open) => !open && setCompleteFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Complete follow-up</DialogTitle>
            <DialogDescription>
              {completeFor ? `${clientName(completeFor)} · due ${formatDate(completeFor.due_date)}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              complete.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="completeOutcome">Outcome</Label>
              <Select
                value={completeForm.outcome}
                onValueChange={(value) =>
                  setCompleteForm((current) => ({ ...current, outcome: value }))
                }
              >
                <SelectTrigger id="completeOutcome" className="w-full" aria-label="Outcome">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="done">Done</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="completeResponse">Response</Label>
              <Select
                value={completeForm.response}
                onValueChange={(value) =>
                  setCompleteForm((current) => ({ ...current, response: value }))
                }
              >
                <SelectTrigger id="completeResponse" className="w-full" aria-label="Response">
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
              <Label htmlFor="completeNotes">Notes</Label>
              <Textarea
                id="completeNotes"
                rows={2}
                value={completeForm.notes}
                onChange={(event) =>
                  setCompleteForm((current) => ({ ...current, notes: event.target.value }))
                }
              />
            </div>
            {complete.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {complete.error.message}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCompleteFor(null)}
                disabled={complete.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={complete.isPending}>
                {complete.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={rescheduleFor !== null}
        onOpenChange={(open) => !open && setRescheduleFor(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule follow-up</DialogTitle>
            <DialogDescription>
              {rescheduleFor ? clientName(rescheduleFor) : ""}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              reschedule.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="rescheduleDate">New due date</Label>
              <Input
                id="rescheduleDate"
                type="date"
                value={rescheduleDate}
                onChange={(event) => setRescheduleDate(event.target.value)}
              />
            </div>
            {reschedule.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {reschedule.error.message}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRescheduleFor(null)}
                disabled={reschedule.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={reschedule.isPending || !rescheduleDate}>
                {reschedule.isPending ? "Saving…" : "Reschedule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer follow-ups</DialogTitle>
            <DialogDescription>{selected.length} selected</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              transfer.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="transferTo">Assign to</Label>
              <Select value={transferTo} onValueChange={setTransferTo}>
                <SelectTrigger id="transferTo" className="w-full" aria-label="Assign to">
                  <SelectValue placeholder="Choose staff" />
                </SelectTrigger>
                <SelectContent>
                  {lookups.staff.map((staff) => (
                    <SelectItem key={staff.id} value={String(staff.id)}>
                      {staff.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {transfer.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {transfer.error.message}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTransferOpen(false)}
                disabled={transfer.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={transfer.isPending || !transferTo}>
                {transfer.isPending ? "Transferring…" : "Transfer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add follow-up</DialogTitle>
            <DialogDescription>Look the member up by code.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              addFollowup.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="followupClientCode">Member code</Label>
              <Input
                id="followupClientCode"
                placeholder="YDL-…"
                value={addForm.clientCode}
                onChange={(event) =>
                  setAddForm((current) => ({ ...current, clientCode: event.target.value }))
                }
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="followupType">Type</Label>
                <Input
                  id="followupType"
                  value={addForm.type}
                  onChange={(event) =>
                    setAddForm((current) => ({ ...current, type: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="followupDue">Due date</Label>
                <Input
                  id="followupDue"
                  type="date"
                  value={addForm.dueDate}
                  onChange={(event) =>
                    setAddForm((current) => ({ ...current, dueDate: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="followupAssignee">Assigned to</Label>
                <Select
                  value={addForm.assignedTo || "me"}
                  onValueChange={(value) =>
                    setAddForm((current) => ({
                      ...current,
                      assignedTo: value === "me" ? "" : value
                    }))
                  }
                >
                  <SelectTrigger id="followupAssignee" className="w-full" aria-label="Assigned to">
                    <SelectValue placeholder="Me" />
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
                <Label htmlFor="followupContact">Contact type</Label>
                <Input
                  id="followupContact"
                  value={addForm.contactType}
                  onChange={(event) =>
                    setAddForm((current) => ({ ...current, contactType: event.target.value }))
                  }
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="followupAddNotes">Notes</Label>
                <Textarea
                  id="followupAddNotes"
                  rows={2}
                  value={addForm.notes}
                  onChange={(event) =>
                    setAddForm((current) => ({ ...current, notes: event.target.value }))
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
                onClick={() => setAddOpen(false)}
                disabled={addFollowup.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={addFollowup.isPending || !addForm.clientCode.trim()}
              >
                {addFollowup.isPending ? "Saving…" : "Add follow-up"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
