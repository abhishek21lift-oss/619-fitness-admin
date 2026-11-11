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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiSend } from "@/lib/api";
import type { FitnessCenterSettings } from "@/lib/types";

type Field = { key: string; label: string; kind: "bool" | "number" | "text" };

const groups: Array<{ title: string; description: string; fields: Field[] }> = [
  {
    title: "Messaging",
    description: "Automatic messages sent to members and enquiries.",
    fields: [
      { key: "send_message_on_enquiry", label: "Message on enquiry", kind: "bool" },
      { key: "send_message_on_expiry", label: "Message on expiry", kind: "bool" },
      { key: "send_message_on_birthday", label: "Birthday message", kind: "bool" },
      { key: "email_on_bill_generation", label: "Email bill after generation", kind: "bool" }
    ]
  },
  {
    title: "App",
    description: "Features available in the member and trainer apps.",
    fields: [
      { key: "show_live_traffic", label: "Show live traffic", kind: "bool" },
      { key: "allow_diet_plan", label: "Allow diet plans", kind: "bool" },
      { key: "allow_workout_plan", label: "Allow workout plans", kind: "bool" },
      { key: "allow_personal_training", label: "Allow personal training", kind: "bool" },
      { key: "allow_qr_tab", label: "Allow QR tab", kind: "bool" },
      { key: "allow_recipes", label: "Allow recipes", kind: "bool" },
      { key: "show_batch_info", label: "Show batch information", kind: "bool" },
      { key: "show_appointments", label: "Show appointments", kind: "bool" },
      { key: "allow_freezing", label: "Allow membership freezing", kind: "bool" }
    ]
  },
  {
    title: "Operations",
    description: "Rules applied to classes, challenges and cancellations.",
    fields: [
      { key: "class_limiter", label: "Limit class bookings", kind: "bool" },
      { key: "auto_approve_challenge", label: "Auto-approve challenges", kind: "bool" },
      { key: "auto_approve_community", label: "Auto-approve community posts", kind: "bool" },
      { key: "renew_add_subs", label: "Add renewals as new subscriptions", kind: "bool" },
      { key: "only_pt_request_cancel", label: "Only PT can request cancellation", kind: "bool" },
      { key: "mem_block_days", label: "Member block days", kind: "number" }
    ]
  },
  {
    title: "Links",
    description: "Public links used by the member app.",
    fields: [
      { key: "website_url", label: "Website URL", kind: "text" },
      { key: "web_app_url", label: "Web app URL", kind: "text" },
      { key: "android_app_url", label: "Android app URL", kind: "text" },
      { key: "ios_app_url", label: "iOS app URL", kind: "text" }
    ]
  },
  {
    title: "Preferences",
    description: "Operational defaults for exports, dashboard and push messages.",
    fields: [
      { key: "daily_export_email", label: "Daily export email", kind: "text" },
      { key: "dashboard_select", label: "Dashboard", kind: "text" },
      { key: "checkin_search_by", label: "Check-in search by", kind: "text" },
      { key: "cancel_pt_session_access", label: "Cancel PT session access", kind: "text" },
      { key: "push_notification_to", label: "Push notifications to", kind: "text" }
    ]
  }
];

function errorMessage(error: Error) {
  if (error instanceof ApiError) {
    const field = Object.values(error.fields ?? {})[0];
    if (typeof field === "string") return `${error.message} ${field}`;
  }
  return error.message;
}

export function FitnessCenterForm({
  initialSettings
}: {
  initialSettings: FitnessCenterSettings;
}) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const [form, setForm] = useState<FitnessCenterSettings>(initialSettings);

  const save = useMutation({
    mutationFn: () =>
      apiSend<FitnessCenterSettings>("/settings/fitness-center", {
        method: "PATCH",
        csrfToken,
        body: form
      }),
    onSuccess: (settings) => {
      toast.success("Fitness center settings saved");
      setForm(settings);
      router.refresh();
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  function update(key: string, value: boolean | string | number) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  return (
    <div className="space-y-6">
      <Link
        href="/settings"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to settings
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Fitness center</h1>
        <p className="text-sm text-muted-foreground">
          Messaging, app features, links and operational preferences.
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
          {groups.map((group) => (
            <Card key={group.title}>
              <CardHeader>
                <CardTitle>{group.title}</CardTitle>
                <CardDescription>{group.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {group.fields.map((field) =>
                  field.kind === "bool" ? (
                    <label
                      key={field.key}
                      className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2"
                    >
                      <span className="text-sm">{field.label}</span>
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={Boolean(form[field.key])}
                        onChange={(event) => update(field.key, event.target.checked)}
                      />
                    </label>
                  ) : (
                    <div key={field.key} className="space-y-2">
                      <Label htmlFor={field.key}>{field.label}</Label>
                      <Input
                        id={field.key}
                        type={field.kind === "number" ? "number" : "text"}
                        min={field.kind === "number" ? 0 : undefined}
                        max={field.kind === "number" ? 3650 : undefined}
                        maxLength={field.kind === "text" ? 300 : undefined}
                        value={String(form[field.key] ?? "")}
                        onChange={(event) =>
                          update(
                            field.key,
                            field.kind === "number"
                              ? Number(event.target.value)
                              : event.target.value
                          )
                        }
                      />
                    </div>
                  )
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save settings"}
        </Button>
      </form>
    </div>
  );
}
