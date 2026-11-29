"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, Copy, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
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
import { apiGet, apiSend } from "@/lib/api";
import { formatINR } from "@/lib/format";
import type {
  BillingSettings,
  GatewayMandate,
  LookupPlan,
  MandatesResponse,
  Member,
  PaymentOrderCheckout,
  PaymentOrderStatus,
  Subscription
} from "@/lib/types";

type Phase = "quote" | "checkout" | "waiting";
type Purpose = "dues" | "renewal";

type RazorpayInstance = { open: () => void };
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let checkoutPromise: Promise<void> | null = null;

function loadCheckout(): Promise<void> {
  const browser = window as unknown as { Razorpay?: RazorpayConstructor };
  if (browser.Razorpay) return Promise.resolve();
  if (checkoutPromise) return checkoutPromise;
  checkoutPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CHECKOUT_SRC;
    script.async = true;
    const timer = window.setTimeout(() => {
      checkoutPromise = null;
      script.remove();
      reject(new Error("Razorpay Checkout took too long to load."));
    }, 10000);
    script.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      checkoutPromise = null;
      script.remove();
      reject(new Error("Razorpay Checkout could not be loaded."));
    };
    document.body.appendChild(script);
  });
  return checkoutPromise;
}

export function CollectOnlineDialog({
  open,
  onOpenChange,
  member,
  subscriptions,
  plans,
  settings
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: Member;
  subscriptions: Subscription[];
  plans: LookupPlan[];
  settings: BillingSettings;
}) {
  const { csrfToken } = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const payable = subscriptions.filter(
    (row) => row.status !== "cancelled" && row.balance_paise > 0
  );
  const [purpose, setPurpose] = useState<Purpose>(payable.length ? "dues" : "renewal");
  const [subscriptionId, setSubscriptionId] = useState(payable[0] ? String(payable[0].id) : "");
  const [planId, setPlanId] = useState(plans[0] ? String(plans[0].id) : "");
  const [startDate, setStartDate] = useState("");
  const [orderId, setOrderId] = useState<number | null>(null);
  const [checkout, setCheckout] = useState<PaymentOrderCheckout | null>(null);
  const [phase, setPhase] = useState<Phase>("quote");
  const [submitting, setSubmitting] = useState(false);
  const settled = useRef(false);

  const statusQuery = useQuery({
    queryKey: ["payment-order", orderId],
    queryFn: () => apiGet<PaymentOrderStatus>(`/payments/orders/${orderId}`),
    enabled: phase === "waiting" && orderId != null,
    refetchInterval: (query) => {
      const status = query.state.data?.order.status;
      return status === "paid" || status === "failed" ? false : 2000;
    }
  });

  useEffect(() => {
    const data = statusQuery.data;
    if (!open || settled.current || !data || data.order.status !== "paid") return;
    settled.current = true;
    toast.success(
      `Payment received${data.receipt_no ? ` · ${data.receipt_no}` : ""}.`
    );
    queryClient.invalidateQueries({ queryKey: ["member", member.id] });
    queryClient.invalidateQueries({ queryKey: ["members"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
    queryClient.invalidateQueries({ queryKey: ["payments"] });
    router.refresh();
    onOpenChange(false);
  }, [statusQuery.data, open, member.id, onOpenChange, queryClient, router]);

  const gatewayFailed = statusQuery.data?.order.status === "failed";
  const failedReason =
    statusQuery.data?.order.failure_reason ?? "The payment did not go through.";

  const selectedSubscription = payable.find((row) => String(row.id) === subscriptionId);
  const selectedPlan = plans.find((row) => String(row.id) === planId);
  const sellingPaise = selectedPlan
    ? selectedPlan.discount_price_paise || selectedPlan.price_paise || 0
    : 0;
  const cgstPaise = Math.round((sellingPaise * settings.cgst_rate) / 100);
  const sgstPaise = Math.round((sellingPaise * settings.sgst_rate) / 100);
  const previewPaise =
    purpose === "dues" ? selectedSubscription?.balance_paise ?? 0 : sellingPaise + cgstPaise + sgstPaise;
  const canDues = payable.length > 0;
  const canRenew = plans.length > 0;
  const canSubmit =
    !submitting &&
    (purpose === "dues" ? Boolean(selectedSubscription) : Boolean(selectedPlan));

  async function startCheckout() {
    setSubmitting(true);
    settled.current = false;
    try {
      const created = await apiSend<PaymentOrderCheckout>("/payments/orders", {
        csrfToken,
        body: {
          clientId: member.id,
          purpose,
          ...(purpose === "dues"
            ? { subscriptionId: Number(subscriptionId) }
            : { planId: Number(planId), startDate: startDate || undefined })
        }
      });
      setCheckout(created);
      setOrderId(created.order.id);
      setPhase("checkout");
      if (!created.checkout.mock) await openRazorpay(created);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The payment could not be started.");
    } finally {
      setSubmitting(false);
    }
  }

  async function openRazorpay(created: PaymentOrderCheckout) {
    try {
      await loadCheckout();
      const Razorpay = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!Razorpay) throw new Error("Razorpay Checkout is unavailable.");
      const instance = new Razorpay({
        key: created.checkout.key_id,
        amount: created.order.amount_paise,
        currency: "INR",
        order_id: created.order.gateway_order_id,
        name: created.checkout.name,
        prefill: created.checkout.prefill,
        handler: () => setPhase("waiting"),
        modal: { ondismiss: () => setPhase("waiting") }
      });
      instance.open();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Checkout could not be opened.");
    }
  }

  async function mockPay(outcome: "captured" | "failed") {
    if (orderId == null) return;
    setSubmitting(true);
    settled.current = false;
    try {
      await apiSend(`/payments/orders/${orderId}/mock-pay`, {
        csrfToken,
        body: { outcome }
      });
      setPhase("waiting");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The test payment failed.");
    } finally {
      setSubmitting(false);
    }
  }

  function retry() {
    settled.current = false;
    setPhase("quote");
    setOrderId(null);
    setCheckout(null);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onOpenChange(false)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Collect online</DialogTitle>
          <DialogDescription>
            Take a Razorpay payment for {member.first_name}&apos;s dues or next plan.
          </DialogDescription>
        </DialogHeader>

        {phase === "quote" && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={purpose === "dues" ? "default" : "outline"}
                disabled={!canDues}
                onClick={() => setPurpose("dues")}
              >
                Dues
              </Button>
              <Button
                type="button"
                size="sm"
                variant={purpose === "renewal" ? "default" : "outline"}
                disabled={!canRenew}
                onClick={() => setPurpose("renewal")}
              >
                Renewal
              </Button>
            </div>

            {purpose === "dues" ? (
              <div className="space-y-2">
                <Label htmlFor="online-subscription">Subscription</Label>
                <select
                  id="online-subscription"
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={subscriptionId}
                  onChange={(event) => setSubscriptionId(event.target.value)}
                >
                  {payable.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.plan_name} · balance {formatINR(row.balance_paise)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="online-plan">Plan</Label>
                  <select
                    id="online-plan"
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={planId}
                    onChange={(event) => setPlanId(event.target.value)}
                  >
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} ·{" "}
                        {formatINR(plan.discount_price_paise || plan.price_paise || 0)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="online-start">Start date</Label>
                  <Input
                    id="online-start"
                    type="date"
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Leave blank to start after the current plan ends.
                  </p>
                </div>
              </>
            )}

            <div className="space-y-1 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              {purpose === "renewal" && (
                <>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Plan</span>
                    <span className="tabular-nums">{formatINR(sellingPaise)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      CGST ({settings.cgst_rate}%)
                    </span>
                    <span className="tabular-nums">{formatINR(cgstPaise)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      SGST ({settings.sgst_rate}%)
                    </span>
                    <span className="tabular-nums">{formatINR(sgstPaise)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between font-medium">
                <span>Total</span>
                <span className="tabular-nums">{formatINR(previewPaise)}</span>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={!canSubmit} onClick={startCheckout}>
                <CreditCard />
                {submitting ? "Starting…" : "Open checkout"}
              </Button>
            </DialogFooter>
          </div>
        )}

        {phase === "checkout" && checkout && (
          <div className="space-y-4">
            {checkout.checkout.mock ? (
              <div className="space-y-3 rounded-lg border border-dashed p-4">
                <p className="text-sm font-medium">Test mode</p>
                <p className="text-sm text-muted-foreground">
                  No Razorpay keys are configured. Simulate the gateway result for{" "}
                  {formatINR(checkout.order.amount_paise)}.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => mockPay("captured")}
                  >
                    Simulate successful payment
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => mockPay("failed")}
                  >
                    Simulate failure
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Complete the payment in the Razorpay window, then wait for the
                  confirmation.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => checkout && openRazorpay(checkout)}
                >
                  Reopen Razorpay
                </Button>
                <Button type="button" variant="outline" onClick={() => setPhase("waiting")}>
                  I have paid
                </Button>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </DialogFooter>
          </div>
        )}

        {phase === "waiting" && !gatewayFailed && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Waiting for the gateway confirmation. This page updates automatically.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={statusQuery.isFetching}
                onClick={() => statusQuery.refetch()}
              >
                <RefreshCw className={statusQuery.isFetching ? "animate-spin" : undefined} />
                Refresh status
              </Button>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </DialogFooter>
          </div>
        )}

        {gatewayFailed && (
          <div className="space-y-4">
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {failedReason}
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button type="button" onClick={retry}>
                Try again
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function AutopayDialog({
  open,
  onOpenChange,
  member,
  plans,
  settings
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: Member;
  plans: LookupPlan[];
  settings: BillingSettings;
}) {
  const { csrfToken } = useSession();
  const queryClient = useQueryClient();
  const [planId, setPlanId] = useState(plans[0] ? String(plans[0].id) : "");
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<{
    mandate: GatewayMandate;
    provider: string;
    mock: boolean;
  } | null>(null);

  const mandatesQuery = useQuery({
    queryKey: ["mandates", member.id],
    queryFn: () => apiGet<MandatesResponse>(`/payments/mandates?clientId=${member.id}`),
    enabled: open
  });

  const selectedPlan = plans.find((row) => String(row.id) === planId);
  const sellingPaise = selectedPlan
    ? selectedPlan.discount_price_paise || selectedPlan.price_paise || 0
    : 0;
  const cgstPaise = Math.round((sellingPaise * settings.cgst_rate) / 100);
  const sgstPaise = Math.round((sellingPaise * settings.sgst_rate) / 100);
  const totalPaise = sellingPaise + cgstPaise + sgstPaise;

  async function copyLink(url: string | null) {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Authorization link copied.");
    } catch {
      toast.error("Could not copy the link.");
    }
  }

  async function setup() {
    if (!selectedPlan) return;
    setSubmitting(true);
    try {
      const result = await apiSend<{
        mandate: GatewayMandate;
        provider: string;
        mock: boolean;
      }>("/payments/mandates", {
        csrfToken,
        body: { clientId: member.id, planId: Number(planId) }
      });
      setCreated(result);
      await queryClient.invalidateQueries({ queryKey: ["mandates", member.id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Autopay could not be set up.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onOpenChange(false)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Set up autopay</DialogTitle>
          <DialogDescription>
            Create a UPI Autopay mandate for {member.first_name}&apos;s plan.
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="space-y-4">
            <div className="space-y-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount per debit</span>
                <span className="tabular-nums">{formatINR(created.mandate.amount_paise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <span>{created.mandate.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Starts</span>
                <span>{created.mandate.current_start}</span>
              </div>
              {created.mock && (
                <p className="pt-1 text-xs text-muted-foreground">
                  Test mode · {created.provider}
                </p>
              )}
            </div>
            {created.mandate.short_url ? (
              <div className="space-y-2">
                <p className="break-all rounded-lg border px-3 py-2 text-xs">
                  {created.mandate.short_url}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => copyLink(created.mandate.short_url)}
                >
                  <Copy />
                  Copy authorization link
                </Button>
                <p className="text-xs text-muted-foreground">
                  Share this link with the member to authorize UPI Autopay.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                The gateway did not return an authorization link.
              </p>
            )}
            <DialogFooter>
              <Button type="button" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="autopay-plan">Plan</Label>
              <select
                id="autopay-plan"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={planId}
                onChange={(event) => setPlanId(event.target.value)}
              >
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} · {formatINR(plan.discount_price_paise || plan.price_paise || 0)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Plan</span>
                <span className="tabular-nums">{formatINR(sellingPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">CGST ({settings.cgst_rate}%)</span>
                <span className="tabular-nums">{formatINR(cgstPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">SGST ({settings.sgst_rate}%)</span>
                <span className="tabular-nums">{formatINR(sgstPaise)}</span>
              </div>
              <div className="flex justify-between font-medium">
                <span>Per debit</span>
                <span className="tabular-nums">{formatINR(totalPaise)}</span>
              </div>
            </div>

            <p className="text-sm text-muted-foreground">
              The first debit happens after the current plan ends. UPI Autopay needs a plan
              of at least 7 days.
            </p>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={!selectedPlan || submitting} onClick={setup}>
                {submitting ? "Setting up…" : "Set up autopay"}
              </Button>
            </DialogFooter>
          </div>
        )}

        <div className="space-y-2 border-t pt-4">
          <p className="text-sm font-medium">Existing mandates</p>
          {mandatesQuery.isLoading && (
            <p className="text-sm text-muted-foreground">Loading…</p>
          )}
          {mandatesQuery.data && mandatesQuery.data.rows.length === 0 && (
            <p className="text-sm text-muted-foreground">No mandates yet.</p>
          )}
          {mandatesQuery.data && mandatesQuery.data.rows.length > 0 && (
            <div className="space-y-2">
              {mandatesQuery.data.rows.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                >
                  <span>Plan #{row.plan_id}</span>
                  <span className="tabular-nums">{formatINR(row.amount_paise)}</span>
                  <span>{row.status}</span>
                  {row.short_url ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => copyLink(row.short_url)}
                    >
                      <Copy />
                      Copy link
                    </Button>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
