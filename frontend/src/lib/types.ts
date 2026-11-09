export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  branch_id: number;
}

export interface Branch {
  id: number;
  name: string;
  code: string;
  city?: string | null;
  state?: string | null;
  address1?: string | null;
  address2?: string | null;
  pincode?: string | null;
  phone?: string | null;
  email?: string | null;
  gst_no?: string | null;
}

export interface MeResponse {
  user: User | null;
  branch: Branch;
  csrfToken: string;
}

export interface Member {
  id: number;
  code: string;
  first_name: string;
  last_name: string | null;
  phone: string;
  email: string | null;
  alt_phone?: string | null;
  dob?: string | null;
  gender?: string | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  notes?: string | null;
  source_promo?: string | null;
  status: string;
  assigned_trainer_id?: number | null;
  referral_name?: string | null;
  referral_client_id?: number | null;
  trainer_name?: string | null;
  membership_end?: string | null;
  membership_status?: string | null;
  trainer?: { id: number; name: string; phone?: string | null } | null;
  rep?: { id: number; name: string } | null;
  referrer?: { id: number; code: string; name: string } | null;
  emergency?: {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
    relationship?: string | null;
  } | null;
}

export interface Subscription {
  id: number;
  branch_id?: number;
  code?: string;
  client_id?: number;
  client_name?: string | null;
  client_code?: string | null;
  client_phone?: string | null;
  plan_id?: number;
  trainer_id?: number | null;
  plan_name: string;
  start_date: string;
  end_date: string;
  base_price_paise?: number;
  selling_price_paise?: number;
  discount_paise?: number;
  cgst_paise?: number;
  sgst_paise?: number;
  total_amount_paise: number;
  paid_paise: number;
  written_off_paise?: number;
  balance_paise: number;
  status: string;
  payment_status?: string;
  freeze_days_used?: number;
  coupon_id?: number | null;
  coupon_discount_paise?: number;
  coupon_code?: string | null;
  previous_subscription_id?: number | null;
  notes?: string | null;
  trainer_name?: string | null;
  terms?: string | null;
}

export interface MembersResponse {
  rows: Member[];
  total: number;
  page: number;
  limit: number;
}

export interface PlanJson {
  id: number;
  branch_id: number;
  name: string;
  description: string | null;
  category: string | null;
  categories_json: number[];
  show_in_app: boolean;
  restrict_buy: boolean;
  allow_class_booking: boolean;
  disable_msgs: boolean;
  tenure_value: number;
  tenure_unit: string;
  is_one_time: boolean;
  freeze_days: number;
  weekly_class_limit: number | null;
  is_free_trial: boolean;
  price_paise: number;
  discount_price_paise: number;
  total_price_paise: number;
  sequence: number;
  image: string | null;
  appointment_type: string | null;
  terms: string | null;
  active: boolean;
  created_at: string;
  gateway_plan_id: string | null;
  trainer_ids: number[];
  subscriber_count: number;
}

export interface CouponJson {
  id: number;
  branch_id: number;
  code: string;
  name: string | null;
  type: "percent" | "flat";
  value: number;
  valid_from: string | null;
  valid_to: string | null;
  min_amount_paise: number | null;
  usage_limit: number | null;
  used_count: number;
  active: boolean;
  created_at: string;
}

export interface ComboJson {
  id: number;
  branch_id: number;
  name: string;
  price_paise: number;
  valid_from: string | null;
  valid_to: string | null;
  active: boolean;
  created_at: string;
  plan_ids: number[];
  plan_names: string;
}

export interface ServiceJson {
  id: number;
  branch_id: number | null;
  name: string;
  category: string | null;
  active: boolean;
  created_at: string;
}

export interface SubscriptionListResponse {
  rows: Subscription[];
  total: number;
  page: number;
  limit: number;
}

export interface DuesResponse extends SubscriptionListResponse {
  total_paise: number;
}

export interface MemberDetailResponse {
  member: Member;
  subscriptions: Subscription[];
}

