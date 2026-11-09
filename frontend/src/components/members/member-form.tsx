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

const emptyValues: MemberFormValues = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  dob: "",
  gender: "",
  sourcePromo: "Unknown",
  assignedTrainerId: "",
  notes: "",
  altPhone: "",
  address1: "",
  address2: "",
  city: "",
  state: "",
  pincode: "",
  emergencyName: "",
  emergencyPhone: "",
  emergencyEmail: "",
  emergencyRelationship: "",
  referralName: "",
  referralClientId: ""
};

function valuesFor(member?: Member): MemberFormValues {
  if (!member) return emptyValues;
  const gender =
    member.gender === "Male" || member.gender === "Female" || member.gender === "Other"
      ? member.gender
      : "";
  return {
    firstName: member.first_name,
    lastName: member.last_name ?? "",
    phone: member.phone,
    email: member.email ?? "",
    dob: member.dob?.slice(0, 10) ?? "",
    gender,
    sourcePromo: member.source_promo ?? "Unknown",
    assignedTrainerId: member.assigned_trainer_id ? String(member.assigned_trainer_id) : "",
    notes: member.notes ?? "",
    altPhone: member.alt_phone ?? "",
    address1: member.address1 ?? "",
    address2: member.address2 ?? "",
    city: member.city ?? "",
    state: member.state ?? "",
    pincode: member.pincode ?? "",
    emergencyName: member.emergency?.name ?? "",
    emergencyPhone: member.emergency?.phone ?? "",
    emergencyEmail: member.emergency?.email ?? "",
    emergencyRelationship: member.emergency?.relationship ?? "",
    referralName: member.referral_name ?? "",
    referralClientId: member.referral_client_id ? String(member.referral_client_id) : ""
  };
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

export function MemberForm({
  lookups,
  member
}: {
  lookups: LookupsResponse;
  member?: Member;
}) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const editing = Boolean(member);

  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberSchema),
    defaultValues: valuesFor(member)
  });

  const save = useMutation({
    mutationFn: (values: MemberFormValues) => {
      const body = {
        ...values,
        assignedTrainerId: values.assignedTrainerId ? Number(values.assignedTrainerId) : null,
        referralClientId: values.referralClientId ? Number(values.referralClientId) : null
      };
      if (member) {
        return apiSend<{ member: Member }>(`/members/${member.id}`, {
          method: "PATCH",
          csrfToken,
          body
        });
      }
      return apiSend<{ member: Member }>("/members", { csrfToken, body });
    },
    onSuccess: ({ member: saved }) => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(editing ? `${saved.first_name} updated` : `${saved.first_name} added`);
      router.push(`/members/${saved.id}`);
      router.refresh();
    }
  });

  const existingId =
    save.error instanceof ApiError && save.error.code === "DUPLICATE_PHONE"
      ? save.error.fields?.existingId
      : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {editing ? "Edit member" : "New member"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {editing
            ? "Update contact details and emergency information."
            : "Save the basics now; sell a plan from the member profile later."}
        </p>
      </div>

      <form
        className="space-y-6"
        onSubmit={form.handleSubmit((values) => save.mutate(values))}
        noValidate
      >
        <Card>
          <CardHeader>
            <CardTitle>Member details</CardTitle>
            <CardDescription>Name and mobile number are required.</CardDescription>
          </CardHeader>
          <CardContent>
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

            <div className="mt-4 space-y-2">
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contact and emergency</CardTitle>
            <CardDescription>Address, emergency contact and referral.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="altPhone">Alternate mobile</Label>
                <Input id="altPhone" type="tel" {...form.register("altPhone")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pincode">Pincode</Label>
                <Input id="pincode" inputMode="numeric" {...form.register("pincode")} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="address1">Address line 1</Label>
                <Input id="address1" {...form.register("address1")} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="address2">Address line 2</Label>
                <Input id="address2" {...form.register("address2")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input id="city" {...form.register("city")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="state">State</Label>
                <Input id="state" {...form.register("state")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="emergencyName">Emergency contact</Label>
                <Input id="emergencyName" {...form.register("emergencyName")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="emergencyPhone">Emergency phone</Label>
                <Input id="emergencyPhone" type="tel" {...form.register("emergencyPhone")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="emergencyEmail">Emergency email</Label>
                <Input
                  id="emergencyEmail"
                  type="email"
                  aria-invalid={Boolean(form.formState.errors.emergencyEmail)}
                  {...form.register("emergencyEmail")}
                />
                <FieldError message={form.formState.errors.emergencyEmail?.message} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="emergencyRelationship">Relationship</Label>
                <Input id="emergencyRelationship" {...form.register("emergencyRelationship")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="referralName">Referred by</Label>
                <Input
                  id="referralName"
                  placeholder="Name of the person who referred them"
                  {...form.register("referralName")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="referralClientId">Referring member ID</Label>
                <Input
                  id="referralClientId"
                  inputMode="numeric"
                  placeholder="Optional member id"
                  {...form.register("referralClientId")}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {save.error && (
          <div className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <p>{save.error.message}</p>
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
            <Link href={member ? `/members/${member.id}` : "/members"}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : editing ? "Save changes" : "Create member"}
          </Button>
        </div>
      </form>
    </div>
  );
}
