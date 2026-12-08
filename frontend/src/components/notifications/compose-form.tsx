"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiGet, apiSend } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { NotificationsResponse } from "@/lib/types";
import { DeliveryNotice } from "@/components/delivery-notice";

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

export function ComposeForm({ initialData }: { initialData: NotificationsResponse }) {
  const { csrfToken } = useSession();
  const queryClient = useQueryClient();
  const [group, setGroup] = useState("all_enquiries");
  const [serviceId, setServiceId] = useState("all");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiGet<NotificationsResponse>("/notifications"),
    initialData,
    placeholderData: (previous) => previous
  });
  const data = query.data ?? initialData;

  const queue = useMutation({
    mutationFn: () =>
      apiSend<{ queued: number }>("/notifications", {
        csrfToken,
        body: {
          group,
          ...(serviceId === "all" ? {} : { serviceId: Number(serviceId) }),
          title: title.trim(),
          body: body.trim()
        }
      }),
    onSuccess: (result) => {
      toast.success(
        `${result.queued} notification${result.queued === 1 ? "" : "s"} queued`
      );
      setTitle("");
      setBody("");
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Send notification</h1>
        <p className="text-sm text-muted-foreground">
          Queue messages for a group of members. They are delivered when a provider is configured.
        </p>
      </div>

      <DeliveryNotice delivery={data.delivery} />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Compose</CardTitle>
            <CardDescription>Use {"{{name}}"} to insert the member&apos;s first name.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                queue.mutate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="notification-group">Group</Label>
                <Select value={group} onValueChange={setGroup}>
                  <SelectTrigger id="notification-group" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {data.groups.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notification-service">Service (optional)</Label>
                <Select value={serviceId} onValueChange={setServiceId}>
                  <SelectTrigger id="notification-service" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All services</SelectItem>
                    {data.services.map((service) => (
                      <SelectItem key={service.id} value={String(service.id)}>
                        {service.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notification-title">Title</Label>
                <Input
                  id="notification-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                  maxLength={160}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="notification-body">Message</Label>
                <Textarea
                  id="notification-body"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  required
                  maxLength={2000}
                  rows={5}
                />
              </div>

              <Button type="submit" disabled={queue.isPending}>
                {queue.isPending ? "Queuing…" : "Queue notification"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent notifications</CardTitle>
            <CardDescription>The last 20 queued notification messages.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Recipient</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Queued</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recent.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-muted-foreground">
                      No notifications queued yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.recent.map((message) => (
                    <TableRow key={message.id}>
                      <TableCell>{message.recipient ?? "—"}</TableCell>
                      <TableCell>{message.subject ?? "—"}</TableCell>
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
    </div>
  );
}
