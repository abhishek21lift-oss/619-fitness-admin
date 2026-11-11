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
import { apiSend } from "@/lib/api";
import { can } from "@/lib/permissions";
import type { SocialLinksJson } from "@/lib/types";

const fields: Array<{ key: keyof SocialLinksJson; label: string }> = [
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
  { key: "twitter", label: "Twitter" },
  { key: "youtube", label: "YouTube" },
  { key: "video", label: "Video" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "whatsapp", label: "WhatsApp" }
];

export function SocialLinksForm({ initialData }: { initialData: SocialLinksJson }) {
  const { user, csrfToken } = useSession();
  const canWrite = can(user, "app-content:write");
  const router = useRouter();
  const [form, setForm] = useState<SocialLinksJson>(initialData);

  const save = useMutation({
    mutationFn: () =>
      apiSend<SocialLinksJson>("/app-content/social-links", {
        method: "PATCH",
        csrfToken,
        body: form
      }),
    onSuccess: (result) => {
      toast.success("Social links saved");
      setForm(result);
      router.refresh();
    }
  });

  return (
    <div className="space-y-6">
      <Link
        href="/app-content"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to app content
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Social links</h1>
        <p className="text-sm text-muted-foreground">
          Profiles and links shown in the member app.
        </p>
      </div>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>Links</CardTitle>
            <CardDescription>Leave a field empty to hide it in the app.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {fields.map((field) => (
              <div key={field.key} className="space-y-2">
                <Label htmlFor={`social-${field.key}`}>{field.label}</Label>
                <Input
                  id={`social-${field.key}`}
                  value={form[field.key]}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, [field.key]: event.target.value }))
                  }
                  maxLength={300}
                  disabled={!canWrite}
                />
              </div>
            ))}
          </CardContent>
        </Card>

        {save.error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {save.error.message}
          </p>
        )}

        <Button type="submit" disabled={!canWrite || save.isPending}>
          {save.isPending ? "Saving…" : "Save links"}
        </Button>
      </form>
    </div>
  );
}
