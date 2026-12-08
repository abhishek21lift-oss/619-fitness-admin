export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  branch_id: number;
  permissions: string[];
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
  country?: string | null;
  logo?: string | null;
  currency?: string;
  timezone?: string;
  created_at?: string;
}

export interface MeResponse {
  user: User | null;
  branch: Branch;
  branches: Branch[];
  csrfToken: string;
}

export interface BranchListResponse {
  rows: Branch[];
}

export interface BranchResponse {
  branch: Branch;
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

export interface EnquiryRow {
  id: number;
  branch_id: number;
  client_id: number;
  code: string;
  date: string;
  handled_by: number | null;
  stage: string;
  status: string;
  source_promo: string | null;
  source_enquiry: string | null;
  interested_services: number[];
  expected_value_paise: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  client_code: string;
  first_name: string;
  last_name: string | null;
  phone: string;
  handled_by_name: string | null;
  next_followup: string | null;
  next_assignee: string | null;
}

export interface EnquiriesResponse {
  rows: EnquiryRow[];
  total: number;
  page: number;
  limit: number;
}

export interface FollowupRow {
  id: number;
  branch_id: number;
  client_id: number;
  enquiry_id: number | null;
  type: string;
  assigned_to: number | null;
  response: string | null;
  convertibility: string | null;
  expected_date: string | null;
  expected_amount_paise: number;
  due_date: string;
  contact_type: string | null;
  notes: string | null;
  status: string;
  completed_at: string | null;
  created_by: number | null;
  created_at: string;
  client_code: string;
  first_name: string;
  last_name: string | null;
  phone: string;
  assigned_name: string | null;
  enquiry_code: string | null;
}

export interface FollowupCounts {
  open: number;
  due: number;
  missed: number;
  done: number;
  closed: number;
  expected: number;
}

export interface FollowupsResponse {
  rows: FollowupRow[];
  counts: FollowupCounts;
  tab: string;
}

export interface EnquiryLookups {
  staff: LookupUser[];
  trainers: LookupUser[];
  services: ServiceJson[];
  sources: string[];
  responses: string[];
  convertibility: string[];
  employment: string[];
}

export interface EnquiryCreateResponse {
  client: Member;
  enquiry: EnquiryRow;
  followup: FollowupRow;
}

export interface AttendanceRow {
  id: number;
  branch_id: number;
  client_id: number;
  subscription_id: number | null;
  batch_id: number | null;
  checkin_at: string;
  checkout_at: string | null;
  source: string;
  created_by: number | null;
  created_at: string;
  client_code: string;
  first_name: string;
  last_name: string | null;
  phone: string;
  gender: string | null;
  client_status: string;
  plan_name: string | null;
  end_date: string | null;
  batch_name: string | null;
}

export interface TrafficSummary {
  checkins: number;
  current: number;
  men: number;
  women: number;
  other: number;
}

export interface TrafficResponse {
  rows: AttendanceRow[];
  summary: TrafficSummary;
  from: string;
  to: string;
}

export interface LeaderboardRow {
  id: number;
  code: string;
  first_name: string;
  last_name: string | null;
  phone: string;
  visits: number;
  last_visit: string;
  open_visits: number;
}

export interface LeaderboardResponse {
  rows: LeaderboardRow[];
  from: string;
  to: string;
}

export interface MemberAttendanceResponse {
  current: AttendanceRow | null;
  rows: AttendanceRow[];
}

export interface StaffAttendanceRow {
  id: number;
  branch_id: number;
  user_id: number;
  date: string;
  checkin_at: string | null;
  checkout_at: string | null;
  status: string;
  name: string;
  role: string;
  designation: string | null;
}

export interface StaffAttendanceSummary {
  id: number;
  name: string;
  role: string;
  present: number;
  absent: number;
  leave: number;
  half_day: number;
  records: number;
}

export interface StaffAttendanceResponse {
  month: string;
  users: LookupUser[];
  rows: StaffAttendanceRow[];
  summary: StaffAttendanceSummary[];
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
  dunning_retry_days: number;
  next_receipt_no: string;
  next_invoice_no: string;
}

export interface PaymentOrderCheckout {
  order: { id: number; gateway_order_id: string; amount_paise: number;
    currency: string; purpose: "dues" | "renewal"; status: string };
  checkout: { provider: "mock" | "razorpay"; key_id: string | null; name: string;
    prefill: { name: string; email: string | null; contact: string }; mock: boolean };
}

export interface PaymentOrderStatus {
  order: { id: number; gateway_order_id: string | null; amount_paise: number;
    currency: string; purpose: string; status: string; failure_reason: string | null };
  payment_id: number | null;
  receipt_no: string | null;
}

export interface GatewayMandate {
  id: number; gateway_subscription_id: string; short_url: string | null;
  status: string; amount_paise: number; plan_id: number;
  current_start: string; current_end: string;
}

export interface MandatesResponse { rows: GatewayMandate[]; }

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

export interface StaffRow {
  id: number;
  branch_id: number | null;
  branch_ids: number[];
  role: string;
  employee_type: string | null;
  name: string;
  email: string;
  phone: string | null;
  emergency_phone: string | null;
  dob: string | null;
  gender: string | null;
  designation: string | null;
  photo: string | null;
  experience_years: number | null;
  client_limit: number | null;
  show_in_app: boolean;
  service_type: string | null;
  is_active: boolean;
  permissions_json: Record<string, boolean>;
  salary_paise: number | null;
  salary_period: string | null;
  late_penalty_paise: number | null;
  deduct_absent: boolean;
  address1: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  pincode: string | null;
  created_at: string;
  clients: number;
  upcoming_classes: number;
}

export interface StaffResponse {
  rows: StaffRow[];
}

export interface AccessControlRow {
  id: number;
  name: string;
  role: string;
  extra_permissions: string[];
  default_permissions: string[];
  effective_permissions: string[];
}

export interface AccessControlResponse {
  rows: AccessControlRow[];
  roles: string[];
  permissions: string[];
}

export interface TargetRow {
  user_id: number;
  name: string;
  role: string;
  period: string;
  target_paise: number;
  achieved_paise: number;
}

export interface TargetsResponse {
  period: string;
  rows: TargetRow[];
}

export interface LeaveRow {
  id: number;
  user_id: number;
  from_date: string;
  to_date: string;
  reason: string | null;
  status: string;
  decided_by: number | null;
  created_at: string;
  name: string;
  role: string;
}

export interface LeaveResponse {
  rows: LeaveRow[];
}

export interface AppointmentRow {
  id: number;
  branch_id: number;
  client_id: number | null;
  purpose: string;
  comments: string | null;
  date: string;
  start_time: string;
  end_time: string;
  handled_by: number | null;
  room: string | null;
  status: string;
  notify_client: boolean;
  created_by: number | null;
  created_at: string;
  client_code: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  staff_name: string | null;
}

export interface AppointmentsResponse {
  rows: AppointmentRow[];
  from: string;
  to: string;
}

export interface AppointmentLookups {
  staff: LookupUser[];
  clients: Array<{
    id: number;
    code: string;
    first_name: string;
    last_name: string | null;
    phone: string;
  }>;
  statuses: string[];
  purposes: string[];
}

export interface BatchSlotJson {
  id: number;
  weekday: number;
  start_time: string;
  end_time: string;
  gender: string | null;
}

export interface BatchRow {
  id: number;
  branch_id: number;
  name: string;
  info: string | null;
  capacity: number;
  room: string | null;
  trainer_id: number | null;
  service_id: number | null;
  start_date: string | null;
  end_date: string | null;
  gender: string | null;
  image: string | null;
  active: boolean;
  created_at: string;
  trainer_name: string | null;
  service_name: string | null;
  members: number;
  slots: BatchSlotJson[];
}

export interface BatchesResponse {
  rows: BatchRow[];
}

export interface BatchResponse {
  batch: BatchRow;
}

export interface BatchMembersResponse {
  batch: BatchRow;
  members: Array<Member & { joined_at: string }>;
  available: Member[];
}

export interface ClassSessionRow {
  id: number;
  batch_id: number;
  date: string;
  start_time: string;
  end_time: string;
  capacity: number;
  room: string | null;
  trainer_id: number | null;
  status: string;
  created_at: string;
  batch_name: string;
  batch_capacity: number;
  trainer_name: string | null;
  booked: number;
  waiting: number;
  attended: number;
  no_show: number;
}

export interface ClassSessionsResponse {
  rows: ClassSessionRow[];
  from: string;
  to: string;
}

export interface BookingRow {
  id: number;
  session_id: number;
  client_id: number;
  status: string;
  booked_at: string;
  client_code: string;
  first_name: string;
  last_name: string | null;
  phone: string;
  client_status: string;
  date: string;
  start_time: string;
  end_time: string;
  batch_name: string;
}

export interface SessionBookingsResponse {
  session: ClassSessionRow;
  bookings: BookingRow[];
}

export interface WaitingListResponse {
  rows: BookingRow[];
}

export interface BatchAttendanceRow {
  batch_id: number;
  name: string;
  members: number;
  checkins: number;
  unique_visitors: number;
}

export interface BatchAttendanceResponse {
  rows: BatchAttendanceRow[];
  from: string;
  to: string;
}

export interface ProgramRow {
  id: number;
  branch_id: number;
  name: string;
  description: string | null;
  schedule: string | null;
  start_date: string | null;
  end_date: string | null;
  capacity: number;
  trainer_id: number | null;
  price_paise: number;
  active: boolean;
  created_at: string;
  trainer_name: string | null;
  enrolled: number;
}

export interface ProgramsResponse {
  rows: ProgramRow[];
}

export interface ProgramResponse {
  program: ProgramRow;
}

export interface ProgramMemberRow extends Member {
  joined_at: string;
  visits: number;
}

export interface ProgramMembersResponse {
  program: ProgramRow;
  members: ProgramMemberRow[];
  available: Member[];
}

export interface ProgramAttendanceResponse {
  programs: ProgramRow[];
  program: ProgramRow | null;
  members: ProgramMemberRow[];
  from: string;
  to: string;
}

export interface ClassFeedbackRow {
  id: number;
  session_id: number | null;
  client_id: number | null;
  rating: number;
  comments: string | null;
  created_at: string;
  client_code: string | null;
  first_name: string | null;
  last_name: string | null;
  session_date: string | null;
  batch_name: string | null;
}

export interface ClassFeedbackResponse {
  rows: ClassFeedbackRow[];
  from: string;
  to: string;
}

export interface SessionFeedbackRow {
  id: number;
  subscription_id: number | null;
  trainer_id: number | null;
  client_id: number | null;
  rating: number;
  comments: string | null;
  status: string;
  created_at: string;
  client_code: string | null;
  first_name: string | null;
  last_name: string | null;
  trainer_name: string | null;
}

export interface SessionFeedbackResponse {
  rows: SessionFeedbackRow[];
  from: string;
  to: string;
}

export type ReportColumnType =
  | "text"
  | "date"
  | "datetime"
  | "money"
  | "number"
  | "percent"
  | "badge"
  | "client";

export interface ReportColumn {
  key: string;
  label: string;
  type?: ReportColumnType;
}

export interface ReportSummary {
  label: string;
  value: string | number;
  type?: "money";
}

export interface ReportListItem {
  slug: string;
  title: string;
  description: string;
  searchable?: boolean;
}

export interface ReportsIndexResponse {
  registers: ReportListItem[];
  analysis: ReportListItem[];
}

export interface ReportResponse {
  slug: string;
  title: string;
  description: string;
  from: string;
  to: string;
  searchable: boolean;
  columns: ReportColumn[];
  rows: Record<string, unknown>[];
  summary: ReportSummary[];
}

export interface BranchProfileJson {
  id: number;
  name: string;
  code: string;
  address1: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  logo: string | null;
  currency: string;
  timezone: string;
  gst_no: string | null;
  created_at: string;
}

export type FitnessCenterSettings = Record<string, boolean | string | number>;


export interface MessageJson {
  id: number;
  branch_id: number | null;
  channel: string;
  client_id: number | null;
  recipient: string | null;
  subject: string | null;
  body: string | null;
  status: string;
  provider: string | null;
  related_type: string | null;
  related_id: number | null;
  error: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface DeliveryMode {
  provider: "outbox" | "http";
  webhook_configured: boolean;
}

export interface NotificationsResponse {
  groups: { value: string; label: string }[];
  services: { id: number; name: string }[];
  recent: MessageJson[];
  delivery?: DeliveryMode;
}

export interface WhatsAppSettings {
  birthday: boolean;
  balance_due: boolean;
  on_expiry: boolean;
  before_expiry: boolean;
  after_expiry: boolean;
  irregular: boolean;
  event: boolean;
  welcome: boolean;
  salutation: string;
  birthday_template: string;
  irregular_template: string;
  enquiry_template: string;
  bill_template: string;
  suffix_bill: string;
  suffix_before_expiry: string;
  suffix_after_expiry: string;
  suffix_on_expiry: string;
  suffix_balance_due: string;
  suffix_paid: string;
}

export interface WhatsAppResponse {
  number: string;
  linked_at: string;
  settings: WhatsAppSettings;
  tests: MessageJson[];
  delivery?: DeliveryMode;
}

export interface WhatsAppSettingsResponse {
  triggers: { key: string; label: string }[];
  salutations: string[];
  settings: WhatsAppSettings;
}

export interface WhatsAppHistoryResponse {
  rows: MessageJson[];
  total: number;
  page: number;
  limit: number;
  stats: Record<string, number>;
  from: string;
  to: string;
}

export interface FacilityEquipment {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  name: string;
  serial_number: string | null;
  purchase_date: string | null;
  status: string;
  created_at: string;
}

export interface FacilityNotice {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  title: string;
  description: string | null;
  audience: string;
  active: boolean;
  created_at: string;
}

export interface FacilityRule {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  title: string;
  description: string | null;
  active: boolean;
  created_at: string;
}

export interface FacilityEvent {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  title: string;
  event_date: string | null;
  type: string;
  wish_text: string | null;
  description: string | null;
  active: boolean;
  created_at: string;
}

export interface FacilityFeedback {
  id: number;
  client_id: number | null;
  client_code: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  rating: number | null;
  body: string | null;
  created_at: string;
}

export interface FacilityListResponse<T> {
  rows: T[];
  total: number;
  page: number;
  limit: number;
}

export interface FacilityFeedbackResponse {
  rows: FacilityFeedback[];
  total: number;
  summary: { count: number; average: number | null };
  from: string;
  to: string;
}

export interface ContentAssetJson {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  type: string;
  title: string;
  body: string | null;
  image: string | null;
  sort_order: number;
  active: boolean;
  created_at: string;
}

export interface ContentAssetsResponse {
  rows: ContentAssetJson[];
  total: number;
  page: number;
  limit: number;
}

export interface AppPermissionJson {
  key: string;
  label: string;
  default: number;
  value: boolean;
}

export interface AppPermissionsResponse {
  rows: AppPermissionJson[];
  food_type: string;
  trainer_prefix: string;
  customer_prefix: string;
}

export interface SocialLinksJson {
  facebook: string;
  instagram: string;
  twitter: string;
  youtube: string;
  video: string;
  linkedin: string;
  whatsapp: string;
}

export interface WorkoutPlanJson {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  name: string;
  goal: string | null;
  level: string | null;
  days: string[];
  active: boolean;
  created_at: string;
}

export interface DietPlanJson {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  name: string;
  calories: number | null;
  meals: string[];
  active: boolean;
  created_at: string;
}

export interface ExerciseJson {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  name: string;
  muscle_group: string | null;
  equipment: string | null;
  media_url: string | null;
  active: boolean;
  created_at: string;
}

export interface TrainerContentListResponse<T> {
  rows: T[];
  total: number;
  page: number;
  limit: number;
}

export interface MeasurementFieldsResponse {
  fields: string[];
}

export interface TrainerWorkoutAssignment {
  id: number;
  client_id: number;
  kind: "workout";
  plan_id: number;
  plan_name: string;
  goal: string | null;
  level: string | null;
  days: string[];
  assigned_at: string;
  assigned_by: number | null;
}

export interface TrainerDietAssignment {
  id: number;
  client_id: number;
  kind: "diet";
  plan_id: number;
  plan_name: string;
  calories: number | null;
  meals: string[];
  assigned_at: string;
  assigned_by: number | null;
}

export interface MemberTrainerContentResponse {
  workouts: TrainerWorkoutAssignment[];
  diets: TrainerDietAssignment[];
  plans: {
    workouts: WorkoutPlanJson[];
    diets: DietPlanJson[];
  };
}

export interface VendorJson {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  gst_no: string | null;
  created_at: string;
}

export interface VendorListResponse {
  rows: VendorJson[];
  total: number;
  page: number;
  limit: number;
}

export interface ExpenseJson {
  [key: string]: unknown;
  id: number;
  branch_id: number;
  category: string;
  vendor_id: number | null;
  vendor_name: string | null;
  amount_paise: number;
  date: string;
  mode: string | null;
  notes: string | null;
  created_by: number | null;
  created_at: string;
}

export interface ExpensesResponse {
  rows: ExpenseJson[];
  total: number;
  page: number;
  limit: number;
}

export interface PayrollRow {
  id: number;
  user_id: number;
  name: string;
  role: string;
  month: string;
  base_paise: number;
  incentives_paise: number;
  deductions_paise: number;
  net_paise: number;
  status: "pending" | "paid";
  paid_at: string | null;
}

export interface PayrollSummary {
  base_paise: number;
  incentives_paise: number;
  deductions_paise: number;
  net_paise: number;
}

export interface PayrollResponse {
  month: string;
  rows: PayrollRow[];
  summary: PayrollSummary;
}

export type CommunityPostStatus = "pending" | "approved" | "rejected";

export interface CommunityPostJson {
  id: number;
  branch_id: number | null;
  client_id: number | null;
  client_name: string | null;
  client_code: string | null;
  client_phone: string | null;
  body: string | null;
  image: string | null;
  status: CommunityPostStatus;
  moderated_by: number | null;
  moderated_by_name: string | null;
  created_at: string;
}

export interface CommunityPostsResponse {
  rows: CommunityPostJson[];
}

export type ChallengeStatus = "draft" | "active" | "completed";

export interface ChallengeTeamJson {
  id: number;
  challenge_id: number;
  name: string;
  member_count: number;
}

export interface ChallengeJson {
  id: number;
  branch_id: number | null;
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  rules: string | null;
  status: ChallengeStatus;
  created_at: string;
  teams: ChallengeTeamJson[];
}

export interface ChallengesResponse {
  rows: ChallengeJson[];
}

export interface TeamMemberJson {
  id: number;
  team_id: number;
  client_id: number;
  client_code: string;
  client_name: string;
  phone: string;
}

export interface TeamMembersResponse {
  rows: TeamMemberJson[];
}

// Named Challenge* to avoid clashing with the attendance LeaderboardRow/LeaderboardResponse.
export interface ChallengeLeaderboardRow {
  rank: number;
  team_id: number;
  team_name: string;
  member_count: number;
  check_ins: number;
}

export interface ChallengeLeaderboardResponse {
  rows: ChallengeLeaderboardRow[];
}

export interface WalletCategoryJson {
  id: number;
  branch_id: number | null;
  name: string;
  active: boolean;
}

export interface WalletCategoryListResponse {
  rows: WalletCategoryJson[];
}

export interface WalletActivityJson {
  id: number;
  category_id: number;
  category_name: string;
  name: string;
  price_paise: number;
  sessions: number | null;
  active: boolean;
}

export interface WalletActivityListResponse {
  rows: WalletActivityJson[];
}

export type WalletTransactionType = "credit" | "debit";

export interface WalletTransactionJson {
  id: number;
  client_id: number;
  client_name: string;
  client_code: string;
  activity_id: number | null;
  activity_name: string | null;
  category_name: string | null;
  amount_paise: number;
  type: WalletTransactionType;
  date: string;
  notes: string | null;
  created_at: string;
}

export interface WalletTransactionsResponse {
  rows: WalletTransactionJson[];
  total: number;
  page: number;
  limit: number;
}

export interface WalletRegisterResponse {
  client: { id: number; code: string; name: string; phone: string };
  credit_paise: number;
  debit_paise: number;
  balance_paise: number;
  rows: WalletTransactionJson[];
}

export interface StoreJson {
  [key: string]: unknown;
  id: number;
  code: string;
  branch_id: number | null;
  name: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  active: boolean;
  created_at: string;
}

export interface StoreListResponse {
  rows: StoreJson[];
}

export interface ProductJson {
  [key: string]: unknown;
  id: number;
  store_id: number;
  name: string;
  price_paise: number;
  stock: number;
  image: string | null;
  active: boolean;
}

export interface ProductListResponse {
  rows: ProductJson[];
}

export interface OrderJson {
  [key: string]: unknown;
  id: number;
  store_id: number | null;
  store_name: string | null;
  client_id: number | null;
  client_code: string | null;
  client_name: string | null;
  phone: string | null;
  total_paise: number;
  status: string;
  payment_type: string | null;
  payment_status: string;
  received_paise: number;
  balance_paise: number;
  item_count: number;
  created_at: string;
}

export interface OrderItemJson {
  id: number;
  product_id: number | null;
  product_name: string | null;
  qty: number;
  price_paise: number;
  line_total_paise: number;
}

export interface OrderListResponse {
  rows: OrderJson[];
  total: number;
  page: number;
  limit: number;
  totals: {
    total_paise: number;
    received_paise: number;
    balance_paise: number;
  };
}

export interface OrderDetailResponse {
  order: OrderJson;
  items: OrderItemJson[];
}

export interface CourseOrderJson {
  [key: string]: unknown;
  id: number;
  joined_at: string;
  program_name: string;
  start_date: string | null;
  end_date: string | null;
  price_paise: number;
  client_id: number;
  client_code: string;
  client_name: string | null;
  phone: string | null;
  fee_status: "free" | "not_collected";
}

export interface CourseOrdersResponse {
  rows: CourseOrderJson[];
  summary: {
    count: number;
    value_paise: number;
    free_count: number;
  };
}

export interface BiometricBasicSettings {
  [key: string]: unknown;
  has_biometric: boolean;
  essl_server: string;
  biometric_serial: string;
  biometric_serial_two: string;
  enable_pt_biometric: boolean;
  biometric_email_alert: boolean;
  biometric_alert_email: string;
  has_vital: boolean;
  vital_device_id: string;
  vital_mqtt_client_id: string;
  vital_display_message: string;
  vital_display_ou_id: string;
}

export interface BiometricExtendedSettings {
  [key: string]: unknown;
  block_expired: boolean;
  checkout_mode: "Alternate" | "Direct";
  block_balance: boolean;
  block_freeze: boolean;
  record_checkout: boolean;
  stop_staff_duplicate: boolean;
  stop_trainer_duplicate: boolean;
  personal_training_filter: boolean;
  checkout_time: number;
  alert_email: string;
}

export interface BiometricDeviceJson {
  id: number;
  name: string;
  serial_number: string | null;
  device_type: string | null;
  server: string | null;
  active: boolean;
  created_at: string;
}

export interface BiometricsResponse {
  basic: BiometricBasicSettings;
  extended: BiometricExtendedSettings;
  devices: BiometricDeviceJson[];
}

export interface SmsActivationJson {
  entity_id: string;
  sender_id: string;
  template_id: string;
}

export interface DltOtpSettingsJson {
  [key: string]: unknown;
  operator: string;
  entity_id: string;
  header_id: string;
  template_id: string;
  vendor_otp_template_id: string;
  vendor_api_key: string;
  customer_app_name: string;
  customer_app_hash: string;
  trainer_app_name: string;
  trainer_app_hash: string;
  sender_id: string;
  otp_message: string;
  otp_length: number;
  otp_expiry_minutes: number;
  whatsapp_otp: boolean;
  firebase_otp: boolean;
  truecaller: boolean;
  allow_abroad_otp: boolean;
}

export interface SmsRechargeJson {
  id: number;
  credits: number;
  amount_paise: number;
  reference: string | null;
  created_at: string;
}

export interface EmailSettingsJson {
  [key: string]: unknown;
  hostname: string;
  port: number;
  security: "SSL (465)" | "TLS (587)";
  username: string;
  sender_name: string;
  sender_email: string;
}

export interface SmsHistoryResponse {
  rows: MessageJson[];
  total: number;
  page: number;
  limit: number;
}

export interface MessagingResponse {
  sms: {
    activation: SmsActivationJson;
    dlt_otp: DltOtpSettingsJson;
    credits: number;
    used: number;
    balance: number;
    recharges: SmsRechargeJson[];
    history: MessageJson[];
  };
  email: {
    settings: EmailSettingsJson;
    history: MessageJson[];
  };
  groups: { value: string; label: string }[];
  services: { id: number; name: string }[];
  delivery?: DeliveryMode;
}

export type AiDraftKind = "renewal" | "winback" | "payment";

export interface AiTodayResponse {
  date: string;
  counts: {
    expiring: number;
    overdue_balance: number;
    followups_due: number;
    unanswered_enquiries: number;
    inactive_members: number;
  };
  buckets: {
    expiring: Array<{ client_id: number; name: string; plan_name: string; end_date: string; days_left: number }>;
    overdue_balance: Array<{ client_id: number; name: string; plan_name: string; balance_paise: number; due_date: string | null }>;
    followups_due: Array<{ followup_id: number; client_id: number; name: string; due_date: string; type: string }>;
    unanswered_enquiries: Array<{ enquiry_id: number; client_id: number; name: string; date: string }>;
    inactive_members: Array<{ client_id: number; name: string; plan_name: string; start_date: string; last_attendance: string | null }>;
  };
  tasks: Array<{ id: number; title: string; kind: string; due_date: string | null; body: string | null }>;
  briefing: { text: string; generated_at: string } | null;
}

export type AiBriefingEvent =
  | { type: "delta"; text: string }
  | { type: "done"; run_id: number | null; cached: boolean }
  | { type: "error"; message: string };
