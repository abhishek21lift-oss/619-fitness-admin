import { isoDate } from "../common/dates.js";
import type {
  ComboItem,
  ComboOffer,
  Coupon,
  MembershipPlan,
  PlanTrainer,
  Service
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
