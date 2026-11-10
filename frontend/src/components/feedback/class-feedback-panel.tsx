"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatDate, formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  ClassFeedbackResponse,
  ClassSessionsResponse,
  Member,
  MembersResponse
} from "@/lib/types";

export function ClassFeedbackPanel({
  initialData,
  sessions,
  members
}: {
  initialData: ClassFeedbackResponse;
  sessions: ClassSessionsResponse;
  members: MembersResponse;
}) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "feedback:write");

  const [from, setFrom] = useState(initialData.from);
  const [to, setTo] = useState(initialData.to);
  const [sessionId, setSessionId] = useState("all");
  const [clientId, setClientId] = useState("all");

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    sessionId: "",
    clientId: "",
    rating: "5",
    comments: ""
  });

  const filters = new URLSearchParams({ from, to });
  if (sessionId !== "all") filters.set("sessionId", sessionId);
  if (clientId !== "all") filters.set("clientId", clientId);

  const query = useQuery({
    queryKey: ["class-feedback", from, to, sessionId, clientId],
    queryFn: () => apiGet<ClassFeedbackResponse>(`/class-feedback?${filters.toString()}`),
    initialData:
      from === initialData.from &&
      to === initialData.to &&
      sessionId === "all" &&
      clientId === "all"
        ? initialData
        : undefined,
    placeholderData: (previous) => previous
  });

  const create = useMutation({
    mutationFn: () =>
      apiSend("/class-feedback", {
        csrfToken,
        body: {
          sessionId: Number(form.sessionId),
          clientId: Number(form.clientId),
          rating: Number(form.rating),
          comments: form.comments.trim() || null
        }
      }),
    onSuccess: () => {
      toast.success("Class feedback recorded");
      setOpen(false);
      setForm({ sessionId: "", clientId: "", rating: "5", comments: "" });
      queryClient.invalidateQueries({ queryKey: ["class-feedback"] });
      router.refresh();
    }
  });

  const rows = query.data?.rows ?? [];
  const error = query.error ?? create.error;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Class feedback</h1>
          <p className="text-sm text-muted-foreground">
            Member ratings and comments for scheduled classes.
          </p>
        </div>
        {canWrite && (
          <Button
            onClick={() => {
              create.reset();
              setOpen(true);
            }}
            disabled={sessions.rows.length === 0}
          >
            <Plus />
            Record feedback
          </Button>
        )}
      </div>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error.message}
        </p>
      )}

      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="classFeedbackFrom">From</Label>
            <Input
              id="classFeedbackFrom"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="classFeedbackTo">To</Label>
            <Input
              id="classFeedbackTo"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="classFeedbackSession">Session</Label>
            <Select value={sessionId} onValueChange={setSessionId}>
              <SelectTrigger id="classFeedbackSession" aria-label="Filter by session">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sessions</SelectItem>
                {sessions.rows.map((row) => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    {formatDate(row.date)} · {row.start_time} · {row.batch_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="classFeedbackClient">Member</Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger id="classFeedbackClient" aria-label="Filter by member">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All members</SelectItem>
                {members.rows.map((member) => (
                  <SelectItem key={member.id} value={String(member.id)}>
                    {[member.first_name, member.last_name].filter(Boolean).join(" ")} ·{" "}
                    {member.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {from > to && (
        <p className="text-sm text-destructive">The from date must be on or before the to date.</p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Feedback</CardTitle>
          <CardDescription>
            {rows.length === 0
              ? "No feedback in this range."
              : `${rows.length} response${rows.length === 1 ? "" : "s"}.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Comments</TableHead>
                <TableHead>Recorded</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                    Nothing to show.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-medium">{row.batch_name ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.session_date ? formatDate(row.session_date) : "No session"}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">
                      {[row.first_name, row.last_name].filter(Boolean).join(" ") || "—"}
                    </p>
                    <p className="text-xs text-muted-foreground">{row.client_code ?? ""}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span aria-label={`${row.rating} out of 5`}>
                      {"★".repeat(row.rating)}
                      <span className="text-muted-foreground">{"☆".repeat(5 - row.rating)}</span>
                    </span>
                  </TableCell>
                  <TableCell className="max-w-md whitespace-normal text-sm">
                    {row.comments || "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(row.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record class feedback</DialogTitle>
            <DialogDescription>Ratings run from 1 to 5.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="feedbackSession">Session</Label>
              <Select
                value={form.sessionId}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, sessionId: value }))
                }
              >
                <SelectTrigger id="feedbackSession" aria-label="Session">
                  <SelectValue placeholder="Choose a session" />
                </SelectTrigger>
                <SelectContent>
                  {sessions.rows.map((row) => (
                    <SelectItem key={row.id} value={String(row.id)}>
                      {formatDate(row.date)} · {row.start_time} · {row.batch_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="feedbackClient">Member</Label>
              <Select
                value={form.clientId}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, clientId: value }))
                }
              >
                <SelectTrigger id="feedbackClient" aria-label="Member">
                  <SelectValue placeholder="Choose a member" />
                </SelectTrigger>
                <SelectContent>
                  {members.rows.map((member: Member) => (
                    <SelectItem key={member.id} value={String(member.id)}>
                      {[member.first_name, member.last_name].filter(Boolean).join(" ")} ·{" "}
                      {member.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="feedbackRating">Rating</Label>
              <Select
                value={form.rating}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, rating: value }))
                }
              >
                <SelectTrigger id="feedbackRating" aria-label="Rating">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[5, 4, 3, 2, 1].map((rating) => (
                    <SelectItem key={rating} value={String(rating)}>
                      {rating} star{rating === 1 ? "" : "s"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="feedbackComments">Comments</Label>
              <Textarea
                id="feedbackComments"
                rows={3}
                value={form.comments}
                onChange={(event) =>
                  setForm((current) => ({ ...current, comments: event.target.value }))
                }
              />
            </div>
            {create.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {create.error.message}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={create.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={create.isPending || !form.sessionId || !form.clientId}
              >
                {create.isPending ? "Saving…" : "Record feedback"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
