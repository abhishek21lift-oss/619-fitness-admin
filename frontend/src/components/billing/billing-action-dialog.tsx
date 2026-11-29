"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  ArrowUpDown,
  Ban,
  CalendarPlus,
  CreditCard,
  Plus,
  RefreshCw,
  Repeat,
  Snowflake
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { StatusBadge } from "@/components/members/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyInput } from "@/components/ui/money-input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { AutopayDialog, CollectOnlineDialog } from "@/components/billing/online-payment-dialogs";
import { apiGet, apiSend } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/format";
import type {
  BillingSettings,
  LookupsResponse,
  Member,
  MembersResponse,
  PaymentRow,
  Subscription
} from "@/lib/types";

type Mode = "sale" | "payment" | "renew" | "freeze" | "extend" | "cancel" | "transfer" | "change-plan";

type FormState = {
  subscriptionId?: string;
  planId?: string;
  trainerId?: string;
  newPlanId?: string;
  toClientId?: string;
  startDate?: string;
  endDate?: string;
  fromDate?: string;
  toDate?: string;
  paidAt?: string;
  mode?: string;
  type?: "upgrade" | "downgrade";
  couponCode?: string;
  notes?: string;
  reason?: string;
  days?: string;
  selling?: number;
  discount?: number;
  cgst?: number;
  sgst?: number;
  received?: number;
  amount?: number;
  fee?: number;
  refund?: number;
};

const paymentModes = [
  "Cash",
  "UPI",
  "Card",
  "Online",
  "Cheque",
  "NEFT",
  "RazorPay",
  "Google Pay",
  "PhonePe"
];

const titles: Record<Mode, string> = {
  sale: "Sell a plan",
  payment: "Record payment",
  renew: "Renew membership",
  freeze: "Freeze membership",
  extend: "Extend membership",
  cancel: "Cancel membership",
  transfer: "Transfer membership",
  "change-plan": "Change plan"
};

const descriptions: Record<Mode, string> = {
  sale: "Sell a membership plan and record the first receipt.",
  payment: "Collect the outstanding balance for a subscription.",
  renew: "Create the next subscription after the current one ends.",
  freeze: "Pause the membership and move the end date by the freeze days.",
  extend: "Add days to the membership end date.",
  cancel: "Cancel the subscription. Refunds are recorded on the event.",
  transfer: "Move the subscription to another member.",
  "change-plan": "Upgrade or downgrade the plan and adjust the bill."
};

const successMessages: Record<Mode, string> = {
  sale: "Plan sold and receipt created",
  payment: "Payment recorded",
  renew: "Membership renewed",
  freeze: "Membership frozen",
  extend: "Membership extended",
  cancel: "Membership cancelled",
  transfer: "Membership transferred",
  "change-plan": "Plan changed"
};

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function num(value: string | undefined, message: string) {
  const parsed = Number(value);
  if (!parsed) throw new Error(message);
  return parsed;
}

