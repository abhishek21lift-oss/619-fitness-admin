"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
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
import { formatDate } from "@/lib/format";
import { enquirySchema, type EnquiryFormValues } from "@/lib/schemas";
import type { EnquiryCreateResponse, EnquiryLookups } from "@/lib/types";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

const emptyValues: EnquiryFormValues = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  dob: "",
  gender: "",
  sourcePromo: "Walk In",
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
  referralClientId: "",
  sourceEnquiry: "",
  date: todayISO(),
  handledBy: "",
  expectedValueRupees: "",
  interestedServiceIds: [],
  followUpType: "Enquiry",
  assignedTo: "",
  response: "Follow up Again",
  convertibility: "Warm",
  dueDate: todayISO(),
  expectedDate: "",
  contactType: "Phone",
  followUpNotes: ""
};

export function EnquiryForm({ lookups }: { lookups: EnquiryLookups }) {
  const { csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const form = useForm<EnquiryFormValues>({
    resolver: zodResolver(enquirySchema),
    defaultValues: emptyValues
  });

  const save = useMutation({
    mutationFn: (values: EnquiryFormValues) =>
      apiSend<EnquiryCreateResponse>("/enquiries", {
        csrfToken,
        body: {
          firstName: values.firstName,
          lastName: values.lastName,
          phone: values.phone,
          email: values.email,
          dob: values.dob || "",
          gender: values.gender || null,
          altPhone: values.altPhone,
          address1: values.address1,
          address2: values.address2,
          city: values.city,
          state: values.state,
          pincode: values.pincode,
          sourcePromo: values.sourcePromo,
          sourceEnquiry: values.sourceEnquiry,
          assignedTrainerId: values.assignedTrainerId ? Number(values.assignedTrainerId) : null,
          referralName: values.referralName,
          referralClientId: values.referralClientId ? Number(values.referralClientId) : null,
          emergencyName: values.emergencyName,
          emergencyPhone: values.emergencyPhone,
          emergencyEmail: values.emergencyEmail,
          emergencyRelationship: values.emergencyRelationship,
          notes: values.notes,
          date: values.date,
          handledBy: values.handledBy ? Number(values.handledBy) : null,
          expectedValuePaise: Math.round(Number(values.expectedValueRupees || 0) * 100),
          interestedServiceIds: values.interestedServiceIds.map(Number),
          followUp: {
            type: values.followUpType || "Enquiry",
            assignedTo: values.assignedTo ? Number(values.assignedTo) : null,
            response: values.response || "Follow up Again",
            convertibility: values.convertibility || "Warm",
            dueDate: values.dueDate || todayISO(),
            expectedDate: values.expectedDate || null,
            contactType: values.contactType || "Phone",
            notes: values.followUpNotes || null
          }
        }
      }),
    onSuccess: ({ enquiry, followup }) => {
      queryClient.invalidateQueries({ queryKey: ["enquiries"] });
      queryClient.invalidateQueries({ queryKey: ["followups"] });
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(`${enquiry.code} saved`, {
        description: `First follow-up due ${formatDate(followup.due_date)}.`
      });
      router.push("/enquiries");
      router.refresh();
    }
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New enquiry</h1>
        <p className="text-sm text-muted-foreground">
          Capture the lead and schedule the first follow-up. An existing mobile number reuses the member.
        </p>
      </div>

      <form
        className="space-y-6"
        onSubmit={form.handleSubmit((values) => save.mutate(values))}
        noValidate
      >
        <Card>
          <CardHeader>
            <CardTitle>Client</CardTitle>
            <CardDescription>Name and mobile number are required.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="firstName">First name</Label>
                <Input id="firstName" {...form.register("firstName")} />
                <FieldError message={form.formState.errors.firstName?.message} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last name</Label>
                <Input id="lastName" {...form.register("lastName")} />
                <FieldError message={form.formState.errors.lastName?.message} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Mobile number</Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  placeholder="10-digit mobile"
                  {...form.register("phone")}
                />
                <FieldError message={form.formState.errors.phone?.message} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" placeholder="Optional" {...form.register("email")} />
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
                        {lookups.sources.map((source) => (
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
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="notes">Client notes</Label>
                <Textarea id="notes" rows={2} {...form.register("notes")} />
                <FieldError message={form.formState.errors.notes?.message} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Enquiry</CardTitle>
            <CardDescription>What are they interested in and what is it worth?</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="date">Enquiry date</Label>
                <Input id="date" type="date" {...form.register("date")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="handledBy">Handled by</Label>
                <Controller
                  control={form.control}
                  name="handledBy"
                  render={({ field }) => (
                    <Select
                      value={field.value || "me"}
                      onValueChange={(value) => field.onChange(value === "me" ? "" : value)}
                    >
                      <SelectTrigger id="handledBy" className="w-full" aria-label="Handled by">
                        <SelectValue placeholder="Me" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="me">Me</SelectItem>
                        {lookups.staff.map((staff) => (
                          <SelectItem key={staff.id} value={String(staff.id)}>
                            {staff.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="expectedValueRupees">Expected value (₹)</Label>
                <Input
                  id="expectedValueRupees"
                  inputMode="numeric"
                  placeholder="0"
                  {...form.register("expectedValueRupees")}
                />
                <FieldError message={form.formState.errors.expectedValueRupees?.message} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sourceEnquiry">Enquiry source detail</Label>
                <Input
                  id="sourceEnquiry"
                  placeholder="Campaign, referrer or note"
                  {...form.register("sourceEnquiry")}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Interested services</Label>
                <Controller
                  control={form.control}
                  name="interestedServiceIds"
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-3 rounded-lg border p-3">
                      {lookups.services.map((service) => {
                        const value = String(service.id);
                        const checked = field.value.includes(value);
                        return (
                          <label
                            key={service.id}
                            className="flex items-center gap-2 text-sm"
                          >
                            <input
                              type="checkbox"
                              className="size-4"
                              checked={checked}
                              onChange={() =>
                                field.onChange(
                                  checked
                                    ? field.value.filter((entry) => entry !== value)
                                    : [...field.value, value]
                                )
                              }
                            />
                            {service.name}
                          </label>
                        );
                      })}
                    </div>
                  )}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>First follow-up</CardTitle>
            <CardDescription>Set the next call so the lead does not go cold.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="followUpType">Type</Label>
                <Input id="followUpType" {...form.register("followUpType")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="assignedTo">Assigned to</Label>
                <Controller
                  control={form.control}
                  name="assignedTo"
                  render={({ field }) => (
                    <Select
                      value={field.value || "me"}
                      onValueChange={(value) => field.onChange(value === "me" ? "" : value)}
                    >
                      <SelectTrigger id="assignedTo" className="w-full" aria-label="Assigned to">
                        <SelectValue placeholder="Me" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="me">Me</SelectItem>
                        {lookups.staff.map((staff) => (
                          <SelectItem key={staff.id} value={String(staff.id)}>
                            {staff.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="response">Response</Label>
                <Controller
                  control={form.control}
                  name="response"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="response" className="w-full" aria-label="Response">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {lookups.responses.map((response) => (
                          <SelectItem key={response} value={response}>
                            {response}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="convertibility">Convertibility</Label>
                <Controller
                  control={form.control}
                  name="convertibility"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="convertibility"
                        className="w-full"
                        aria-label="Convertibility"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {lookups.convertibility.map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dueDate">Due date</Label>
                <Input id="dueDate" type="date" {...form.register("dueDate")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="expectedDate">Expected join date</Label>
                <Input id="expectedDate" type="date" {...form.register("expectedDate")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contactType">Contact type</Label>
                <Input id="contactType" {...form.register("contactType")} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="followUpNotes">Follow-up notes</Label>
                <Textarea id="followUpNotes" rows={2} {...form.register("followUpNotes")} />
              </div>
            </div>
          </CardContent>
        </Card>

        {save.error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {save.error.message}
          </p>
        )}

        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" asChild>
            <Link href="/enquiries">Cancel</Link>
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Create enquiry"}
          </Button>
        </div>
      </form>
    </div>
  );
}
