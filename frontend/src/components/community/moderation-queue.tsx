"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import type { CommunityPostJson, CommunityPostStatus, CommunityPostsResponse } from "@/lib/types";

type StatusFilter = CommunityPostStatus | "all";

const STATUS_VARIANTS: Record<CommunityPostStatus, "outline" | "secondary" | "destructive"> = {
  pending: "outline",
  approved: "secondary",
  rejected: "destructive"
};

function safeImageHref(value: string | null): string | null {
  if (!value) return null;
  try {
    const protocol = new URL(value, "http://localhost").protocol;
    return protocol === "http:" || protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export function ModerationQueue({ initialData }: { initialData: CommunityPostsResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "community:write");
  const [status, setStatus] = useState<StatusFilter>("pending");

  const query = useQuery({
    queryKey: ["community", "posts", status],
    queryFn: () => apiGet<CommunityPostsResponse>(`/community/posts?status=${status}`),
    initialData: status === "pending" ? initialData : undefined,
    placeholderData: (previous) => previous
  });

  const moderate = useMutation({
    mutationFn: ({ id, next }: { id: number; next: "approved" | "rejected" }) =>
      apiSend<CommunityPostJson>(`/community/posts/${id}/moderate`, {
        csrfToken,
        body: { status: next }
      }),
    onSuccess: (_data, { next }) => {
      queryClient.invalidateQueries({ queryKey: ["community", "posts"] });
      router.refresh();
      toast.success(next === "approved" ? "Post approved" : "Post rejected");
    }
  });

  const data = query.data ?? initialData;
  const error = query.error ?? moderate.error;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Community</h1>
          <p className="text-sm text-muted-foreground">
            Moderate member posts for this branch.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="communityStatus" className="text-xs text-muted-foreground">
              Status
            </Label>
            <Select value={status} onValueChange={(value) => setStatus(value as StatusFilter)}>
              <SelectTrigger id="communityStatus" aria-label="Status" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="all">All</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error.message}
        </p>
      )}

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client</TableHead>
                <TableHead>Post</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead>Status</TableHead>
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
                    No posts in this queue.
                  </TableCell>
                </TableRow>
              ) : (
                data.rows.map((row) => {
                  const imageHref = safeImageHref(row.image);
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <span className="font-medium">{row.client_name ?? "—"}</span>
                        {(row.client_code || row.client_phone) && (
                          <span className="block text-xs text-muted-foreground">
                            {[row.client_code, row.client_phone].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-sm">
                        <span className="whitespace-pre-wrap">{row.body}</span>
                        {imageHref && (
                          <a
                            href={imageHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open image for ${row.client_name ?? row.client_code ?? "post"} in a new tab`}
                            className="ml-2 text-xs font-medium underline underline-offset-4"
                          >
                            Image
                          </a>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDateTime(row.created_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANTS[row.status]} className="capitalize">
                          {row.status}
                        </Badge>
                      </TableCell>
                      {canWrite && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              aria-label={`Approve post by ${row.client_name ?? "client"}`}
                              disabled={moderate.isPending || row.status === "approved"}
                              onClick={() => moderate.mutate({ id: row.id, next: "approved" })}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Reject post by ${row.client_name ?? "client"}`}
                              disabled={moderate.isPending || row.status === "rejected"}
                              onClick={() => moderate.mutate({ id: row.id, next: "rejected" })}
                            >
                              Reject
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
    </div>
  );
}
