"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Search, UserMinus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { StatusBadge } from "@/components/members/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { apiGet, apiSend } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { BatchMembersResponse } from "@/lib/types";

export function BatchMembers({ initialData }: { initialData: BatchMembersResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "classes:write");
  const batchId = initialData.batch.id;

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number[]>([]);

  const query = useQuery({
    queryKey: ["batches", batchId, "members"],
    queryFn: () => apiGet<BatchMembersResponse>(`/batches/${batchId}/members`),
    initialData
  });

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["batches", batchId, "members"] });
    router.refresh();
  }

  const add = useMutation({
    mutationFn: () =>
      apiSend<{ added: number }>(`/batches/${batchId}/members`, {
        csrfToken,
        body: { clientIds: selected }
      }),
    onSuccess: (result) => {
      toast.success(`${result.added} member${result.added === 1 ? "" : "s"} added`);
      setSelected([]);
      refresh();
    }
  });

  const remove = useMutation({
    mutationFn: (clientId: number) =>
      apiSend(`/batches/${batchId}/members/${clientId}`, {
        method: "DELETE",
        csrfToken
      }),
    onSuccess: () => {
      toast.success("Member removed from the batch");
      refresh();
    }
  });

  const data = query.data ?? initialData;
  const term = search.trim().toLowerCase();
  const available = data.available.filter((member) =>
    term
      ? [member.code, member.first_name, member.last_name, member.phone]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term))
      : true
  );

  function toggle(clientId: number) {
    setSelected((current) =>
      current.includes(clientId)
        ? current.filter((entry) => entry !== clientId)
        : [...current, clientId]
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/classes"
            className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Batches
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">{data.batch.name}</h1>
          <p className="text-sm text-muted-foreground">
            {data.members.length} member{data.members.length === 1 ? "" : "s"} ·{" "}
            {data.batch.capacity === 0 ? "Unlimited capacity" : `${data.batch.capacity} seats`}
          </p>
        </div>
      </div>

      {(add.error || remove.error) && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {(add.error ?? remove.error)?.message}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Current members</CardTitle>
          <CardDescription>Members already assigned to this batch.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.members.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                    No members in this batch yet.
                  </TableCell>
                </TableRow>
              )}
              {data.members.map((member) => (
                <TableRow key={member.id}>
                  <TableCell>
                    <p className="font-medium">
                      {[member.first_name, member.last_name].filter(Boolean).join(" ")}
                    </p>
                    <p className="text-xs text-muted-foreground">{member.code}</p>
                  </TableCell>
                  <TableCell>{member.phone}</TableCell>
                  <TableCell>
                    <StatusBadge status={member.status} />
                  </TableCell>
                  <TableCell>{formatDate(member.joined_at)}</TableCell>
                  <TableCell className="text-right">
                    {canWrite && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${member.first_name}`}
                        onClick={() => remove.mutate(member.id)}
                        disabled={remove.isPending && remove.variables === member.id}
                      >
                        <UserMinus />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {canWrite && (
        <Card>
          <CardHeader>
            <CardTitle>Add members</CardTitle>
            <CardDescription>Active branch members not already in this batch.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search available members"
                className="pl-8"
                aria-label="Search available members"
              />
            </div>

            <div className="max-h-80 space-y-1 overflow-y-auto rounded-lg border p-2">
              {available.length === 0 && (
                <p className="p-3 text-sm text-muted-foreground">
                  No available members match this search.
                </p>
              )}
              {available.map((member) => (
                <label
                  key={member.id}
                  className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                >
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={selected.includes(member.id)}
                    onChange={() => toggle(member.id)}
                  />
                  <span className="font-medium">
                    {[member.first_name, member.last_name].filter(Boolean).join(" ")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {member.code} · {member.phone}
                  </span>
                </label>
              ))}
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() => add.mutate()}
                disabled={add.isPending || selected.length === 0}
              >
                <UserPlus />
                {add.isPending ? "Adding…" : `Add selected (${selected.length})`}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
