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
  tasks: Array<{ id: number; title: string; kind: string; due_date: string | null }>;
  briefing: { text: string; generated_at: string } | null;
};