export interface MedicalQuestion {
  key: string;
  label: string;
}

export interface MedicalResponse {
  questions: MedicalQuestion[];
  answers: Record<string, boolean>;
  notes: string | null;
}

export interface DocumentRow {
  id: number;
  client_id: number;
  name: string;
  path: string | null;
  storage_key: string | null;
  uploaded_by: number | null;
  uploaded_by_name: string | null;
  created_at: string;
}

export interface DocumentsResponse {
  rows: DocumentRow[];
}

export interface ReferralsResponse {
  rows: Member[];
}

export interface DashboardStats {
  activeClients: number;
  collected: number;
  pendingPayments: number;
  checkins: number;
  expiring: number;
  openFollowups: number;
  totalClients: number;
  newClients: number;
  expiringDays: number;
  frozenClients: number;
  inactiveClients: number;
  totalEnquiries: number;
  openEnquiries: number;
  renewals: number;
  upgrades: number;
  appointments: number;
  classes: number;
  birthdays: number;
  anniversaries: number;
  liveInstalls: number;
  activePt: number;
  expiredPt: number;
  pendingRenewals: number;
  expiredSubscriptions: number;
  todaySale: number;
}

export interface ExpiringMember {
  id: number;
  first_name: string;
  last_name: string | null;
  phone: string;
  plan_name: string;
  end_date: string;
}

export interface Followup {
  id: number;
  first_name: string;
  last_name: string | null;
  phone: string;
  due_date: string;
  notes?: string | null;
}

export interface RecentPayment {
  id: number;
  first_name: string;
  last_name: string | null;
  amount_paise: number;
  paid_at: string;
  mode?: string | null;
}

export interface ClassSession {
  id: number;
  date: string;
  start_time: string;
  batch_name: string;
  trainer_name: string | null;
}

export interface DashboardResponse {
  from: string;
  to: string;
  preset: string;
  stats: DashboardStats;
  series: {
    revenue: Array<{ date: string; amount_paise: number }>;
    checkins: Array<{ date: string; count: number }>;
  };
  expiring: ExpiringMember[];
  followups: Followup[];
  recentPayments: RecentPayment[];
  classes: ClassSession[];
}

export interface LookupUser {
  id: number;
  name: string;
  role?: string;
}

export interface LookupPlan {
  id: number;
  name: string;
  tenure_unit?: string;
  tenure_value?: number;
  total_amount_paise?: number;
  price_paise?: number;
  discount_price_paise?: number;
  total_price_paise?: number;
  freeze_days?: number;
}

export interface LookupService {
  id: number;
  name: string;
}

export interface LookupsResponse {
  users: LookupUser[];
  trainers: LookupUser[];
  plans: LookupPlan[];
  services: LookupService[];
}

export interface BillingSettings {
  cgst_rate: number;
  sgst_rate: number;
  expiring_days: number;
  freeze_max_days: number;
  receipt_prefix: string;
  invoice_prefix: string;
  next_receipt_no: string;
  next_invoice_no: string;
}

export interface PaymentRow {
  id: number;
  branch_id: number;
  receipt_no: string;
  invoice_no: string | null;
  client_id: number;
  client_name?: string | null;
  subscription_id: number | null;
  amount_paise: number;
  total_paise: number;
  discount_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  mode: string;
  status: string;
  paid_at: string;
  next_due_date: string | null;
  notes: string | null;
  created_at?: string;
}

export interface PaymentsResponse {
  rows: PaymentRow[];
  total: number;
  page: number;
  limit: number;
  summary: {
    total_paise: number;
    paid_paise: number;
    cancelled_paise: number;
    balance_paise: number;
  };
  mode_totals: Array<{ mode: string; total_paise: number }>;
}

export interface ReceiptResponse {
  payment: PaymentRow;
  subscription: Subscription | null;
  client: Member;
  branch: Branch;
  payments: PaymentRow[];
  balance_paise: number;
}
