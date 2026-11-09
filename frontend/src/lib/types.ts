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
  plan_name: string;
  start_date: string;
  end_date: string;
  total_amount_paise: number;
  paid_paise: number;
  balance_paise: number;
  status: string;
  trainer_name?: string | null;
}

export interface MembersResponse {
  rows: Member[];
  total: number;
  page: number;
  limit: number;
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
