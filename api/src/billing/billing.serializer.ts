import { isoDate } from "../common/dates.js";
import type {
  Branch,
  ComboItem,
  ComboOffer,
  Coupon,
  MembershipPlan,
  Payment,
  PlanTrainer,
  Service,
  WriteOff
} from "../generated/prisma/client.js";

type PlanWithRelations = MembershipPlan & {
  trainers: Array<Pick<PlanTrainer, "userId">>;
  _count?: { subscriptions: number };
};

export function serializePlan(plan: PlanWithRelations) {
  return {
    id: plan.id,
    branch_id: plan.branchId,
    name: plan.name,
    description: plan.description,
    category: plan.category,
    categories_json: plan.categoriesJson,
    categories: Array.isArray(plan.categoriesJson) ? plan.categoriesJson : [],
    show_in_app: plan.showInApp,
    restrict_buy: plan.restrictBuy,
    allow_class_booking: plan.allowClassBooking,
    disable_msgs: plan.disableMsgs,
    tenure_value: plan.tenureValue,
    tenure_unit: plan.tenureUnit,
    is_one_time: plan.isOneTime,
    freeze_days: plan.freezeDays,
    weekly_class_limit: plan.weeklyClassLimit,
    is_free_trial: plan.isFreeTrial,
    price_paise: plan.pricePaise,
    discount_price_paise: plan.discountPricePaise,
    total_price_paise: plan.totalPricePaise,
    sequence: plan.sequence,
    image: plan.image,
    appointment_type: plan.appointmentType,
    terms: plan.terms,
    active: plan.active,
    created_at: plan.createdAt.toISOString(),
    gateway_plan_id: plan.gatewayPlanId,
    trainer_ids: plan.trainers.map((trainer) => trainer.userId),
    subscriber_count: plan._count?.subscriptions ?? 0
  };
}

export function serializeService(service: Service) {
  return {
    id: service.id,
    branch_id: service.branchId,
    name: service.name,
    category: service.category,
    active: service.active,
    created_at: service.createdAt.toISOString()
  };
}

export function serializeCoupon(coupon: Coupon) {
  return {
    id: coupon.id,
    branch_id: coupon.branchId,
    code: coupon.code,
    name: coupon.name,
    type: coupon.type,
    value: coupon.value,
    valid_from: coupon.validFrom ? isoDate(coupon.validFrom) : null,
    valid_to: coupon.validTo ? isoDate(coupon.validTo) : null,
    min_amount_paise: coupon.minAmountPaise,
    usage_limit: coupon.usageLimit,
    used_count: coupon.usedCount,
    active: coupon.active,
    created_at: coupon.createdAt.toISOString()
  };
}

type ComboWithItems = ComboOffer & {
  items: Array<ComboItem & { plan: { id: number; name: string } }>;
};

export function serializeCombo(combo: ComboWithItems) {
  return {
    id: combo.id,
    branch_id: combo.branchId,
    name: combo.name,
    price_paise: combo.pricePaise,
    valid_from: combo.validFrom ? isoDate(combo.validFrom) : null,
    valid_to: combo.validTo ? isoDate(combo.validTo) : null,
    active: combo.active,
    created_at: combo.createdAt.toISOString(),
    plan_ids: combo.items.map((item) => item.planId),
    plan_names: combo.items.map((item) => item.plan.name).join(", ")
  };
}

export function serializePayment(payment: Payment) {
  return {
    id: payment.id,
    branch_id: payment.branchId,
    receipt_no: payment.receiptNo,
    invoice_no: payment.invoiceNo,
    client_id: payment.clientId,
    subscription_id: payment.subscriptionId,
    amount_paise: payment.amountPaise,
    total_paise: payment.totalPaise,
    discount_paise: payment.discountPaise,
    cgst_paise: payment.cgstPaise,
    sgst_paise: payment.sgstPaise,
    mode: payment.mode,
    status: payment.status,
    paid_at: isoDate(payment.paidAt),
    next_due_date: payment.nextDueDate ? isoDate(payment.nextDueDate) : null,
    notes: payment.notes,
    created_by: payment.createdBy,
    created_at: payment.createdAt.toISOString(),
    gateway_payment_id: payment.gatewayPaymentId,
    gateway_order_id: payment.gatewayOrderId,
    gateway_subscription_id: payment.gatewaySubscriptionId,
    gateway_status: payment.gatewayStatus,
    gateway_fee_paise: payment.gatewayFeePaise
  };
}

export function serializeWriteOff(writeOff: WriteOff) {
  return {
    id: writeOff.id,
    branch_id: writeOff.branchId,
    client_id: writeOff.clientId,
    subscription_id: writeOff.subscriptionId,
    amount_paise: writeOff.amountPaise,
    reason: writeOff.reason,
    date: isoDate(writeOff.date),
    created_by: writeOff.createdBy,
    created_at: writeOff.createdAt.toISOString()
  };
}

export function serializeBranch(branch: Branch) {
  const settings =
    branch.settingsJson && typeof branch.settingsJson === "object" && !Array.isArray(branch.settingsJson)
      ? (branch.settingsJson as Record<string, unknown>)
      : {};
  return {
    id: branch.id,
    name: branch.name,
    code: branch.code,
    address1: branch.address1,
    address2: branch.address2,
    city: branch.city,
    state: branch.state,
    country: branch.country,
    pincode: branch.pincode,
    phone: branch.phone,
    email: branch.email,
    logo: branch.logo,
    currency: branch.currency,
    timezone: branch.timezone,
    gst_no: typeof settings.gst_no === "string" ? settings.gst_no : null
  };
}
