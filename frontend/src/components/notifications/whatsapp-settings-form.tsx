"use client";

import { useMutation } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiSend } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { WhatsAppSettings, WhatsAppSettingsResponse } from "@/lib/types";

const templateFields: Array<{ key: keyof WhatsAppSettings; label: string }> = [
  { key: "birthday_template", label: "Birthday template" },
  { key: "irregular_template", label: "Irregular member template" },
  { key: "enquiry_template", label: "Enquiry template" },
  { key: "bill_template", label: "Bill template" },
  { key: "suffix_bill", label: "Bill suffix" },
  { key: "suffix_before_expiry", label: "Before expiry suffix" },
  { key: "suffix_after_expiry", label: "After expiry suffix" },
  { key: "suffix_on_expiry", label: "On expiry suffix" },
  { key: "suffix_balance_due", label: "Balance due suffix" },
  { key: "suffix_paid", label: "Paid suffix" }
];

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

export function WhatsappSettingsForm({ initialData }: { initialData: WhatsAppSettingsResponse }) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "notifications:write");
  const router = useRouter();
  const [form, setForm] = useState<WhatsAppSettings>(initialData.settings);

  const save = useMutation({
    mutationFn: () =>
      apiSend<{ settings: WhatsAppSettings }>("/whatsapp/settings", {
        method: "PATCH",
        csrfToken,
        body: form
      }),
    onSuccess: (result) => {
      toast.success("WhatsApp settings saved");
      setForm(result.settings);
      router.refresh();
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  function update<K extends keyof WhatsAppSettings>(key: K, value: WhatsAppSettings[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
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
        <h1 className="text-2xl font-semibold tracking-tight">WhatsApp settings</h1>
        <p className="text-sm text-muted-foreground">
          Choose which events queue a message and edit the templates. Use {"{{name}}"} for the
          member&apos;s name.
        </p>
      </div>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Triggers</CardTitle>
              <CardDescription>Events that queue a WhatsApp message.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {initialData.triggers.map((trigger) => (
                <label
                  key={trigger.key}
                  className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2"
                >
                  <span className="text-sm">{trigger.label}</span>
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={Boolean(form[trigger.key as keyof WhatsAppSettings])}
                    disabled={!canWrite}
                    onChange={(event) =>
                      update(
                        trigger.key as keyof WhatsAppSettings,
                        event.target.checked as WhatsAppSettings[keyof WhatsAppSettings]
                      )
                    }
                  />
                </label>
              ))}
              <div className="space-y-2 pt-2">
                <Label htmlFor="whatsapp-salutation">Salutation</Label>
                <Select
                  value={form.salutation}
                  onValueChange={(value) => update("salutation", value)}
                  disabled={!canWrite}
                >
                  <SelectTrigger id="whatsapp-salutation" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {initialData.salutations.map((salutation) => (
                      <SelectItem key={salutation} value={salutation}>
                        {salutation}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Templates</CardTitle>
              <CardDescription>Text used when a trigger fires.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {templateFields.map((field) => (
                <div key={field.key} className="space-y-2">
                  <Label htmlFor={`whatsapp-${field.key}`}>{field.label}</Label>
                  <Textarea
                    id={`whatsapp-${field.key}`}
                    value={String(form[field.key] ?? "")}
                    onChange={(event) =>
                      update(field.key, event.target.value as WhatsAppSettings[typeof field.key])
                    }
                    rows={2}
                    maxLength={2000}
                    disabled={!canWrite}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <Button type="submit" disabled={!canWrite || save.isPending}>
          {save.isPending ? "Saving…" : "Save settings"}
        </Button>
      </form>
    </div>
  );
}