function Field({
  label,
  htmlFor,
  children
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

export function BillingPanel({
  member,
  subscriptions,
  payments,
  lookups,
  settings,
  enquiryId
}: {
  member: Member;
  subscriptions: Subscription[];
  payments: PaymentRow[];
  lookups: LookupsResponse;
  settings: BillingSettings | null;
  enquiryId?: number;
}) {
  const { user, csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode | null>(null);
  const [online, setOnline] = useState<"collect" | "autopay" | null>(null);
  const [form, setForm] = useState<FormState>({});
  const openedEnquiry = useRef(false);
  useEffect(() => {
    if (!enquiryId || openedEnquiry.current || !settings) return;
    if (!["owner", "manager", "front_desk"].includes(user.role)) return;
    openedEnquiry.current = true;
    open("sale");
    // shortcut: opens once per mount; revisit if the profile gains client-side enquiry switching
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enquiryId]);

  const transferMembers = useQuery({
    queryKey: ["members", "transfer"],
    queryFn: () => apiGet<MembersResponse>("/members?limit=200"),
    enabled: mode === "transfer"
  });

  const mutation = useMutation({
    mutationFn: ({ next, state }: { next: Mode; state: FormState }) =>
      submit(next, state),
    onSuccess: (_result, variables) => {
      toast.success(successMessages[variables.next]);
      if (variables.next === "sale" && enquiryId) {
        router.replace(`/members/${member.id}`);
      }
      setMode(null);
      queryClient.invalidateQueries({ queryKey: ["member", member.id] });
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      router.refresh();
    }
  });

  if (
    !settings ||
    (user.role !== "owner" && user.role !== "manager" && user.role !== "front_desk")
  ) {
    return null;
  }

  const billing = settings;

  function update(patch: Partial<FormState>) {
    setForm((previous) => ({ ...previous, ...patch }));
  }

  function open(next: Mode) {
    const today = todayISO();
    const active =
      subscriptions.find((row) => row.status === "active" || row.status === "frozen") ??
      subscriptions[0];
    const activePlan = lookups.plans.find((plan) => plan.id === active?.plan_id);
    const defaultSelling = activePlan
      ? activePlan.discount_price_paise || activePlan.price_paise || 0
      : 0;
    const defaultCgst = Math.round((defaultSelling * billing.cgst_rate) / 100);
    const defaultSgst = Math.round((defaultSelling * billing.sgst_rate) / 100);

    let patch: FormState = {};
    if (next === "sale") {
      if (!lookups.plans.length) {
        toast.error("Create a membership plan first.");
        return;
      }
      patch = saleDefaults(lookups.plans[0].id);
    } else if (next === "payment") {
      const payable =
        subscriptions.find((row) => row.status !== "cancelled" && row.balance_paise > 0) ?? active;
      patch = {
        subscriptionId: payable ? String(payable.id) : "",
        amount: payable?.balance_paise ?? 0,
        mode: "Cash",
        paidAt: today
      };
    } else if (next === "renew") {
      patch = {
        subscriptionId: active ? String(active.id) : "",
        startDate: active ? addDays(active.end_date, 1) : today,
        received: defaultSelling + defaultCgst + defaultSgst,
        mode: "Cash",
        notes: ""
      };
    } else if (next === "freeze") {
      const freezable = subscriptions.find((row) => row.status === "active") ?? active;
      patch = {
        subscriptionId: freezable ? String(freezable.id) : "",
        fromDate: today,
        toDate: addDays(today, 6),
        fee: 0,
        reason: ""
      };
    } else if (next === "extend") {
      patch = {
        subscriptionId: active ? String(active.id) : "",
        days: "10",
        amount: 0,
        fee: 0,
        reason: ""
      };
    } else if (next === "cancel") {
      patch = {
        subscriptionId: active ? String(active.id) : "",
        fromDate: today,
        refund: 0,
        fee: 0,
        reason: ""
      };
    } else if (next === "transfer") {
      patch = {
        subscriptionId: active ? String(active.id) : "",
        toClientId: "",
        amount: 0,
        fee: 0,
        reason: ""
      };
    } else {
      const nextPlan = lookups.plans.find((plan) => plan.id !== active?.plan_id);
      patch = {
        subscriptionId: active ? String(active.id) : "",
        newPlanId: nextPlan ? String(nextPlan.id) : "",
        type: "upgrade",
        amount: 0,
        fee: 0,
        endDate: active?.end_date ?? today,
        reason: ""
      };
    }

    mutation.reset();
    setForm(patch);
    setMode(next);
  }

  function saleDefaults(planId: number): FormState {
    const plan = lookups.plans.find((row) => row.id === planId);
    const selling = plan ? plan.discount_price_paise || plan.price_paise || 0 : 0;
    const cgst = Math.round((selling * billing.cgst_rate) / 100);
    const sgst = Math.round((selling * billing.sgst_rate) / 100);
    return {
      planId: String(planId),
      trainerId: member.assigned_trainer_id ? String(member.assigned_trainer_id) : "",
      startDate: todayISO(),
      selling,
      discount: 0,
      cgst,
      sgst,
      received: selling + cgst + sgst,
      mode: "Cash",
      couponCode: "",
      notes: ""
    };
  }

  function selectPlan(planId: string) {
    const plan = lookups.plans.find((row) => row.id === Number(planId));
    if (!plan) {
      update({ planId });
      return;
    }
    const selling = plan.discount_price_paise || plan.price_paise || 0;
    const cgst = Math.round((selling * billing.cgst_rate) / 100);
    const sgst = Math.round((selling * billing.sgst_rate) / 100);
    update({
      planId,
      selling,
      cgst,
      sgst,
      received: selling + cgst + sgst - (form.discount ?? 0)
    });
  }

  async function submit(next: Mode, state: FormState) {
    switch (next) {
      case "sale": {
        const plan = lookups.plans.find((row) => row.id === Number(state.planId));
        return apiSend("/subscriptions", {
          csrfToken,
          body: {
            clientId: member.id,
            ...(enquiryId ? { enquiryId } : {}),
            planId: num(state.planId, "Choose a plan."),
            trainerId: state.trainerId ? Number(state.trainerId) : null,
            startDate: state.startDate || undefined,
            basePricePaise: plan?.price_paise ?? 0,
            sellingPricePaise: state.selling ?? 0,
            discountPaise: state.discount ?? 0,
            couponCode: state.couponCode?.trim() || undefined,
            cgstPaise: state.cgst ?? 0,
            sgstPaise: state.sgst ?? 0,
            receivedAmountPaise: state.received ?? 0,
            paymentMode: state.mode || "Cash",
            notes: state.notes || null
          }
        });
      }
      case "payment":
        return apiSend(`/subscriptions/${num(state.subscriptionId, "Choose a subscription.")}/payments`, {
          csrfToken,
          body: {
            amountPaise: state.amount ?? 0,
            mode: state.mode || "Cash",
            paidAt: state.paidAt || undefined,
            notes: state.notes || null
          }
        });
      case "renew":
        return apiSend(`/subscriptions/${num(state.subscriptionId, "Choose a subscription.")}/renew`, {
          csrfToken,
          body: {
            startDate: state.startDate || undefined,
            receivedAmountPaise: state.received ?? 0,
            paymentMode: state.mode || "Cash",
            notes: state.notes || null
          }
        });
      case "freeze":
        return apiSend(`/subscriptions/${num(state.subscriptionId, "Choose a subscription.")}/freeze`, {
          csrfToken,
          body: {
            fromDate: state.fromDate,
            toDate: state.toDate,
            feePaise: state.fee ?? 0,
            reason: state.reason || null
          }
        });
      case "extend":
        return apiSend(`/subscriptions/${num(state.subscriptionId, "Choose a subscription.")}/extend`, {
          csrfToken,
          body: {
            days: num(state.days, "Enter the extension days."),
            amountPaise: state.amount ?? 0,
            feePaise: state.fee ?? 0,
            reason: state.reason || null
          }
        });
      case "cancel":
        return apiSend(`/subscriptions/${num(state.subscriptionId, "Choose a subscription.")}/cancel`, {
          csrfToken,
          body: {
            fromDate: state.fromDate || undefined,
            refundPaise: state.refund ?? 0,
            feePaise: state.fee ?? 0,
            reason: state.reason || null
          }
        });
      case "transfer":
        return apiSend(`/subscriptions/${num(state.subscriptionId, "Choose a subscription.")}/transfer`, {
          csrfToken,
          body: {
            toClientId: num(state.toClientId, "Choose a member."),
            amountPaise: state.amount ?? 0,
            feePaise: state.fee ?? 0,
            reason: state.reason || null
          }
        });
      case "change-plan":
        return apiSend(
          `/subscriptions/${num(state.subscriptionId, "Choose a subscription.")}/change-plan`,
          {
            csrfToken,
            body: {
              newPlanId: num(state.newPlanId, "Choose a plan."),
              type: state.type ?? "upgrade",
              amountPaise: state.amount ?? 0,
              feePaise: state.fee ?? 0,
              endDate: state.endDate || undefined,
              reason: state.reason || null
            }
          }
        );
    }
  }

  const canRenew = subscriptions.length > 0;
  const canPay = subscriptions.some((row) => row.status !== "cancelled" && row.balance_paise > 0);
  const canFreeze = subscriptions.some((row) => row.status === "active");

  const actions: Array<{ mode: Mode; label: string; icon: React.ComponentType<{ className?: string }>; disabled?: boolean }> = [
    { mode: "sale", label: "Sell plan", icon: Plus },
    { mode: "renew", label: "Renew", icon: RefreshCw, disabled: !canRenew },
    { mode: "payment", label: "Add payment", icon: CreditCard, disabled: !canPay },
    { mode: "freeze", label: "Freeze", icon: Snowflake, disabled: !canFreeze },
    { mode: "extend", label: "Extend", icon: CalendarPlus, disabled: !canRenew },
    { mode: "change-plan", label: "Change plan", icon: ArrowUpDown, disabled: !canRenew },
    { mode: "cancel", label: "Cancel", icon: Ban, disabled: !canRenew },
    { mode: "transfer", label: "Transfer", icon: ArrowRightLeft, disabled: !canRenew }
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Billing</CardTitle>
        <CardDescription>Plans, receipts and balance for this member.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.mode}
                variant="outline"
                size="sm"
                disabled={action.disabled}
                onClick={() => open(action.mode)}
              >
                <Icon />
                {action.label}
              </Button>
            );
          })}
          <Button
            variant="outline"
            size="sm"
            disabled={!canPay && !canRenew}
            onClick={() => setOnline("collect")}
          >
            <CreditCard />
            Collect online
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!canRenew}
            onClick={() => setOnline("autopay")}
          >
            <Repeat />
            Set up autopay
          </Button>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Plan</TableHead>
              <TableHead>Period</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Receipts</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {subscriptions.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="h-16 text-center text-sm text-muted-foreground">
                  No subscriptions yet.
                </TableCell>
              </TableRow>
            )}
            {subscriptions.map((subscription) => {
              const receipts = payments.filter(
                (payment) =>
                  payment.subscription_id === subscription.id && payment.status !== "cancelled"
              );
              return (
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
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {receipts.length === 0 && <span className="text-muted-foreground">—</span>}
                      {receipts.map((payment) => (
                        <Link
                          key={payment.id}
                          href={`/billing/receipts/${payment.id}`}
                          className="font-mono text-xs underline-offset-4 hover:underline"
                        >
                          {payment.receipt_no}
                        </Link>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={mode !== null} onOpenChange={(open) => !open && setMode(null)}>
        <DialogContent className="max-w-2xl">
          {mode && (
            <>
              <DialogHeader>
                <DialogTitle>{titles[mode]}</DialogTitle>
                <DialogDescription>{descriptions[mode]}</DialogDescription>
              </DialogHeader>

              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (
                    mode === "cancel" &&
                    !window.confirm("Cancel this subscription? This cannot be undone.")
                  ) {
                    return;
                  }
                  mutation.mutate({ next: mode, state: form });
                }}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  {mode === "sale" && (
                    <>
                      <Field label="Plan" htmlFor="planId">
                        <select
                          id="planId"
                          required
                          className={selectClass}
                          value={form.planId ?? ""}
                          onChange={(event) => selectPlan(event.target.value)}
                        >
                          <option value="">Choose a plan</option>
                          {lookups.plans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                              {plan.name} · {formatINR(plan.discount_price_paise || plan.price_paise || 0)}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Trainer" htmlFor="trainerId">
                        <select
                          id="trainerId"
                          className={selectClass}
                          value={form.trainerId ?? ""}
                          onChange={(event) => update({ trainerId: event.target.value })}
                        >
                          <option value="">No trainer</option>
                          {lookups.trainers.map((trainer) => (
                            <option key={trainer.id} value={trainer.id}>
                              {trainer.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Start date" htmlFor="startDate">
                        <Input
                          id="startDate"
                          type="date"
                          required
                          value={form.startDate ?? ""}
                          onChange={(event) => update({ startDate: event.target.value })}
                        />
                      </Field>
                      <Field label="Selling price" htmlFor="selling">
                        <MoneyInput
                          id="selling"
                          value={form.selling ?? 0}
                          onChange={(selling) => update({ selling })}
                        />
                      </Field>
                      <Field label="Manual discount" htmlFor="discount">
                        <MoneyInput
                          id="discount"
                          value={form.discount ?? 0}
                          onChange={(discount) =>
                            update({
                              discount,
                              received:
                                (form.selling ?? 0) +
                                (form.cgst ?? 0) +
                                (form.sgst ?? 0) -
                                discount
                            })
                          }
                        />
                      </Field>
                      <Field label="Coupon code" htmlFor="couponCode">
                        <Input
                          id="couponCode"
                          placeholder="Optional"
                          value={form.couponCode ?? ""}
                          onChange={(event) => update({ couponCode: event.target.value })}
                        />
                      </Field>
                      <Field label="CGST" htmlFor="cgst">
                        <MoneyInput
                          id="cgst"
                          value={form.cgst ?? 0}
                          onChange={(cgst) => update({ cgst })}
                        />
                      </Field>
                      <Field label="SGST" htmlFor="sgst">
                        <MoneyInput
                          id="sgst"
                          value={form.sgst ?? 0}
                          onChange={(sgst) => update({ sgst })}
                        />
                      </Field>
                      <Field label="Received" htmlFor="received">
                        <MoneyInput
                          id="received"
                          value={form.received ?? 0}
                          onChange={(received) => update({ received })}
                        />
                      </Field>
                      <Field label="Payment mode" htmlFor="mode">
                        <select
                          id="mode"
                          className={selectClass}
                          value={form.mode ?? "Cash"}
                          onChange={(event) => update({ mode: event.target.value })}
                        >
                          {paymentModes.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </>
                  )}

                  {mode !== "sale" && (
                    <Field label="Subscription" htmlFor="subscriptionId">
                      <select
                        id="subscriptionId"
                        required
                        className={selectClass}
                        value={form.subscriptionId ?? ""}
                        onChange={(event) => update({ subscriptionId: event.target.value })}
                      >
                        <option value="">Choose a subscription</option>
                        {subscriptions.map((subscription) => (
                          <option key={subscription.id} value={subscription.id}>
                            {subscription.plan_name} · {formatDate(subscription.start_date)} –{" "}
                            {formatDate(subscription.end_date)} · {subscription.status}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}

                  {mode === "payment" && (
                    <>
                      <Field label="Amount" htmlFor="amount">
                        <MoneyInput
                          id="amount"
                          value={form.amount ?? 0}
                          onChange={(amount) => update({ amount })}
                        />
                      </Field>
                      <Field label="Mode" htmlFor="mode">
                        <select
                          id="mode"
                          className={selectClass}
                          value={form.mode ?? "Cash"}
                          onChange={(event) => update({ mode: event.target.value })}
                        >
                          {paymentModes.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Paid on" htmlFor="paidAt">
                        <Input
                          id="paidAt"
                          type="date"
                          value={form.paidAt ?? ""}
                          onChange={(event) => update({ paidAt: event.target.value })}
                        />
                      </Field>
                    </>
                  )}

                  {mode === "renew" && (
                    <>
                      <Field label="Start date" htmlFor="startDate">
                        <Input
                          id="startDate"
                          type="date"
                          value={form.startDate ?? ""}
                          onChange={(event) => update({ startDate: event.target.value })}
                        />
                      </Field>
                      <Field label="Received" htmlFor="received">
                        <MoneyInput
                          id="received"
                          value={form.received ?? 0}
                          onChange={(received) => update({ received })}
                        />
                      </Field>
                      <Field label="Payment mode" htmlFor="mode">
                        <select
                          id="mode"
                          className={selectClass}
                          value={form.mode ?? "Cash"}
                          onChange={(event) => update({ mode: event.target.value })}
                        >
                          {paymentModes.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </>
                  )}

                  {mode === "freeze" && (
                    <>
                      <Field label="From" htmlFor="fromDate">
                        <Input
                          id="fromDate"
                          type="date"
                          required
                          value={form.fromDate ?? ""}
                          onChange={(event) => update({ fromDate: event.target.value })}
                        />
                      </Field>
                      <Field label="To" htmlFor="toDate">
                        <Input
                          id="toDate"
                          type="date"
                          required
                          value={form.toDate ?? ""}
                          onChange={(event) => update({ toDate: event.target.value })}
                        />
                      </Field>
                      <Field label="Fee" htmlFor="fee">
                        <MoneyInput
                          id="fee"
                          value={form.fee ?? 0}
                          onChange={(fee) => update({ fee })}
                        />
                      </Field>
                    </>
                  )}

                  {mode === "extend" && (
                    <>
                      <Field label="Days" htmlFor="days">
                        <Input
                          id="days"
                          type="number"
                          min="1"
                          required
                          value={form.days ?? ""}
                          onChange={(event) => update({ days: event.target.value })}
                        />
                      </Field>
                      <Field label="Amount" htmlFor="amount">
                        <MoneyInput
                          id="amount"
                          value={form.amount ?? 0}
                          onChange={(amount) => update({ amount })}
                        />
                      </Field>
                      <Field label="Fee" htmlFor="fee">
                        <MoneyInput
                          id="fee"
                          value={form.fee ?? 0}
                          onChange={(fee) => update({ fee })}
                        />
                      </Field>
                    </>
                  )}

                  {mode === "cancel" && (
                    <>
                      <Field label="From date" htmlFor="fromDate">
                        <Input
                          id="fromDate"
                          type="date"
                          value={form.fromDate ?? ""}
                          onChange={(event) => update({ fromDate: event.target.value })}
                        />
                      </Field>
                      <Field label="Refund" htmlFor="refund">
                        <MoneyInput
                          id="refund"
                          value={form.refund ?? 0}
                          onChange={(refund) => update({ refund })}
                        />
                      </Field>
                      <Field label="Fee" htmlFor="fee">
                        <MoneyInput
                          id="fee"
                          value={form.fee ?? 0}
                          onChange={(fee) => update({ fee })}
                        />
                      </Field>
                    </>
                  )}

                  {mode === "transfer" && (
                    <>
                      <Field label="Transfer to" htmlFor="toClientId">
                        <select
                          id="toClientId"
                          required
                          className={selectClass}
                          value={form.toClientId ?? ""}
                          onChange={(event) => update({ toClientId: event.target.value })}
                        >
                          <option value="">Choose a member</option>
                          {(transferMembers.data?.rows ?? [])
                            .filter((row) => row.id !== member.id)
                            .map((row) => (
                              <option key={row.id} value={row.id}>
                                {[row.first_name, row.last_name].filter(Boolean).join(" ")} ·{" "}
                                {row.phone}
                              </option>
                            ))}
                        </select>
                      </Field>
                      <Field label="Amount" htmlFor="amount">
                        <MoneyInput
                          id="amount"
                          value={form.amount ?? 0}
                          onChange={(amount) => update({ amount })}
                        />
                      </Field>
                      <Field label="Fee" htmlFor="fee">
                        <MoneyInput
                          id="fee"
                          value={form.fee ?? 0}
                          onChange={(fee) => update({ fee })}
                        />
                      </Field>
                    </>
                  )}

                  {mode === "change-plan" && (
                    <>
                      <Field label="New plan" htmlFor="newPlanId">
                        <select
                          id="newPlanId"
                          required
                          className={selectClass}
                          value={form.newPlanId ?? ""}
                          onChange={(event) => update({ newPlanId: event.target.value })}
                        >
                          <option value="">Choose a plan</option>
                          {lookups.plans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                              {plan.name} · {formatINR(plan.discount_price_paise || plan.price_paise || 0)}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Type" htmlFor="type">
                        <select
                          id="type"
                          className={selectClass}
                          value={form.type ?? "upgrade"}
                          onChange={(event) =>
                            update({ type: event.target.value as "upgrade" | "downgrade" })
                          }
                        >
                          <option value="upgrade">Upgrade</option>
                          <option value="downgrade">Downgrade</option>
                        </select>
                      </Field>
                      <Field label="Difference amount" htmlFor="amount">
                        <MoneyInput
                          id="amount"
                          value={form.amount ?? 0}
                          onChange={(amount) => update({ amount })}
                        />
                      </Field>
                      <Field label="Fee" htmlFor="fee">
                        <MoneyInput
                          id="fee"
                          value={form.fee ?? 0}
                          onChange={(fee) => update({ fee })}
                        />
                      </Field>
                      <Field label="End date" htmlFor="endDate">
                        <Input
                          id="endDate"
                          type="date"
                          value={form.endDate ?? ""}
                          onChange={(event) => update({ endDate: event.target.value })}
                        />
                      </Field>
                    </>
                  )}

                  {(mode === "freeze" ||
                    mode === "extend" ||
                    mode === "cancel" ||
                    mode === "transfer" ||
                    mode === "change-plan") && (
                    <div className="sm:col-span-2">
                      <Field label="Reason" htmlFor="reason">
                        <Textarea
                          id="reason"
                          rows={2}
                          value={form.reason ?? ""}
                          onChange={(event) => update({ reason: event.target.value })}
                        />
                      </Field>
                    </div>
                  )}

                  {(mode === "sale" ||
                    mode === "payment" ||
                    mode === "renew") && (
                    <div className="sm:col-span-2">
                      <Field label="Notes" htmlFor="notes">
                        <Textarea
                          id="notes"
                          rows={2}
                          value={form.notes ?? ""}
                          onChange={(event) => update({ notes: event.target.value })}
                        />
                      </Field>
                    </div>
                  )}
                </div>

                {mutation.error && (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {mutation.error.message}
                  </p>
                )}

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setMode(null)}
                    disabled={mutation.isPending}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={mutation.isPending}>
                    {mutation.isPending ? "Saving…" : titles[mode]}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {online === "collect" && (
        <CollectOnlineDialog
          open
          onOpenChange={(next) => !next && setOnline(null)}
          member={member}
          subscriptions={subscriptions}
          plans={lookups.plans}
          settings={billing}
        />
      )}

      {online === "autopay" && (
        <AutopayDialog
          open
          onOpenChange={(next) => !next && setOnline(null)}
          member={member}
          plans={lookups.plans}
          settings={billing}
        />
      )}
    </Card>
  );
}
