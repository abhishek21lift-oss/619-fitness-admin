"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { apiSend } from "@/lib/api";
import type { AppointmentLookups, AppointmentRow } from "@/lib/types";

type FormState = {
  clientId: string;
  purpose: string;
  date: string;
  startTime: string;
  endTime: string;
  handledBy: string;
  room: string;
  comments: string;
  status: string;
  notifyClient: boolean;
};

function label(value: string) {
  return value.replace("_", " ");
}

function initialState(appointment: AppointmentRow | undefined, date: string): FormState {
  return {
    clientId: appointment?.client_id ? String(appointment.client_id) : "",
    purpose: appointment?.purpose ?? "Meeting",
    date: appointment?.date ?? date,
    startTime: appointment?.start_time ?? "09:00",
    endTime: appointment?.end_time ?? "10:00",
    handledBy: appointment?.handled_by ? String(appointment.handled_by) : "",
    room: appointment?.room ?? "",
    comments: appointment?.comments ?? "",
    status: appointment?.status ?? "open",
    notifyClient: appointment?.notify_client ?? false
  };
}

export function AppointmentDialog({
  appointment,
  date,
  lookups,
  onClose
}: {
  appointment?: AppointmentRow;
  date: string;
  lookups: AppointmentLookups;
  onClose: () => void;
}) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(() => initialState(appointment, date));
  const [clientSearch, setClientSearch] = useState("");

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const matches = lookups.clients.filter((client) => {
    const term = clientSearch.trim().toLowerCase();
    if (!term) return true;
    return [client.code, client.first_name, client.last_name, client.phone]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(term));
  });
  const selectedClient = lookups.clients.find((client) => String(client.id) === form.clientId);
  const visibleClients =
    selectedClient && !matches.includes(selectedClient)
      ? [selectedClient, ...matches].slice(0, 50)
      : matches.slice(0, 50);

  const save = useMutation({
    mutationFn: () => {
      const timeError = form.endTime <= form.startTime ? "End time must be after start time" : "";
      if (timeError) throw new Error(timeError);
      const body = {
        clientId: Number(form.clientId),
        purpose: form.purpose,
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        handledBy: form.handledBy ? Number(form.handledBy) : null,
        room: form.room.trim() || null,
        comments: form.comments.trim() || null,
        notifyClient: form.notifyClient
      };
      if (appointment) {
        return apiSend(`/appointments/${appointment.id}`, {
          method: "PATCH",
          csrfToken,
          body
        });
      }
      return apiSend("/appointments", {
        csrfToken,
        body: { ...body, status: form.status }
      });
    },
    onSuccess: () => {
      toast.success(appointment ? "Appointment updated" : "Appointment created");
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      router.refresh();
      onClose();
    }
  });

  const disabled =
    save.isPending ||
    !form.clientId ||
    !form.purpose ||
    !form.date ||
    !form.startTime ||
    !form.endTime ||
    form.endTime <= form.startTime;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{appointment ? "Edit appointment" : "New appointment"}</DialogTitle>
          <DialogDescription>
            {appointment
              ? "Update the slot, member or handler."
              : "Book a slot for a member at the front desk."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="appointmentClientSearch">Member search</Label>
            <Input
              id="appointmentClientSearch"
              placeholder="Name, code or phone"
              value={clientSearch}
              onChange={(event) => setClientSearch(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="appointmentClient">Member</Label>
            <Select
              value={form.clientId || undefined}
              onValueChange={(value) => update("clientId", value)}
            >
              <SelectTrigger id="appointmentClient" aria-label="Member">
                <SelectValue placeholder="Choose member" />
              </SelectTrigger>
              <SelectContent>
                {visibleClients.map((client) => (
                  <SelectItem key={client.id} value={String(client.id)}>
                    {client.code} · {client.first_name} {client.last_name ?? ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="appointmentPurpose">Purpose</Label>
              <Select
                value={form.purpose}
                onValueChange={(value) => update("purpose", value)}
              >
                <SelectTrigger id="appointmentPurpose" aria-label="Purpose">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {lookups.purposes.map((purpose) => (
                    <SelectItem key={purpose} value={purpose}>
                      {purpose}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="appointmentHandler">Handled by</Label>
              <Select
                value={form.handledBy || "none"}
                onValueChange={(value) => update("handledBy", value === "none" ? "" : value)}
              >
                <SelectTrigger id="appointmentHandler" aria-label="Handled by">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No handler</SelectItem>
                  {lookups.staff.map((member) => (
                    <SelectItem key={member.id} value={String(member.id)}>
                      {member.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="appointmentDate">Date</Label>
              <Input
                id="appointmentDate"
                type="date"
                value={form.date}
                onChange={(event) => update("date", event.target.value)}
              />
            </div>
            {!appointment && (
              <div className="space-y-2">
                <Label htmlFor="appointmentStatus">Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(value) => update("status", value)}
                >
                  <SelectTrigger id="appointmentStatus" aria-label="Status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {lookups.statuses.map((status) => (
                      <SelectItem key={status} value={status}>
                        {label(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="appointmentStart">Start time</Label>
              <Input
                id="appointmentStart"
                type="time"
                value={form.startTime}
                onChange={(event) => update("startTime", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="appointmentEnd">End time</Label>
              <Input
                id="appointmentEnd"
                type="time"
                value={form.endTime}
                onChange={(event) => update("endTime", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="appointmentRoom">Room</Label>
              <Input
                id="appointmentRoom"
                value={form.room}
                onChange={(event) => update("room", event.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="appointmentComments">Comments</Label>
            <Textarea
              id="appointmentComments"
              rows={2}
              value={form.comments}
              onChange={(event) => update("comments", event.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={form.notifyClient}
              onChange={(event) => update("notifyClient", event.target.checked)}
            />
            Queue WhatsApp notification (local outbox)
          </label>

          {form.endTime <= form.startTime && (
            <p className="text-sm text-destructive">End time must be after the start time.</p>
          )}
          {save.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {save.error.message}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={disabled}>
              {save.isPending ? "Saving…" : appointment ? "Save changes" : "Create appointment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
