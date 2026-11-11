"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/members/status-badge";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { ApiError, apiGet, apiSend } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import type { WhatsAppHistoryResponse } from "@/lib/types";

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

const statCards: Array<{ key: string; label: string }> = [
  { key: "today", label: "Today" },
  { key: "todaySent", label: "Today sent" },
  { key: "week", label: "Last 7 days" },
  { key: "weekSent", label: "Last 7 days sent" },
  { key: "queued", label: "Queued (all time)" }
];

export function WhatsappHistory({ initialData }: { initialData: WhatsAppHistoryResponse }) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "notifications:write");
  const queryClient = useQueryClient();
  const [from, setFrom] = useState(initialData.from);
  const [to, setTo] = useState(initialData.to);
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<number[]>([]);

  const query = useQuery({
    queryKey: ["whatsapp-history", from, to, status],
    queryFn: () => {
      const params = new URLSearchParams({ from, to });
      if (status !== "all") params.set("status", status);
      return apiGet<WhatsAppHistoryResponse>(`/whatsapp/history?${params.toString()}`);
    },
    initialData,
    placeholderData: (previous) => previous
  });
  const data = query.data ?? initialData;

  const resend = useMutation({
    mutationFn: () =>
      apiSend<{ requeued: number }>("/whatsapp/history/resend", {
        csrfToken,
        body: { ids: selected }
      }),
    onSuccess: (result) => {
      toast.success(`${result.requeued} message${result.requeued === 1 ? "" : "s"} re-queued`);
      setSelected([]);
      queryClient.invalidateQueries({ queryKey: ["whatsapp-history"] });
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  function toggle(id: number) {
    setSelected((previous) =>
      previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id]
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/notifications/whatsapp"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to WhatsApp
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Message history</h1>
        <p className="text-sm text-muted-foreground">
          WhatsApp messages queued for this branch, by Kolkata day.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {statCards.map((card) => (
          <Card key={card.key}>
            <CardHeader>
              <CardDescription>{card.label}</CardDescription>
              <CardTitle className="text-2xl">{data.stats[card.key] ?? 0}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>
            {data.total} message{data.total === 1 ? "" : "s"} in this range.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="whatsapp-history-from">From</Label>
              <Input
                id="whatsapp-history-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="whatsapp-history-to">To</Label>
              <Input
                id="whatsapp-history-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="whatsapp-history-status">Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="whatsapp-history-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="queued">Queued</SelectItem>
                  <SelectItem value="sent">Sent</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Messages</CardTitle>
              <CardDescription>Newest first.</CardDescription>
            </div>
            {canWrite && (
              <Button
                type="button"
                variant="outline"
                disabled={selected.length === 0 || resend.isPending}
                onClick={() => resend.mutate()}
              >
                {resend.isPending ? "Re-queuing…" : `Re-queue selected (${selected.length})`}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>Recipient</TableHead>
                <TableHead>Message</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Queued</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground">
                    No messages in this range.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((message) => (
                  <TableRow key={message.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Select message ${message.id}`}
                        className="size-4 accent-primary"
                        checked={selected.includes(message.id)}
                        disabled={!canWrite}
                        onChange={() => toggle(message.id)}
                      />
                    </TableCell>
                    <TableCell>{message.recipient ?? "—"}</TableCell>
                    <TableCell className="max-w-md truncate">{message.body ?? "—"}</TableCell>
                    <TableCell>
                      <StatusBadge status={message.status} />
                    </TableCell>
                    <TableCell>{formatDateTime(message.created_at)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
