"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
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
import { apiErrorText, apiGet, apiSend } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import type {
  DltOtpSettingsJson,
  EmailSettingsJson,
  MessageJson,
  MessagingResponse,
  SmsActivationJson,
  SmsHistoryResponse
} from "@/lib/types";

const dltTextFields = [
  ["operator", "Operator"],
  ["entity_id", "Entity ID"],
  ["header_id", "Header ID"],
  ["template_id", "Template ID"],
  ["vendor_otp_template_id", "Vendor OTP template ID"],
  ["vendor_api_key", "Vendor API key"],
  ["customer_app_name", "Customer app name"],
  ["customer_app_hash", "Customer app hash"],
  ["trainer_app_name", "Trainer app name"],
  ["trainer_app_hash", "Trainer app hash"],
  ["sender_id", "Sender ID"],
  ["otp_message", "OTP message"]
] as const;

const dltBooleanFields = [
  ["whatsapp_otp", "WhatsApp OTP"],
  ["firebase_otp", "Firebase OTP"],
  ["truecaller", "Truecaller"],
  ["allow_abroad_otp", "Allow abroad OTP"]
] as const;

type SmsSettingsResponse = {
  activation: SmsActivationJson;
  dlt_otp: DltOtpSettingsJson;
};

function statusLabel(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function MessagingManager({ initialData }: { initialData: MessagingResponse }) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const canWrite = can(user, "sms:write");

  const [activation, setActivation] = useState(initialData.sms.activation);
  const [dlt, setDlt] = useState(initialData.sms.dlt_otp);
  const [bulkGroup, setBulkGroup] = useState(initialData.groups[0]?.value ?? "all_members");
  const [bulkService, setBulkService] = useState("all");
  const [bulkBody, setBulkBody] = useState("");
  const [emailSettings, setEmailSettings] = useState(initialData.email.settings);
  const [testRecipient, setTestRecipient] = useState("");
  const [historyType, setHistoryType] = useState("all");
  const [historyStatus, setHistoryStatus] = useState("all");
  const [error, setError] = useState<string | null>(null);

  const messaging = useQuery({
    queryKey: ["messaging"],
    queryFn: () => apiGet<MessagingResponse>("/messaging"),
    initialData
  });

  const filteredHistory = useQuery({
    queryKey: ["messaging", "sms-history", historyType, historyStatus],
    queryFn: () => {
      const params = new URLSearchParams({ limit: "200" });
      if (historyType !== "all") params.set("relatedType", historyType);
      if (historyStatus !== "all") params.set("status", historyStatus);
      return apiGet<SmsHistoryResponse>(`/messaging/sms/history?${params.toString()}`);
    },
    enabled: historyType !== "all" || historyStatus !== "all"
  });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["messaging"] });
    router.refresh();
  }

  const saveActivation = useMutation({
    mutationFn: () =>
      apiSend<SmsSettingsResponse>("/messaging/sms/settings", {
        method: "PATCH",
        csrfToken,
        body: { activation }
      }),
    onSuccess: (data) => {
      toast.success("SMS activation saved");
      setActivation(data.activation);
      setDlt(data.dlt_otp);
      setError(null);
      refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  const saveDlt = useMutation({
    mutationFn: () =>
      apiSend<SmsSettingsResponse>("/messaging/sms/settings", {
        method: "PATCH",
        csrfToken,
        body: { dlt_otp: dlt }
      }),
    onSuccess: (data) => {
      toast.success("DLT OTP settings saved");
      setActivation(data.activation);
      setDlt(data.dlt_otp);
      setError(null);
      refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  const sendBulk = useMutation({
    mutationFn: () =>
      apiSend<{ queued: number }>("/messaging/sms/bulk", {
        method: "POST",
        csrfToken,
        body: {
          group: bulkGroup,
          ...(bulkService !== "all" ? { serviceId: Number(bulkService) } : {}),
          body: bulkBody
        }
      }),
    onSuccess: (data) => {
      toast.success(`${data.queued} SMS queued in the local outbox`);
      setBulkBody("");
      setError(null);
      refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  const saveEmail = useMutation({
    mutationFn: () =>
      apiSend<EmailSettingsJson>("/messaging/email/settings", {
        method: "PATCH",
        csrfToken,
        body: {
          hostname: emailSettings.hostname,
          port: emailSettings.port,
          security: emailSettings.security,
          username: emailSettings.username,
          senderName: emailSettings.sender_name,
          senderEmail: emailSettings.sender_email
        }
      }),
    onSuccess: (settings) => {
      toast.success("Email settings saved");
      setEmailSettings(settings);
      setError(null);
      refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  const sendTestEmail = useMutation({
    mutationFn: () =>
      apiSend<{ queued: number }>("/messaging/email/test", {
        method: "POST",
        csrfToken,
        body: { recipient: testRecipient }
      }),
    onSuccess: () => {
      toast.success("Test email queued locally");
      setTestRecipient("");
      setError(null);
      refresh();
    },
    onError: (mutationError) => setError(apiErrorText(mutationError))
  });

  const smsRows: MessageJson[] =
    historyType !== "all" || historyStatus !== "all"
      ? filteredHistory.data?.rows ?? []
      : messaging.data.sms.history;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Messaging</h1>
        <p className="text-sm text-muted-foreground">
          SMS and email settings, campaigns and history. Every message stays in the local outbox;
          no SMS or SMTP provider is connected.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Credits purchased</CardDescription>
            <CardTitle className="text-2xl">{messaging.data.sms.credits}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>SMS used</CardDescription>
            <CardTitle className="text-2xl">{messaging.data.sms.used}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Balance</CardDescription>
            <CardTitle className="text-2xl">{messaging.data.sms.balance}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>SMS activation</CardTitle>
            <CardDescription>DLT registration identifiers used for campaigns.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="activation-entity">Entity ID</Label>
              <Input
                id="activation-entity"
                value={activation.entity_id}
                maxLength={80}
                onChange={(event) =>
                  setActivation((current) => ({ ...current, entity_id: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="activation-sender">Sender ID</Label>
              <Input
                id="activation-sender"
                value={activation.sender_id}
                maxLength={80}
                onChange={(event) =>
                  setActivation((current) => ({ ...current, sender_id: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="activation-template">Template ID</Label>
              <Input
                id="activation-template"
                value={activation.template_id}
                maxLength={120}
                onChange={(event) =>
                  setActivation((current) => ({ ...current, template_id: event.target.value }))
                }
              />
            </div>
            {canWrite ? (
              <Button
                type="button"
                disabled={saveActivation.isPending}
                onClick={() => saveActivation.mutate()}
              >
                {saveActivation.isPending ? "Saving…" : "Save activation"}
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bulk SMS</CardTitle>
            <CardDescription>
              Queue a campaign in the local outbox. No OTP provider is connected.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="bulk-group">Recipients</Label>
              <Select value={bulkGroup} onValueChange={setBulkGroup}>
                <SelectTrigger id="bulk-group" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {messaging.data.groups.map((group) => (
                    <SelectItem key={group.value} value={group.value}>
                      {group.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="bulk-service">Service</Label>
              <Select value={bulkService} onValueChange={setBulkService}>
                <SelectTrigger id="bulk-service" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All services</SelectItem>
                  {messaging.data.services.map((service) => (
                    <SelectItem key={service.id} value={String(service.id)}>
                      {service.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="bulk-body">Message</Label>
              <Textarea
                id="bulk-body"
                rows={4}
                maxLength={2000}
                value={bulkBody}
                onChange={(event) => setBulkBody(event.target.value)}
              />
            </div>
            {canWrite ? (
              <Button
                type="button"
                disabled={sendBulk.isPending || bulkBody.trim() === ""}
                onClick={() => sendBulk.mutate()}
              >
                {sendBulk.isPending ? "Queueing…" : "Send bulk SMS"}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>DLT OTP settings</CardTitle>
          <CardDescription>
            OTP templates and app hashes. No OTP provider is connected.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            {dltTextFields.map(([key, label]) => (
              <div key={key} className="space-y-2">
                <Label htmlFor={`dlt-${key}`}>{label}</Label>
                <Input
                  id={`dlt-${key}`}
                  value={dlt[key]}
                  maxLength={key === "otp_message" ? 500 : 200}
                  onChange={(event) =>
                    setDlt((current) => ({ ...current, [key]: event.target.value }))
                  }
                />
              </div>
            ))}
            <div className="space-y-2">
              <Label htmlFor="dlt-otp-length">OTP length</Label>
              <Input
                id="dlt-otp-length"
                type="number"
                min={4}
                max={8}
                value={dlt.otp_length}
                onChange={(event) =>
                  setDlt((current) => ({ ...current, otp_length: Number(event.target.value) }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dlt-otp-expiry">OTP expiry (minutes)</Label>
              <Input
                id="dlt-otp-expiry"
                type="number"
                min={1}
                max={60}
                value={dlt.otp_expiry_minutes}
                onChange={(event) =>
                  setDlt((current) => ({
                    ...current,
                    otp_expiry_minutes: Number(event.target.value)
                  }))
                }
              />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {dltBooleanFields.map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2"
              >
                <span className="text-sm">{label}</span>
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={dlt[key]}
                  onChange={(event) =>
                    setDlt((current) => ({ ...current, [key]: event.target.checked }))
                  }
                />
              </label>
            ))}
          </div>
          {canWrite ? (
            <Button type="button" disabled={saveDlt.isPending} onClick={() => saveDlt.mutate()}>
              {saveDlt.isPending ? "Saving…" : "Save DLT settings"}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>SMS history</CardTitle>
          <CardDescription>Newest first, local outbox only.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="history-type">Type</Label>
              <Select value={historyType} onValueChange={setHistoryType}>
                <SelectTrigger id="history-type" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="campaign">Campaign</SelectItem>
                  <SelectItem value="notification">Notification</SelectItem>
                  <SelectItem value="test">Test</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="history-status">Status</Label>
              <Select value={historyStatus} onValueChange={setHistoryStatus}>
                <SelectTrigger id="history-status" className="w-40">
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
          {filteredHistory.isFetching ? (
            <p className="text-sm text-muted-foreground">Loading messages…</p>
          ) : null}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Body</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Type</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {smsRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">
                    No SMS messages in this range.
                  </TableCell>
                </TableRow>
              ) : (
                smsRows.map((message) => (
                  <TableRow key={message.id}>
                    <TableCell>{formatDateTime(message.created_at)}</TableCell>
                    <TableCell>{message.recipient ?? "—"}</TableCell>
                    <TableCell>{message.subject ?? "—"}</TableCell>
                    <TableCell className="max-w-xs truncate">{message.body ?? "—"}</TableCell>
                    <TableCell>{statusLabel(message.status)}</TableCell>
                    <TableCell>{message.related_type ?? "—"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Email settings</CardTitle>
            <CardDescription>SMTP details are stored locally only.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="email-hostname">Hostname</Label>
              <Input
                id="email-hostname"
                value={emailSettings.hostname}
                maxLength={160}
                onChange={(event) =>
                  setEmailSettings((current) => ({ ...current, hostname: event.target.value }))
                }
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="email-port">Port</Label>
                <Input
                  id="email-port"
                  type="number"
                  min={1}
                  max={65535}
                  value={emailSettings.port}
                  onChange={(event) =>
                    setEmailSettings((current) => ({
                      ...current,
                      port: Number(event.target.value)
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email-security">Security</Label>
                <Select
                  value={emailSettings.security}
                  onValueChange={(value) =>
                    setEmailSettings((current) => ({
                      ...current,
                      security: value as EmailSettingsJson["security"]
                    }))
                  }
                >
                  <SelectTrigger id="email-security" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TLS (587)">TLS (587)</SelectItem>
                    <SelectItem value="SSL (465)">SSL (465)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email-username">Username</Label>
              <Input
                id="email-username"
                value={emailSettings.username}
                maxLength={160}
                onChange={(event) =>
                  setEmailSettings((current) => ({ ...current, username: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email-sender-name">Sender name</Label>
              <Input
                id="email-sender-name"
                value={emailSettings.sender_name}
                maxLength={160}
                onChange={(event) =>
                  setEmailSettings((current) => ({ ...current, sender_name: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email-sender-email">Sender email</Label>
              <Input
                id="email-sender-email"
                type="email"
                value={emailSettings.sender_email}
                maxLength={160}
                onChange={(event) =>
                  setEmailSettings((current) => ({ ...current, sender_email: event.target.value }))
                }
              />
            </div>
            {canWrite ? (
              <Button
                type="button"
                disabled={saveEmail.isPending}
                onClick={() => saveEmail.mutate()}
              >
                {saveEmail.isPending ? "Saving…" : "Save email settings"}
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Test email</CardTitle>
            <CardDescription>
              Queue a local test message. No SMTP provider is connected.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="test-recipient">Recipient</Label>
              <Input
                id="test-recipient"
                type="email"
                maxLength={160}
                value={testRecipient}
                onChange={(event) => setTestRecipient(event.target.value)}
              />
            </div>
            {canWrite ? (
              <Button
                type="button"
                disabled={sendTestEmail.isPending || testRecipient.trim() === ""}
                onClick={() => sendTestEmail.mutate()}
              >
                {sendTestEmail.isPending ? "Queueing…" : "Send test email"}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Email history</CardTitle>
          <CardDescription>Newest first, local outbox only.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Type</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {messaging.data.email.history.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground">
                    No emails in the local outbox.
                  </TableCell>
                </TableRow>
              ) : (
                messaging.data.email.history.map((message) => (
                  <TableRow key={message.id}>
                    <TableCell>{formatDateTime(message.created_at)}</TableCell>
                    <TableCell>{message.recipient ?? "—"}</TableCell>
                    <TableCell>{message.subject ?? "—"}</TableCell>
                    <TableCell>{statusLabel(message.status)}</TableCell>
                    <TableCell>{message.related_type ?? "—"}</TableCell>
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
