"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/components/session-provider";
import { apiSend } from "@/lib/api";
import type { MedicalResponse } from "@/lib/types";

export function MedicalCard({
  memberId,
  initial
}: {
  memberId: number;
  initial: MedicalResponse;
}) {
  const { csrfToken } = useSession();
  const [answers, setAnswers] = useState<Record<string, boolean>>(initial.answers);
  const [notes, setNotes] = useState(initial.notes ?? "");

  const save = useMutation({
    mutationFn: () =>
      apiSend<MedicalResponse>(`/members/${memberId}/medical`, {
        method: "PUT",
        csrfToken,
        body: { answers, notes: notes.trim() ? notes.trim() : null }
      }),
    onSuccess: (data) => {
      setAnswers(data.answers);
      setNotes(data.notes ?? "");
      toast.success("Medical history saved");
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Medical history</CardTitle>
        <CardDescription>Flag anything the floor should know before training.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">Medical conditions</legend>
            {initial.questions.map((question) => (
              <div key={question.key} className="flex items-center gap-2">
                <input
                  id={`medical-${question.key}`}
                  type="checkbox"
                  className="size-4 rounded border-input accent-primary"
                  checked={answers[question.key] ?? false}
                  onChange={(event) =>
                    setAnswers((current) => ({
                      ...current,
                      [question.key]: event.target.checked
                    }))
                  }
                />
                <Label htmlFor={`medical-${question.key}`} className="font-normal">
                  {question.label}
                </Label>
              </div>
            ))}
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="medical-notes">Notes</Label>
            <Textarea
              id="medical-notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Medication, allergies or doctor advice"
            />
          </div>

          {save.error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {save.error.message}
            </p>
          )}

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save medical history"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
