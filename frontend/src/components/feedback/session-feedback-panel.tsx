"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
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
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  LookupUser,
  Member,
  MembersResponse,
  SessionFeedbackResponse
} from "@/lib/types";

const statuses = ["open", "closed", "deleted"];

function statusVariant(status: string) {
  if (status === "closed") return "default" as const;
  if (status === "deleted") return "destructive" as const;
  return "secondary" as const;
}

export function SessionFeedbackPanel({
  initialData,
  trainers,
  members
}: {
  initialData: SessionFeedbackResponse;
  trainers: LookupUser[];
  members: MembersResponse;
}) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "feedback:write");

  const [from, setFrom] = useState(initialData.from);
  const [to, setTo] = useState(initialData.to);
  const [status, setStatus] = useState("all");
  const [trainerId, setTrainerId] = useState("all");

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    clientId: "",
    trainerId: "",
    rating: "5",
    comments: ""
  });

  const filters = new URLSearchParams({ from, to });
  if (status !== "all") filters.set("status", status);
  if (trainerId !== "all") filters.set("trainerId", trainerId);

  const query = useQuery({
    queryKey: ["session-feedback", from, to, status, trainerId],
    queryFn: () => apiGet<SessionFeedbackResponse>(`/session-feedback?${filters.toString()}`),
    initialData:
      from === initialData.from &&
      to === initialData.to &&
      status === "all" &&
      trainerId === "all"
        ? initialData
        : undefined,
    placeholderData: (previous) => previous
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["session-feedback"] });
    router.refresh();
  };

  const create = useMutation({
    mutationFn: () =>
      apiSend("/session-feedback", {
        csrfToken,
        body: {
          clientId: Number(form.clientId),
          trainerId: form.trainerId ? Number(form.trainerId) : null,
          rating: Number(form.rating),
          comments: form.comments.trim() || null
        }
      }),
    onSuccess: () => {
      toast.success("Session feedback recorded");
      setOpen(false);
      setForm({ clientId: "", trainerId: "", rating: "5", comments: "" });
      refresh();
    }
  });

  const changeStatus = useMutation({
    mutationFn: ({ id, next }: { id: number; next: string }) =>
      apiSend(`/session-feedback/${id}/status`, { csrfToken, body: { status: next } }),
    onSuccess: () => {
      toast.success("Feedback status updated");
      refresh();
    }
  });

  const rows = query.data?.rows ?? [];
  const error = query.error ?? create.error ?? changeStatus.error;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Session feedback</h1>
          <p className="text-sm text-muted-foreground">
            Personal-training and service feedback raised by members.
          </p>
        </div>
        {canWrite && (
          <Button
            onClick={() => {
              create.reset();
              setOpen(true);
            }}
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
            <Label htmlFor="sessionFeedbackFrom">From</Label>
            <Input
              id="sessionFeedbackFrom"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sessionFeedbackTo">To</Label>
            <Input
              id="sessionFeedbackTo"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sessionFeedbackStatus">Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger id="sessionFeedbackStatus" aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {statuses.map((entry) => (
                  <SelectItem key={entry} value={entry} className="capitalize">
                    {entry}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sessionFeedbackTrainer">Trainer</Label>
            <Select value={trainerId} onValueChange={setTrainerId}>
              <SelectTrigger id="sessionFeedbackTrainer" aria-label="Filter by trainer">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All trainers</SelectItem>
                {trainers.map((trainer) => (
                  <SelectItem key={trainer.id} value={String(trainer.id)}>
                    {trainer.name}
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
                <TableHead>Member</TableHead>
                <TableHead>Trainer</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Comments</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Recorded</TableHead>
                {canWrite && <TableHead className="text-right">Update</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 7 : 6}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    Nothing to show.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-medium">
                      {[row.first_name, row.last_name].filter(Boolean).join(" ") || "—"}
                    </p>
                    <p className="text-xs text-muted-foreground">{row.client_code ?? ""}</p>
                  </TableCell>
                  <TableCell>{row.trainer_name ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span aria-label={`${row.rating} out of 5`}>
                      {"★".repeat(row.rating)}
                      <span className="text-muted-foreground">{"☆".repeat(5 - row.rating)}</span>
                    </span>
                  </TableCell>
                  <TableCell className="max-w-md whitespace-normal text-sm">
                    {row.comments || "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(row.status)} className="capitalize">
                      {row.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(row.created_at)}
                  </TableCell>
                  {canWrite && (
                    <TableCell className="text-right">
                      <Select
                        value={row.status}
                        onValueChange={(next) => changeStatus.mutate({ id: row.id, next })}
                        disabled={changeStatus.isPending}
                      >
                        <SelectTrigger
                          size="sm"
                          className="ml-auto w-28 capitalize"
                          aria-label={`Status for ${row.first_name ?? "feedback"}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {statuses.map((entry) => (
                            <SelectItem key={entry} value={entry} className="capitalize">
                              {entry}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record session feedback</DialogTitle>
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
              <Label htmlFor="sessionFeedbackClient">Member</Label>
              <Select
                value={form.clientId}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, clientId: value }))
                }
              >
                <SelectTrigger id="sessionFeedbackClient" aria-label="Member">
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
              <Label htmlFor="sessionFeedbackTrainerField">Trainer</Label>
              <Select
                value={form.trainerId || "none"}
                onValueChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    trainerId: value === "none" ? "" : value
                  }))
                }
              >
                <SelectTrigger id="sessionFeedbackTrainerField" aria-label="Trainer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No trainer</SelectItem>
                  {trainers.map((trainer) => (
                    <SelectItem key={trainer.id} value={String(trainer.id)}>
                      {trainer.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="sessionFeedbackRating">Rating</Label>
              <Select
                value={form.rating}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, rating: value }))
                }
              >
                <SelectTrigger id="sessionFeedbackRating" aria-label="Rating">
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
              <Label htmlFor="sessionFeedbackComments">Comments</Label>
              <Textarea
                id="sessionFeedbackComments"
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
              <Button type="submit" disabled={create.isPending || !form.clientId}>
                {create.isPending ? "Saving…" : "Record feedback"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
