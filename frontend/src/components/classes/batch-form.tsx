"use client";

import { useMutation } from "@tanstack/react-query";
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
import { Textarea } from "@/components/ui/textarea";
import { apiSend } from "@/lib/api";
import type { BatchRow, LookupService, LookupUser } from "@/lib/types";

const weekdays = [
  ["Sunday", 0],
  ["Monday", 1],
  ["Tuesday", 2],
  ["Wednesday", 3],
  ["Thursday", 4],
  ["Friday", 5],
  ["Saturday", 6]
] as const;

const genders = ["unisex", "male", "female"];

type FormState = {
  name: string;
  info: string;
  capacity: string;
  room: string;
  trainerId: string;
  serviceId: string;
  startDate: string;
  endDate: string;
  gender: string;
  days: number[];
  startTime: string;
  endTime: string;
};

function initialState(batch?: BatchRow): FormState {
  const slot = batch?.slots[0];
  return {
    name: batch?.name ?? "",
    info: batch?.info ?? "",
    capacity: String(batch?.capacity ?? 0),
    room: batch?.room ?? "",
    trainerId: batch?.trainer_id ? String(batch.trainer_id) : "",
    serviceId: batch?.service_id ? String(batch.service_id) : "",
    startDate: batch?.start_date ?? "",
    endDate: batch?.end_date ?? "",
    gender: batch?.gender ?? "unisex",
    days: batch?.slots.map((entry) => entry.weekday) ?? [],
    startTime: slot?.start_time ?? "06:00",
    endTime: slot?.end_time ?? "07:00"
  };
}

export function BatchForm({
  batch,
  trainers,
  services
}: {
  batch?: BatchRow;
  trainers: LookupUser[];
  services: LookupService[];
}) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => initialState(batch));

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleDay(day: number) {
    setForm((current) => ({
      ...current,
      days: current.days.includes(day)
        ? current.days.filter((entry) => entry !== day)
        : [...current.days, day].sort((a, b) => a - b)
    }));
  }

  const save = useMutation({
    mutationFn: () => {
      const capacity = Number(form.capacity || 0);
      if (form.days.length > 0 && form.endTime <= form.startTime) {
        throw new Error("End time must be after the start time.");
      }
      const body = {
        name: form.name.trim(),
        info: form.info.trim() || null,
        capacity,
        room: form.room.trim() || null,
        trainerId: form.trainerId ? Number(form.trainerId) : null,
        serviceId: form.serviceId ? Number(form.serviceId) : null,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        gender: form.gender,
        slots: form.days.map((weekday) => ({
          weekday,
          startTime: form.startTime,
          endTime: form.endTime,
          gender: form.gender
        }))
      };
      return batch
        ? apiSend(`/batches/${batch.id}`, { method: "PATCH", csrfToken, body })
        : apiSend("/batches", { csrfToken, body });
    },
    onSuccess: () => {
      toast.success(batch ? "Batch updated" : "Batch created");
      router.push("/classes");
      router.refresh();
    }
  });

  const disabled =
    save.isPending ||
    !form.name.trim() ||
    Number(form.capacity) < 0 ||
    (form.days.length > 0 && form.endTime <= form.startTime);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {batch ? `Edit ${batch.name}` : "New batch"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Name the batch, pick its weekdays and set the default slot.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Batch details</CardTitle>
          <CardDescription>Capacity 0 means unlimited.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="batchName">Name</Label>
                <Input
                  id="batchName"
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="batchCapacity">Capacity</Label>
                <Input
                  id="batchCapacity"
                  type="number"
                  min={0}
                  value={form.capacity}
                  onChange={(event) => update("capacity", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="batchRoom">Room</Label>
                <Input
                  id="batchRoom"
                  value={form.room}
                  onChange={(event) => update("room", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="batchGender">Gender</Label>
                <Select value={form.gender} onValueChange={(value) => update("gender", value)}>
                  <SelectTrigger id="batchGender" aria-label="Gender">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {genders.map((gender) => (
                      <SelectItem key={gender} value={gender} className="capitalize">
                        {gender}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="batchTrainer">Trainer</Label>
                <Select
                  value={form.trainerId || "none"}
                  onValueChange={(value) => update("trainerId", value === "none" ? "" : value)}
                >
                  <SelectTrigger id="batchTrainer" aria-label="Trainer">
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
                <Label htmlFor="batchService">Service</Label>
                <Select
                  value={form.serviceId || "none"}
                  onValueChange={(value) => update("serviceId", value === "none" ? "" : value)}
                >
                  <SelectTrigger id="batchService" aria-label="Service">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No service</SelectItem>
                    {services.map((service) => (
                      <SelectItem key={service.id} value={String(service.id)}>
                        {service.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="batchStartDate">Start date</Label>
                <Input
                  id="batchStartDate"
                  type="date"
                  value={form.startDate}
                  onChange={(event) => update("startDate", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="batchEndDate">End date</Label>
                <Input
                  id="batchEndDate"
                  type="date"
                  value={form.endDate}
                  onChange={(event) => update("endDate", event.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="batchInfo">Info</Label>
              <Textarea
                id="batchInfo"
                rows={2}
                value={form.info}
                onChange={(event) => update("info", event.target.value)}
              />
            </div>

            <div className="space-y-3 rounded-lg border p-4">
              <p className="text-sm font-medium">Weekly slots</p>
              <div className="flex flex-wrap gap-4">
                {weekdays.map(([label, day]) => (
                  <label key={day} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={form.days.includes(day)}
                      onChange={() => toggleDay(day)}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="batchStartTime">Start time</Label>
                  <Input
                    id="batchStartTime"
                    type="time"
                    value={form.startTime}
                    onChange={(event) => update("startTime", event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="batchEndTime">End time</Label>
                  <Input
                    id="batchEndTime"
                    type="time"
                    value={form.endTime}
                    onChange={(event) => update("endTime", event.target.value)}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                The same time applies to every selected weekday.
              </p>
            </div>

            {form.days.length > 0 && form.endTime <= form.startTime && (
              <p className="text-sm text-destructive">End time must be after the start time.</p>
            )}
            {save.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {save.error.message}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => router.push("/classes")}>
                Cancel
              </Button>
              <Button type="submit" disabled={disabled}>
                {save.isPending ? "Saving…" : batch ? "Save changes" : "Create batch"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
