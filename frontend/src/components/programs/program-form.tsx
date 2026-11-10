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
import { MoneyInput } from "@/components/ui/money-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiSend } from "@/lib/api";
import type { LookupUser, ProgramRow } from "@/lib/types";

type FormState = {
  name: string;
  description: string;
  schedule: string;
  startDate: string;
  endDate: string;
  capacity: string;
  trainerId: string;
  pricePaise: number;
  active: boolean;
};

function initialState(program?: ProgramRow): FormState {
  return {
    name: program?.name ?? "",
    description: program?.description ?? "",
    schedule: program?.schedule ?? "",
    startDate: program?.start_date ?? "",
    endDate: program?.end_date ?? "",
    capacity: String(program?.capacity ?? 0),
    trainerId: program?.trainer_id ? String(program.trainer_id) : "",
    pricePaise: program?.price_paise ?? 0,
    active: program?.active ?? true
  };
}

export function ProgramForm({
  program,
  trainers
}: {
  program?: ProgramRow;
  trainers: LookupUser[];
}) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => initialState(program));

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        schedule: form.schedule.trim() || null,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        capacity: Number(form.capacity || 0),
        trainerId: form.trainerId ? Number(form.trainerId) : null,
        pricePaise: form.pricePaise,
        active: form.active
      };
      return program
        ? apiSend(`/programs/${program.id}`, { method: "PATCH", csrfToken, body })
        : apiSend("/programs", { csrfToken, body });
    },
    onSuccess: () => {
      toast.success(program ? "Program updated" : "Program created");
      router.push("/programs");
      router.refresh();
    }
  });

  const reversedDates = Boolean(
    form.startDate && form.endDate && form.endDate < form.startDate
  );
  const disabled =
    save.isPending || !form.name.trim() || Number(form.capacity) < 0 || reversedDates;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {program ? `Edit ${program.name}` : "New program"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Programs group members around a course, challenge or transformation.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Program details</CardTitle>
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
                <Label htmlFor="programName">Name</Label>
                <Input
                  id="programName"
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="programSchedule">Schedule</Label>
                <Input
                  id="programSchedule"
                  value={form.schedule}
                  onChange={(event) => update("schedule", event.target.value)}
                  placeholder="Mon/Wed/Fri"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="programStartDate">Start date</Label>
                <Input
                  id="programStartDate"
                  type="date"
                  value={form.startDate}
                  onChange={(event) => update("startDate", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="programEndDate">End date</Label>
                <Input
                  id="programEndDate"
                  type="date"
                  value={form.endDate}
                  onChange={(event) => update("endDate", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="programCapacity">Capacity</Label>
                <Input
                  id="programCapacity"
                  type="number"
                  min={0}
                  value={form.capacity}
                  onChange={(event) => update("capacity", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="programPrice">Price</Label>
                <MoneyInput
                  id="programPrice"
                  value={form.pricePaise}
                  onChange={(value) => update("pricePaise", value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="programTrainer">Trainer</Label>
                <Select
                  value={form.trainerId || "none"}
                  onValueChange={(value) => update("trainerId", value === "none" ? "" : value)}
                >
                  <SelectTrigger id="programTrainer" aria-label="Trainer">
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
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={form.active}
                  onChange={(event) => update("active", event.target.checked)}
                />
                Active
              </label>
            </div>

            <div className="space-y-2">
              <Label htmlFor="programDescription">Description</Label>
              <Textarea
                id="programDescription"
                rows={3}
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
              />
            </div>

            {reversedDates && (
              <p className="text-sm text-destructive">
                End date must be on or after the start date.
              </p>
            )}
            {save.error && (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {save.error.message}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => router.push("/programs")}>
                Cancel
              </Button>
              <Button type="submit" disabled={disabled}>
                {save.isPending ? "Saving…" : program ? "Save changes" : "Create program"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
