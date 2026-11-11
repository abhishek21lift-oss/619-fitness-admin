"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiSend } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { MeasurementFieldsResponse } from "@/lib/types";

export function MeasurementFieldsForm({ initialFields }: { initialFields: string[] }) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "trainer-content:write");
  const [text, setText] = useState(initialFields.join("\n"));

  const save = useMutation({
    mutationFn: () =>
      apiSend<MeasurementFieldsResponse>("/trainer-content/measurements", {
        method: "PATCH",
        csrfToken,
        body: {
          fields: text
            .split("\n")
            .map((value) => value.trim())
            .filter(Boolean)
        }
      }),
    onSuccess: (data) => {
      setText(data.fields.join("\n"));
      toast.success("Measurement fields saved");
    },
    onError: (error) => toast.error(error.message)
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="measurement-fields">Fields</Label>
        <Textarea
          id="measurement-fields"
          rows={6}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={"Weight\nChest\nWaist"}
          disabled={!canWrite}
        />
        <p className="text-sm text-muted-foreground">One measurement per line.</p>
      </div>
      {canWrite && (
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save fields"}
        </Button>
      )}
    </form>
  );
}
