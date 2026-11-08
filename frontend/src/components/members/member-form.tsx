"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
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
import { useSession } from "@/components/session-provider";
import { ApiError, apiSend } from "@/lib/api";
import { memberSchema, type MemberFormValues } from "@/lib/schemas";
import type { LookupsResponse, Member } from "@/lib/types";

const sources = [
  "Walk In",
  "Facebook",
  "Instagram",
  "Google",
  "Referral",
  "Flyer",
  "WhatsApp",
  "Website",
  "Unknown"
];

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

export function MemberForm({ lookups }: { lookups: LookupsResponse }) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      phone: "",
      email: "",
      dob: "",
      gender: "",
      sourcePromo: "Unknown",
      assignedTrainerId: "",
      notes: ""
    }
  });

  const create = useMutation({
    mutationFn: (values: MemberFormValues) =>
      apiSend<{ member: Member }>("/members", {
        csrfToken,
        body: {
          ...values,
          assignedTrainerId: values.assignedTrainerId ? Number(values.assignedTrainerId) : null
        }
      }),
    onSuccess: ({ member }) => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(`${member.first_name} added`);
      router.push(`/members/${member.id}`);
      router.refresh();
    }
  });

  const existingId =
    create.error instanceof ApiError && create.error.code === "DUPLICATE_PHONE"
      ? create.error.fields?.existingId
      : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New member</h1>
        <p className="text-sm text-muted-foreground">
          Save the basics now; sell a plan from the member profile later.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Member details</CardTitle>
          <CardDescription>Name and mobile number are required.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-6"
            onSubmit={form.handleSubmit((values) => create.mutate(values))}
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="firstName">First name</Label>
                <Input
                  id="firstName"
                  aria-invalid={Boolean(form.formState.errors.firstName)}
                  {...form.register("firstName")}
                />
                <FieldError message={form.formState.errors.firstName?.message} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last name</Label>
                <Input
                  id="lastName"
                  aria-invalid={Boolean(form.formState.errors.lastName)}
                  {...form.register("lastName")}
                />
                <FieldError message={form.formState.errors.lastName?.message} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Mobile number</Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  placeholder="10-digit mobile"
                  aria-invalid={Boolean(form.formState.errors.phone)}
                  {...form.register("phone")}
                />
                <FieldError message={form.formState.errors.phone?.message} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="Optional"
                  aria-invalid={Boolean(form.formState.errors.email)}
                  {...form.register("email")}
                />
                <FieldError message={form.formState.errors.email?.message} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dob">Date of birth</Label>
                <Input id="dob" type="date" {...form.register("dob")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="gender">Gender</Label>
                <Controller
                  control={form.control}
                  name="gender"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="gender" className="w-full" aria-label="Gender">
                        <SelectValue placeholder="Select gender" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Male">Male</SelectItem>
                        <SelectItem value="Female">Female</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sourcePromo">Source</Label>
                <Controller
                  control={form.control}
                  name="sourcePromo"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="sourcePromo" className="w-full" aria-label="Source">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {sources.map((source) => (
                          <SelectItem key={source} value={source}>
                            {source}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="assignedTrainerId">Trainer</Label>
                <Controller
                  control={form.control}
                  name="assignedTrainerId"
                  render={({ field }) => (
                    <Select
                      value={field.value || "none"}
                      onValueChange={(value) => field.onChange(value === "none" ? "" : value)}
                    >
                      <SelectTrigger
                        id="assignedTrainerId"
                        className="w-full"
                        aria-label="Assigned trainer"
                      >
                        <SelectValue placeholder="Unassigned" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Unassigned</SelectItem>
                        {lookups.trainers.map((trainer) => (
                          <SelectItem key={trainer.id} value={String(trainer.id)}>
                            {trainer.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                rows={3}
                placeholder="Injuries, preferences, anything the floor should know"
                aria-invalid={Boolean(form.formState.errors.notes)}
                {...form.register("notes")}
              />
              <FieldError message={form.formState.errors.notes?.message} />
            </div>

            {create.error && (
              <div className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                <p>{create.error.message}</p>
                {existingId != null && (
                  <Link
                    href={`/members/${existingId}`}
                    className="font-medium underline underline-offset-4"
                  >
                    Open the existing member
                  </Link>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" asChild>
                <Link href="/members">Cancel</Link>
              </Button>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? "Saving…" : "Create member"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
