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
import { can } from "@/lib/permissions";
import type { MessageJson, WhatsAppResponse } from "@/lib/types";
import { DeliveryNotice } from "@/components/delivery-notice";

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

export function WhatsappPanel({ initialData }: { initialData: WhatsAppResponse }) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "notifications:write");
  const queryClient = useQueryClient();
  const [number, setNumber] = useState(initialData.number);
  const [countryCode, setCountryCode] = useState("+91");
  const [mobile, setMobile] = useState("");
  const [testBody, setTestBody] = useState("");

  const query = useQuery({
    queryKey: ["whatsapp"],
    queryFn: () => apiGet<WhatsAppResponse>("/whatsapp"),
    initialData,
    placeholderData: (previous) => previous
  });
  const data = query.data ?? initialData;

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["whatsapp"] });
    queryClient.invalidateQueries({ queryKey: ["whatsapp-history"] });
  }

  const saveNumber = useMutation({
    mutationFn: () =>
      apiSend<{ number: string }>("/whatsapp/number", {
        csrfToken,
        body: { phone: number }
      }),
    onSuccess: (result) => {
      toast.success("WhatsApp number saved");
      setNumber(result.number);
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  const logout = useMutation({
    mutationFn: () =>
      apiSend<{ linked_at: string }>("/whatsapp/logout", { csrfToken }),
    onSuccess: () => {
      toast.success("WhatsApp link cleared");
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  const sendTest = useMutation({
    mutationFn: () =>
      apiSend<{ message: MessageJson }>("/whatsapp/test", {
        csrfToken,
        body: { countryCode, mobile, body: testBody.trim() }
      }),
    onSuccess: () => {
      toast.success("Test message queued");
      setMobile("");
      setTestBody("");
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  return (
    <div className="space-y-6">
      <Link
        href="/notifications"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to notifications
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">WhatsApp</h1>
        <p className="text-sm text-muted-foreground">
          Messages are queued for this branch and delivered when a provider is configured.
        </p>
      </div>

      <DeliveryNotice delivery={data.delivery} />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Connection</CardTitle>
            <CardDescription>
              {data.number ? `Linked number ${data.number}` : "No WhatsApp number saved yet."}
              {data.linked_at ? ` · linked ${formatDateTime(data.linked_at)}` : ""}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                saveNumber.mutate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="whatsapp-number">WhatsApp number</Label>
                <Input
                  id="whatsapp-number"
                  value={number}
                  onChange={(event) => setNumber(event.target.value)}
                  placeholder="+91 98765 43210"
                  maxLength={30}
                  disabled={!canWrite}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!canWrite || saveNumber.isPending}>
                  {saveNumber.isPending ? "Saving…" : "Save number"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canWrite || logout.isPending}
                  onClick={() => logout.mutate()}
                >
                  {logout.isPending ? "Clearing…" : "Logout"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Send a test message</CardTitle>
            <CardDescription>Queues one WhatsApp message for the given number.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                sendTest.mutate();
              }}
            >
              <div className="grid gap-4 sm:grid-cols-[120px_1fr]">
                <div className="space-y-2">
                  <Label htmlFor="whatsapp-country-code">Country code</Label>
                  <Input
                    id="whatsapp-country-code"
                    value={countryCode}
                    onChange={(event) => setCountryCode(event.target.value)}
                    maxLength={10}
                    disabled={!canWrite}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="whatsapp-mobile">Mobile</Label>
                  <Input
                    id="whatsapp-mobile"
                    value={mobile}
                    onChange={(event) => setMobile(event.target.value)}
                    maxLength={20}
                    disabled={!canWrite}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="whatsapp-test-body">Message</Label>
                <Textarea
                  id="whatsapp-test-body"
                  value={testBody}
                  onChange={(event) => setTestBody(event.target.value)}
                  rows={3}
                  maxLength={2000}
                  disabled={!canWrite}
                />
              </div>
              <Button type="submit" disabled={!canWrite || sendTest.isPending}>
                {sendTest.isPending ? "Queuing…" : "Queue test message"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent messages</CardTitle>
          <CardDescription>The last 10 WhatsApp messages queued for this branch.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Recipient</TableHead>
                <TableHead>Message</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Queued</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.tests.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-muted-foreground">
                    No WhatsApp messages queued yet.
                  </TableCell>
                </TableRow>
              ) : (
                data.tests.map((message) => (
                  <TableRow key={message.id}>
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
