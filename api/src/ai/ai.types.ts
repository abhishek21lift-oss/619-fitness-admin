export type AiTodayResponse = {
  date: string;
  counts: {
    expiring: number;
    overdue_balance: number;
    followups_due: number;
    unanswered_enquiries: number;
    inactive_members: number;
  };
  buckets: {
    expiring: Array<{
      client_id: number;
      name: string;
      plan_name: string;
      end_date: string;
      days_left: number;
    }>;
    overdue_balance: Array<{
      client_id: number;
      name: string;
      plan_name: string;
      balance_paise: number;
      due_date: string | null;
    }>;
    followups_due: Array<{
      followup_id: number;
      client_id: number;
      name: string;
      due_date: string;
      type: string;
    }>;
    unanswered_enquiries: Array<{
      enquiry_id: number;
      client_id: number;
      name: string;
      date: string;
    }>;
    inactive_members: Array<{
      client_id: number;
      name: string;
      plan_name: string;
      start_date: string;
      last_attendance: string | null;
    }>;
  };
  tasks: Array<{
    id: number;
    title: string;
    kind: string;
    due_date: string | null;
    body: string | null;
  }>;
  briefing: { text: string; generated_at: string } | null;
};

export type AiDraftKind = "renewal" | "winback" | "payment";

export type AiProviderInput = {
  kind: "briefing" | "draft";
  system: string;
  context: unknown;
  maxTokens: number;
};

export type AiProviderChunk = {
  text: string;
  promptTokens?: number;
  completionTokens?: number;
};

export type AiProviderResult = {
  text: string;
  promptTokens: number;
  completionTokens: number;
};

export interface AiProvider {
  stream(input: AiProviderInput, options: { signal?: AbortSignal }): AsyncIterable<AiProviderChunk>;
  complete(input: AiProviderInput, options: { signal?: AbortSignal }): Promise<AiProviderResult>;
}

export type AiBriefingContext = {
  branch: string;
  date: string;
  counts: AiTodayResponse["counts"];
  expiring: Array<{ name: string; plan: string; end_date: string; days_left: number }>;
  overdue_balance: Array<{
    name: string;
    plan: string;
    balance_rupees: number;
    due_date: string | null;
  }>;
  followups_due: Array<{ name: string; due_date: string; type: string }>;
  unanswered_enquiries: Array<{ name: string; date: string }>;
  inactive_members: Array<{
    name: string;
    plan: string;
    start_date: string;
    last_attendance: string | null;
  }>;
  tasks: string[];
};

export type AiDraftContext = {
  draft_kind: AiDraftKind;
  member: {
    first_name: string;
    plan_name: string;
    start_date: string;
    end_date: string;
    balance_rupees: number;
    payment_status: string;
    last_attendance: string | null;
  };
  template: string;
};
