import { ArrowLeft, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BillingPanel } from "@/components/billing/billing-action-dialog";
import { StatusBadge } from "@/components/members/status-badge";
import { DocumentsCard } from "@/components/members/documents-card";
import { MedicalCard } from "@/components/members/medical-card";
import { TrainerContentCard } from "@/components/members/trainer-content-card";
import { MemberAttendanceCard } from "@/components/attendance/member-attendance-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import { formatDate, formatINR } from "@/lib/format";
import type {
  BillingSettings,
  DocumentsResponse,
  LookupsResponse,
  MedicalResponse,
  MemberAttendanceResponse,
  MemberDetailResponse,
  MemberTrainerContentResponse,
  PaymentsResponse
} from "@/lib/types";

async function optional<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return null;
    throw error;
  }
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value || "—"}</dd>
    </div>
  );
}

export default async function MemberDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ enquiry?: string; enquiryCode?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const enquiryId = query.enquiry && /^\d+$/.test(query.enquiry) ? Number(query.enquiry) : undefined;
  const enquiryCode =
    query.enquiryCode && /^ENQ-\d+$/.test(query.enquiryCode) ? query.enquiryCode : null;

  let detail: MemberDetailResponse;
  let medical: MedicalResponse;
  let documents: DocumentsResponse;
  let attendance: MemberAttendanceResponse | null;
  let lookups: LookupsResponse | null;
  let settings: BillingSettings | null;
  let payments: PaymentsResponse | null;
  let trainerContent: MemberTrainerContentResponse;
  try {
    [detail, medical, documents, attendance, lookups, settings, payments, trainerContent] = await Promise.all([
      apiGetServer<MemberDetailResponse>(`/members/${id}`),
      apiGetServer<MedicalResponse>(`/members/${id}/medical`),
      apiGetServer<DocumentsResponse>(`/members/${id}/documents`),
      optional(apiGetServer<MemberAttendanceResponse>(`/attendance/members/${id}`, { allowForbidden: true })),
      optional(apiGetServer<LookupsResponse>("/lookups", { allowForbidden: true })),
      optional(apiGetServer<BillingSettings>("/billing/settings", { allowForbidden: true })),
      optional(apiGetServer<PaymentsResponse>("/payments?limit=200", { allowForbidden: true })),
      apiGetServer<MemberTrainerContentResponse>(`/members/${id}/trainer-content`),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const { member, subscriptions } = detail;
  const memberPayments = (payments?.rows ?? []).filter(
    (payment) => payment.client_id === member.id
  );
  const name = [member.first_name, member.last_name].filter(Boolean).join(" ");
  const address = [member.address1, member.address2, member.city, member.state, member.pincode]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6">
      <Link
        href="/members"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to members
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
            <StatusBadge status={member.status} />
          </div>
          <p className="font-mono text-xs text-muted-foreground">{member.code}</p>
          <p className="text-sm text-muted-foreground">
            {member.phone}
            {member.email ? ` · ${member.email}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`/members/${member.id}/edit`}>
              <Pencil />
              Edit
            </Link>
          </Button>
          <Button asChild>
            <Link href="/members/new">
              <Plus />
              New member
            </Link>
          </Button>
        </div>
      </div>

      {enquiryId && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          Converting enquiry {enquiryCode ?? `#${enquiryId}`}. Sell a plan to mark it converted.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Contact</CardTitle>
            <CardDescription>Phone, email and address</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y">
              <Field label="Mobile" value={member.phone} />
              <Field label="Alternate" value={member.alt_phone} />
              <Field label="Email" value={member.email} />
              <Field label="Address" value={address} />
              <Field label="Date of birth" value={member.dob ? formatDate(member.dob) : null} />
              <Field label="Gender" value={member.gender} />
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Membership</CardTitle>
            <CardDescription>Trainer and ownership</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y">
              <Field label="Trainer" value={member.trainer?.name || member.trainer_name} />
              <Field label="Client rep" value={member.rep?.name} />
              <Field
                label="Referred by"
                value={
                  member.referrer
                    ? `${member.referrer.name} (${member.referrer.code})`
                    : member.referral_name
                }
              />
              <Field label="Source" value={member.source_promo} />
              <Field label="Membership ends" value={member.membership_end ? formatDate(member.membership_end) : null} />
            </dl>
            {member.notes && (
              <p className="mt-4 rounded-lg bg-muted p-3 text-sm text-muted-foreground">{member.notes}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Emergency contact</CardTitle>
            <CardDescription>Who to call first</CardDescription>
          </CardHeader>
          <CardContent>
            {member.emergency ? (
              <dl className="divide-y">
                <Field label="Name" value={member.emergency.name} />
                <Field label="Phone" value={member.emergency.phone} />
                <Field label="Email" value={member.emergency.email} />
                <Field label="Relationship" value={member.emergency.relationship} />
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">No emergency contact on file.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <TrainerContentCard memberId={member.id} initialData={trainerContent} />

      {lookups && settings ? (
        <BillingPanel
          member={member}
          subscriptions={subscriptions}
          payments={memberPayments}
          lookups={lookups}
          settings={settings}
          enquiryId={enquiryId}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Subscriptions</CardTitle>
            <CardDescription>Plans sold to this member</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Plan</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="h-16 text-center text-sm text-muted-foreground">
                      No subscriptions yet.
                    </TableCell>
                  </TableRow>
                )}
                {subscriptions.map((subscription) => (
                  <TableRow key={subscription.id}>
                    <TableCell className="font-medium">{subscription.plan_name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(subscription.start_date)} – {formatDate(subscription.end_date)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(subscription.total_amount_paise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(subscription.paid_paise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(subscription.balance_paise)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={subscription.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <MemberAttendanceCard memberId={member.id} initial={attendance} />
        <MedicalCard memberId={member.id} initial={medical} />
        <DocumentsCard memberId={member.id} rows={documents.rows} />
      </div>
    </div>
  );
}
