"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ChallengeDetail } from "@/components/community/challenge-detail";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText, apiGet, apiSend } from "@/lib/api";
import { formatDate, todayISO } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  ChallengeJson,
  ChallengesResponse,
  ChallengeStatus,
  Member
} from "@/lib/types";

const STATUS_VARIANTS: Record<ChallengeStatus, "default" | "secondary" | "outline"> = {
  draft: "outline",
  active: "default",
  completed: "secondary"
};

type ChallengeForm = {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  rules: string;
  status: ChallengeStatus;
};

function emptyForm(): ChallengeForm {
  const today = todayISO();
  return {
    title: "",
    description: "",
    startDate: today,
    endDate: today,
    rules: "",
    status: "draft"
  };
}

export function ChallengeManager({
  initialData,
  members
}: {
  initialData: ChallengesResponse;
  members: Member[];
}) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "community:write");

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [form, setForm] = useState<ChallengeForm>(emptyForm);

  const query = useQuery({
    queryKey: ["community", "challenges"],
    queryFn: () => apiGet<ChallengesResponse>("/community/challenges"),
    initialData
  });

  const data = query.data ?? initialData;
  const selected =
    data.rows.find((row) => row.id === selectedId) ?? data.rows[0] ?? null;

  const save = useMutation({
    mutationFn: ({ id, payload }: { id: number | null; payload: ChallengeForm }) =>
      id === null
        ? apiSend<ChallengeJson>("/community/challenges", { csrfToken, body: payload })
        : apiSend<ChallengeJson>(`/community/challenges/${id}`, {
            method: "PATCH",
            csrfToken,
            body: payload
          }),
    onSuccess: (saved, variables) => {
      toast.success(variables.id === null ? "Challenge created" : "Challenge updated");
      setFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ["community", "challenges"] });
      setSelectedId(saved.id);
      router.refresh();
    }
  });

  const remove = useMutation({
    mutationFn: (id: number) =>
      apiSend<{ deleted: boolean }>(`/community/challenges/${id}`, {
        method: "DELETE",
        csrfToken
      }),
    onSuccess: () => {
      toast.success("Challenge deleted");
      setDeletingId(null);
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ["community", "challenges"] });
      router.refresh();
    }
  });

  function openNew() {
    setEditingId(null);
    setForm(emptyForm());
    save.reset();
    setFormOpen(true);
  }

  function openEdit(challenge: ChallengeJson) {
    const today = todayISO();
    setEditingId(challenge.id);
    save.reset();
    setForm({
      title: challenge.title,
      description: challenge.description ?? "",
      startDate: challenge.start_date ?? today,
      endDate: challenge.end_date ?? today,
      rules: challenge.rules ?? "",
      status: challenge.status
    });
    setFormOpen(true);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate({
      id: editingId,
      payload: {
        title: form.title.trim(),
        description: form.description,
        startDate: form.startDate,
        endDate: form.endDate,
        rules: form.rules,
        status: form.status
      }
    });
  }

  const error = query.error;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Challenges</h1>
          <p className="text-sm text-muted-foreground">
            Branch challenges, their teams and the leaderboard.
          </p>
        </div>
        {canWrite && (
          <Button onClick={openNew}>
            New challenge
          </Button>
        )}
      </div>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {apiErrorText(error)}
        </p>
      )}

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Teams</TableHead>
                {canWrite && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody className={query.isFetching ? "opacity-60 transition-opacity" : undefined}>
              {data.rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canWrite ? 5 : 4}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    No challenges yet.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((row) => {
                  const isSelected = selected?.id === row.id;
                  return (
                    <TableRow key={row.id} className={isSelected ? "bg-muted/50" : undefined}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setSelectedId(row.id)}
                          aria-current={isSelected ? "true" : undefined}
                          className="text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 rounded-sm"
                        >
                          {row.title}
                        </button>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(row.start_date)} – {formatDate(row.end_date)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANTS[row.status]} className="capitalize">
                          {row.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">{row.teams.length}</TableCell>
                      {canWrite && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:bg-destructive/10"
                              aria-label={`Delete challenge ${row.title}`}
                              onClick={() => {
                                remove.reset();
                                setDeletingId(row.id);
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {selected && (
        <ChallengeDetail
          key={selected.id}
          challenge={selected}
          members={members}
          canWrite={canWrite}
        />
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId === null ? "New challenge" : "Edit challenge"}</DialogTitle>
            <DialogDescription>
              {editingId === null
                ? "Create a challenge for this branch."
                : "Update this challenge."}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="challenge-title">Title</Label>
              <Input
                id="challenge-title"
                value={form.title}
                onChange={(event) =>
                  setForm((current) => ({ ...current, title: event.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="challenge-description">Description</Label>
              <Textarea
                id="challenge-description"
                rows={3}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="challenge-start">Start date</Label>
                <Input
                  id="challenge-start"
                  type="date"
                  value={form.startDate}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, startDate: event.target.value }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="challenge-end">End date</Label>
                <Input
                  id="challenge-end"
                  type="date"
                  min={form.startDate}
                  value={form.endDate}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, endDate: event.target.value }))
                  }
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="challenge-rules">Rules</Label>
              <Textarea
                id="challenge-rules"
                rows={3}
                value={form.rules}
                onChange={(event) =>
                  setForm((current) => ({ ...current, rules: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="challenge-status">Status</Label>
              <Select
                value={form.status}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, status: value as ChallengeStatus }))
                }
              >
                <SelectTrigger id="challenge-status" aria-label="Status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {save.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {apiErrorText(save.error)}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={save.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deletingId !== null}
        onOpenChange={(open) => !open && setDeletingId(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete challenge?</DialogTitle>
            <DialogDescription>
              This removes the challenge, its teams and their members. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {remove.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {apiErrorText(remove.error)}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingId(null)}
              disabled={remove.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => deletingId !== null && remove.mutate(deletingId)}
              disabled={remove.isPending}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
