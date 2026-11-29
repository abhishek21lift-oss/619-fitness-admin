import type { MembershipPlan, Prisma, Service } from "../generated/prisma/client.js";
import { isoDate } from "../common/dates.js";

export const clientBaseInclude = {
  assignedTrainer: { select: { id: true, name: true, phone: true } },
  clientRep: { select: { id: true, name: true } },
  referralClient: { select: { id: true, code: true, firstName: true, lastName: true } },
  emergencyContacts: { orderBy: { id: "desc" as const }, take: 1 }
} satisfies Prisma.ClientInclude;

export const clientListInclude = {
  ...clientBaseInclude,
  subscriptions: {
    orderBy: [{ endDate: "desc" as const }, { id: "desc" as const }],
    take: 1
  }
} satisfies Prisma.ClientInclude;

export const subscriptionInclude = {
  client: { select: { firstName: true, lastName: true, code: true, phone: true } },
  plan: {
    select: {
      name: true,
      tenureUnit: true,
      tenureValue: true,
      freezeDays: true,
      terms: true,
      isOneTime: true
    }
  },
  trainer: { select: { name: true } },
  coupon: { select: { code: true } },
  payments: { select: { amountPaise: true, status: true } },
  writeOffs: { select: { amountPaise: true } }
} satisfies Prisma.SubscriptionInclude;

export type ClientBase = Prisma.ClientGetPayload<{ include: typeof clientBaseInclude }>;
export type SubscriptionWithRelations = Prisma.SubscriptionGetPayload<{
  include: typeof subscriptionInclude;
}>;

type LatestSubscription = { endDate: Date; status: string } | null;

export function serializeClient(client: ClientBase, latest: LatestSubscription) {
  const emergency = client.emergencyContacts[0] ?? null;
  return {
    id: client.id,
    branch_id: client.branchId,
    code: client.code,
    first_name: client.firstName,
    last_name: client.lastName,
    email: client.email,
    phone: client.phone,
    alt_phone: client.altPhone,
    dob: client.dob ? isoDate(client.dob) : null,
    gender: client.gender,
    address1: client.address1,
    address2: client.address2,
    city: client.city,
    state: client.state,
    country: client.country,
    pincode: client.pincode,
    company: client.company,
    gst_no: client.gstNo,
    aadhaar: client.aadhaar,
    pan: client.pan,
    source_promo: client.sourcePromo,
    source_enquiry: client.sourceEnquiry,
    primary_tag: client.primaryTag,
    secondary_tag: client.secondaryTag,
    employment_status: client.employmentStatus,
    occupation: client.occupation,
    client_rep_id: client.clientRepId,
    assigned_trainer_id: client.assignedTrainerId,
    referral_type: client.referralType,
    referral_user_id: client.referralUserId,
    referral_client_id: client.referralClientId,
    referral_name: client.referralName,
    notes: client.notes,
    status: client.status,
    app_installed: client.appInstalled,
    photo: client.photo,
    created_at: client.createdAt.toISOString(),
    updated_at: client.updatedAt.toISOString(),
    trainer_name: client.assignedTrainer?.name ?? null,
    membership_end: latest ? isoDate(latest.endDate) : null,
    membership_status: latest?.status ?? null,
    trainer: client.assignedTrainer
      ? {
          id: client.assignedTrainer.id,
          name: client.assignedTrainer.name,
          phone: client.assignedTrainer.phone
        }
      : null,
    rep: client.clientRep ? { id: client.clientRep.id, name: client.clientRep.name } : null,
    referrer: client.referralClient
      ? {
          id: client.referralClient.id,
          code: client.referralClient.code,
          name: [client.referralClient.firstName, client.referralClient.lastName]
            .filter(Boolean)
            .join(" ")
        }
      : null,
    emergency: emergency
      ? {
          name: emergency.name,
          phone: emergency.phone,
          email: emergency.email,
          relationship: emergency.relationship
        }
      : null
  };
}

export function serializeSubscription(subscription: SubscriptionWithRelations) {
  const paid = subscription.payments
    .filter((payment) => payment.status !== "cancelled")
    .reduce((sum, payment) => sum + payment.amountPaise, 0);
  const writtenOff = subscription.writeOffs.reduce((sum, row) => sum + row.amountPaise, 0);
  return {
    id: subscription.id,
    branch_id: subscription.branchId,
    code: subscription.code,
    client_id: subscription.clientId,
    client_name: [subscription.client.firstName, subscription.client.lastName]
      .filter(Boolean)
      .join(" "),
    client_code: subscription.client.code,
    client_phone: subscription.client.phone,
    plan_id: subscription.planId,
    trainer_id: subscription.trainerId,
    start_date: isoDate(subscription.startDate),
    end_date: isoDate(subscription.endDate),
    base_price_paise: subscription.basePricePaise,
    selling_price_paise: subscription.sellingPricePaise,
    discount_paise: subscription.discountPaise,
    cgst_paise: subscription.cgstPaise,
    sgst_paise: subscription.sgstPaise,
    total_amount_paise: subscription.totalAmountPaise,
    status: subscription.status,
    payment_status: subscription.paymentStatus,
    sessions_total: subscription.sessionsTotal,
    sessions_used: subscription.sessionsUsed,
    freeze_days_used: subscription.freezeDaysUsed,
    coupon_id: subscription.couponId,
    coupon_discount_paise: subscription.couponDiscountPaise,
    previous_subscription_id: subscription.previousSubscriptionId,
    notes: subscription.notes,
    created_by: subscription.createdBy,
    created_at: subscription.createdAt.toISOString(),
    updated_at: subscription.updatedAt.toISOString(),
    plan_name: subscription.plan.name,
    tenure_unit: subscription.plan.tenureUnit,
    tenure_value: subscription.plan.tenureValue,
    trainer_name: subscription.trainer?.name ?? null,
    coupon_code: subscription.coupon?.code ?? null,
    paid_paise: paid,
    written_off_paise: writtenOff,
    balance_paise: Math.max(0, subscription.totalAmountPaise - paid - writtenOff)
  };
}

export function serializePlan(plan: MembershipPlan) {
  return {
    id: plan.id,
    branch_id: plan.branchId,
    name: plan.name,
    description: plan.description,
    category: plan.category,
    categories_json: plan.categoriesJson,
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
    gateway_plan_id: plan.gatewayPlanId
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

export const documentInclude = {
  uploadedByUser: { select: { name: true } }
} satisfies Prisma.DocumentInclude;

export type DocumentWithUser = Prisma.DocumentGetPayload<{ include: typeof documentInclude }>;

export function serializeDocument(document: DocumentWithUser) {
  return {
    id: document.id,
    client_id: document.clientId,
    name: document.name,
    path: document.path,
    storage_key: document.storageKey,
    uploaded_by: document.uploadedBy,
    uploaded_by_name: document.uploadedByUser?.name ?? null,
    created_at: document.createdAt.toISOString()
  };
}
