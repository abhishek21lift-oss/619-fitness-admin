import { Prisma } from "../generated/prisma/client.js";
import type { ReportColumn, ReportDefinition, ReportRow } from "./report.types.js";

function total(rows: ReportRow[], key: string): number {
  return rows.reduce((sum, row) => sum + Number(row[key]), 0);
}

function percent(part: unknown, whole: unknown): number {
  return Number(whole) ? Math.round((Number(part) / Number(whole)) * 100) : 0;
}

const rateColumn: ReportColumn = {
  key: "rate",
  label: "Conversion",
  type: "percent",
  value: (row) => percent(row.converted, row.enquiries)
};

export const ANALYSIS: ReportDefinition[] = [
  {
    slug: "gym-traffic",
    title: "Traffic Analysis",
    description: "Daily check-ins and unique visitors for the selected period.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT to_char(a.checkin_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
          COUNT(*) AS checkins, COUNT(DISTINCT a.client_id) AS visitors
        FROM attendance a JOIN clients c ON c.id=a.client_id
        WHERE a.branch_id = ${branchId}
          AND (a.checkin_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        GROUP BY day ORDER BY day DESC`;
    },
    columns: [
      { key: "day", label: "Day", type: "date" },
      { key: "checkins", label: "Check-ins" },
      { key: "visitors", label: "Unique visitors" },
      {
        key: "repeat_visits",
        label: "Repeat visits",
        value: (row) => Number(row.checkins) - Number(row.visitors)
      }
    ],
    summary(rows) {
      const checkins = total(rows, "checkins");
      return [
        { label: "Check-ins", value: checkins },
        { label: "Days with traffic", value: rows.length },
        { label: "Average per day", value: rows.length ? (checkins / rows.length).toFixed(1) : "0" },
        {
          label: "Busiest day",
          value: rows.length
            ? String(
                rows.reduce((a, b) => (Number(a.checkins) >= Number(b.checkins) ? a : b)).day
              )
            : "—"
        }
      ];
    }
  },
  {
    slug: "gym-members-report",
    title: "Members Analysis",
    description: "Member mix by status and gender for the selected joining period.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT c.status, COALESCE(c.gender, 'Other') AS gender, COUNT(*) AS members,
          SUM(CASE WHEN c.status='active' THEN 1 ELSE 0 END) AS active
        FROM clients c
        WHERE c.branch_id = ${branchId}
          AND (c.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        GROUP BY c.status, gender ORDER BY members DESC`;
    },
    columns: [
      { key: "status", label: "Member status", type: "badge" },
      { key: "gender", label: "Gender" },
      { key: "members", label: "Members" },
      { key: "active", label: "Active" }
    ],
    summary(rows) {
      return [
        { label: "Members joined", value: total(rows, "members") },
        { label: "Active", value: total(rows, "active") },
        { label: "Groups", value: rows.length }
      ];
    }
  },
  {
    slug: "gym-enquiry-report",
    title: "Enquiry FollowUp Stage Analysis",
    description: "Follow-ups grouped by the enquiry stage and follow-up status.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT COALESCE(e.stage, 'No enquiry') AS stage, f.status, COUNT(*) AS followups
        FROM followups f LEFT JOIN enquiries e ON e.id=f.enquiry_id
        WHERE f.branch_id = ${branchId}
          AND f.due_date BETWEEN ${from}::date AND ${to}::date
        GROUP BY stage, f.status ORDER BY followups DESC`;
    },
    columns: [
      { key: "stage", label: "Enquiry stage", type: "badge" },
      { key: "status", label: "Follow-up status", type: "badge" },
      { key: "followups", label: "Follow-ups" }
    ],
    summary(rows) {
      return [
        { label: "Follow-ups", value: total(rows, "followups") },
        {
          label: "Done",
          value: rows
            .filter((row) => row.status === "done")
            .reduce((sum, row) => sum + Number(row.followups), 0)
        },
        {
          label: "Open",
          value: rows
            .filter((row) => row.status === "open")
            .reduce((sum, row) => sum + Number(row.followups), 0)
        }
      ];
    }
  },
  {
    slug: "gym-collection-analysis",
    title: "Collection Analysis",
    description: "Collections by payment mode for the selected period.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT p.mode, COUNT(*) AS receipts, SUM(p.amount_paise) AS collected,
          SUM(CASE WHEN p.status='cancelled' THEN p.amount_paise ELSE 0 END) AS cancelled
        FROM payments p
        WHERE p.branch_id = ${branchId}
          AND p.paid_at BETWEEN ${from}::date AND ${to}::date
        GROUP BY p.mode ORDER BY collected DESC`;
    },
    columns: [
      { key: "mode", label: "Payment mode" },
      { key: "receipts", label: "Receipts" },
      { key: "collected", label: "Collected", type: "money" },
      { key: "cancelled", label: "Cancelled", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Receipts", value: total(rows, "receipts") },
        { label: "Collected", value: total(rows, "collected"), type: "money" },
        { label: "Modes used", value: rows.length }
      ];
    }
  },
  {
    slug: "gym-subscription-analysis",
    title: "Subscriptions Analysis",
    description: "Subscriptions and sale value grouped by membership plan.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT pl.name AS plan_name, COUNT(s.id) AS subscriptions,
          SUM(CASE WHEN s.status='active' THEN 1 ELSE 0 END) AS active,
          SUM(s.total_amount_paise) AS value,
          SUM((SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled')) AS collected
        FROM subscriptions s JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE s.branch_id = ${branchId}
          AND s.start_date BETWEEN ${from}::date AND ${to}::date
        GROUP BY pl.id ORDER BY value DESC`;
    },
    columns: [
      { key: "plan_name", label: "Plan" },
      { key: "subscriptions", label: "Subscriptions" },
      { key: "active", label: "Active" },
      { key: "value", label: "Sale value", type: "money" },
      { key: "collected", label: "Collected", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Subscriptions", value: total(rows, "subscriptions") },
        { label: "Sale value", value: total(rows, "value"), type: "money" },
        { label: "Collected", value: total(rows, "collected"), type: "money" }
      ];
    }
  },
  {
    slug: "followup-analysis",
    title: "Follow up Analysis",
    description: "Follow-up workload and completion by assigned staff member.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT COALESCE(u.name, 'Unassigned') AS staff, COUNT(*) AS followups,
          SUM(CASE WHEN f.status='done' THEN 1 ELSE 0 END) AS done,
          SUM(CASE WHEN f.status='open' THEN 1 ELSE 0 END) AS open
        FROM followups f LEFT JOIN users u ON u.id=f.assigned_to
        WHERE f.branch_id = ${branchId}
          AND f.due_date BETWEEN ${from}::date AND ${to}::date
        GROUP BY u.id ORDER BY followups DESC`;
    },
    columns: [
      { key: "staff", label: "Staff" },
      { key: "followups", label: "Follow-ups" },
      { key: "done", label: "Done" },
      { key: "open", label: "Open" },
      {
        key: "completion",
        label: "Completion",
        type: "percent",
        value: (row) => percent(row.done, row.followups)
      }
    ],
    summary(rows) {
      const followups = total(rows, "followups");
      const done = total(rows, "done");
      return [
        { label: "Follow-ups", value: followups },
        { label: "Done", value: done },
        {
          label: "Completion",
          value: followups ? `${Math.round((done / followups) * 100)}%` : "—"
        }
      ];
    }
  },
  {
    slug: "conversion-analysis",
    title: "Conversion Analysis",
    description: "Enquiry conversion by lead source.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT COALESCE(e.source_enquiry, 'Unknown') AS source, COUNT(*) AS enquiries,
          SUM(CASE WHEN e.status='converted' THEN 1 ELSE 0 END) AS converted
        FROM enquiries e
        WHERE e.branch_id = ${branchId}
          AND e.date BETWEEN ${from}::date AND ${to}::date
        GROUP BY source ORDER BY enquiries DESC`;
    },
    columns: [
      { key: "source", label: "Lead source" },
      { key: "enquiries", label: "Enquiries" },
      { key: "converted", label: "Converted" },
      rateColumn
    ],
    summary(rows) {
      const enquiries = total(rows, "enquiries");
      const converted = total(rows, "converted");
      return [
        { label: "Enquiries", value: enquiries },
        { label: "Converted", value: converted },
        {
          label: "Conversion",
          value: enquiries ? `${Math.round((converted / enquiries) * 100)}%` : "—"
        }
      ];
    }
  },
  {
    slug: "enquiry-analysis",
    title: "Enquiry Analysis",
    description: "Enquiries grouped by pipeline stage and status.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT e.stage, e.status, COUNT(*) AS enquiries, SUM(e.expected_value_paise) AS expected
        FROM enquiries e
        WHERE e.branch_id = ${branchId}
          AND e.date BETWEEN ${from}::date AND ${to}::date
        GROUP BY e.stage, e.status ORDER BY enquiries DESC`;
    },
    columns: [
      { key: "stage", label: "Stage", type: "badge" },
      { key: "status", label: "Status", type: "badge" },
      { key: "enquiries", label: "Enquiries" },
      { key: "expected", label: "Expected value", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Enquiries", value: total(rows, "enquiries") },
        { label: "Expected value", value: total(rows, "expected"), type: "money" },
        { label: "Stages", value: new Set(rows.map((row) => row.stage)).size }
      ];
    }
  },
  {
    slug: "staff-conversion-analysis",
    title: "Enquiry Conversion Report",
    description: "Enquiry conversion by the staff member handling it.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT COALESCE(u.name, 'Unassigned') AS staff, COUNT(*) AS enquiries,
          SUM(CASE WHEN e.status='converted' THEN 1 ELSE 0 END) AS converted
        FROM enquiries e LEFT JOIN users u ON u.id=e.handled_by
        WHERE e.branch_id = ${branchId}
          AND e.date BETWEEN ${from}::date AND ${to}::date
        GROUP BY u.id ORDER BY enquiries DESC`;
    },
    columns: [
      { key: "staff", label: "Staff" },
      { key: "enquiries", label: "Enquiries" },
      { key: "converted", label: "Converted" },
      rateColumn
    ],
    summary(rows) {
      const enquiries = total(rows, "enquiries");
      const converted = total(rows, "converted");
      return [
        { label: "Enquiries", value: enquiries },
        { label: "Converted", value: converted },
        {
          label: "Conversion",
          value: enquiries ? `${Math.round((converted / enquiries) * 100)}%` : "—"
        }
      ];
    }
  },
  {
    slug: "gym-expense-analysis",
    title: "Expense Analysis",
    description: "Expenses grouped by category for the selected period.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT category, COUNT(*) AS entries, SUM(amount_paise) AS total
        FROM expenses
        WHERE branch_id = ${branchId}
          AND date BETWEEN ${from}::date AND ${to}::date
        GROUP BY category ORDER BY total DESC`;
    },
    columns: [
      { key: "category", label: "Category" },
      { key: "entries", label: "Entries" },
      { key: "total", label: "Amount", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Expenses", value: total(rows, "total"), type: "money" },
        { label: "Entries", value: total(rows, "entries") },
        { label: "Top category", value: rows[0]?.category ? String(rows[0].category) : "—" }
      ];
    }
  },
  {
    slug: "profit-loss-analysis",
    title: "Profit & Loss Analysis",
    description: "Collected receipts against recorded expenses, month by month.",
    group: "analysis",
    range: "all",
    build({ branchId, from, to }) {
      return Prisma.sql`WITH months AS (
          SELECT to_char(paid_at, 'YYYY-MM') AS month, SUM(amount_paise) AS collected
          FROM payments
          WHERE branch_id = ${branchId} AND status='paid'
            AND paid_at BETWEEN ${from}::date AND ${to}::date
          GROUP BY month
        ), spend AS (
          SELECT to_char(date, 'YYYY-MM') AS month, SUM(amount_paise) AS expenses
          FROM expenses
          WHERE branch_id = ${branchId} AND date BETWEEN ${from}::date AND ${to}::date
          GROUP BY month
        )
        SELECT months.month, months.collected, COALESCE(spend.expenses, 0) AS expenses
        FROM months LEFT JOIN spend ON spend.month=months.month
        UNION
        SELECT spend.month, COALESCE(months.collected, 0), spend.expenses
        FROM spend LEFT JOIN months ON months.month=spend.month WHERE months.month IS NULL
        ORDER BY 1 DESC`;
    },
    columns: [
      { key: "month", label: "Month" },
      { key: "collected", label: "Collected", type: "money" },
      { key: "expenses", label: "Expenses", type: "money" },
      {
        key: "profit",
        label: "Profit",
        type: "money",
        value: (row) => Number(row.collected) - Number(row.expenses)
      }
    ],
    summary(rows) {
      const collected = total(rows, "collected");
      const expenses = total(rows, "expenses");
      return [
        { label: "Collected", value: collected, type: "money" },
        { label: "Expenses", value: expenses, type: "money" },
        { label: "Profit", value: collected - expenses, type: "money" },
        {
          label: "Margin",
          value: collected ? `${Math.round(((collected - expenses) / collected) * 100)}%` : "—"
        }
      ];
    }
  },
  {
    slug: "payments-graph",
    title: "Billing Analysis",
    description: "Daily billed receipts for the selected period.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT to_char(p.paid_at, 'YYYY-MM-DD') AS day, COUNT(*) AS receipts,
          SUM(p.amount_paise) AS collected, SUM(p.total_paise) AS billed
        FROM payments p
        WHERE p.branch_id = ${branchId} AND p.status='paid'
          AND p.paid_at BETWEEN ${from}::date AND ${to}::date
        GROUP BY day ORDER BY day DESC`;
    },
    columns: [
      { key: "day", label: "Day", type: "date" },
      { key: "receipts", label: "Receipts" },
      { key: "collected", label: "Collected", type: "money" },
      { key: "billed", label: "Billed", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Receipts", value: total(rows, "receipts") },
        { label: "Collected", value: total(rows, "collected"), type: "money" },
        { label: "Billed", value: total(rows, "billed"), type: "money" }
      ];
    }
  },
  {
    slug: "sales-leaderboard",
    title: "Sales Leaderboard",
    description: "Receipts entered by each staff member.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT COALESCE(u.name, 'System') AS staff, COUNT(p.id) AS receipts,
          SUM(p.amount_paise) AS collected
        FROM payments p LEFT JOIN users u ON u.id=p.created_by
        WHERE p.branch_id = ${branchId} AND p.status='paid'
          AND p.paid_at BETWEEN ${from}::date AND ${to}::date
        GROUP BY u.id ORDER BY collected DESC`;
    },
    columns: [
      { key: "staff", label: "Staff" },
      { key: "receipts", label: "Receipts" },
      { key: "collected", label: "Collected", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Top seller", value: rows[0]?.staff ? String(rows[0].staff) : "—" },
        { label: "Receipts", value: total(rows, "receipts") },
        { label: "Collected", value: total(rows, "collected"), type: "money" }
      ];
    }
  },
  {
    slug: "daily-collection-analysis",
    title: "Daily Collection Analysis",
    description: "Collections, cancellations and receipt count by day.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT to_char(paid_at, 'YYYY-MM-DD') AS day, COUNT(*) AS receipts,
          SUM(CASE WHEN status='paid' THEN amount_paise ELSE 0 END) AS collected,
          SUM(CASE WHEN status='cancelled' THEN amount_paise ELSE 0 END) AS cancelled
        FROM payments
        WHERE branch_id = ${branchId}
          AND paid_at BETWEEN ${from}::date AND ${to}::date
        GROUP BY day ORDER BY day DESC`;
    },
    columns: [
      { key: "day", label: "Day", type: "date" },
      { key: "receipts", label: "Receipts" },
      { key: "collected", label: "Collected", type: "money" },
      { key: "cancelled", label: "Cancelled", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Collected", value: total(rows, "collected"), type: "money" },
        { label: "Cancelled", value: total(rows, "cancelled"), type: "money" },
        { label: "Days", value: rows.length }
      ];
    }
  },
  {
    slug: "pt-analysis",
    title: "PT Analysis",
    description: "Personal-training sessions and ratings by trainer.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT COALESCE(u.name, 'Unassigned') AS trainer, COUNT(*) AS sessions,
          ROUND(AVG(sf.rating), 1) AS avg_rating,
          SUM(CASE WHEN sf.status='open' THEN 1 ELSE 0 END) AS open,
          SUM(CASE WHEN sf.status='closed' THEN 1 ELSE 0 END) AS closed
        FROM session_feedback sf JOIN clients c ON c.id=sf.client_id LEFT JOIN users u ON u.id=sf.trainer_id
        WHERE c.branch_id = ${branchId}
          AND (sf.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        GROUP BY u.id ORDER BY sessions DESC`;
    },
    columns: [
      { key: "trainer", label: "Trainer" },
      { key: "sessions", label: "Sessions" },
      { key: "avg_rating", label: "Average rating" },
      { key: "open", label: "Open" },
      { key: "closed", label: "Closed" }
    ],
    summary(rows) {
      return [
        { label: "Sessions", value: total(rows, "sessions") },
        { label: "Trainers", value: rows.length },
        { label: "Open requests", value: total(rows, "open") }
      ];
    }
  },
  {
    slug: "tr-sales-leaderboard",
    title: "Leaderboard",
    description: "Members and sale value attributed to each trainer.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT u.name AS trainer, COUNT(DISTINCT s.client_id) AS clients,
          COUNT(s.id) AS subscriptions, SUM(s.total_amount_paise) AS value
        FROM subscriptions s JOIN users u ON u.id=s.trainer_id
        WHERE s.branch_id = ${branchId}
          AND s.start_date BETWEEN ${from}::date AND ${to}::date
        GROUP BY u.id ORDER BY value DESC`;
    },
    columns: [
      { key: "trainer", label: "Trainer" },
      { key: "clients", label: "Members" },
      { key: "subscriptions", label: "Subscriptions" },
      { key: "value", label: "Sale value", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Top trainer", value: rows[0]?.trainer ? String(rows[0].trainer) : "—" },
        { label: "Subscriptions", value: total(rows, "subscriptions") },
        { label: "Sale value", value: total(rows, "value"), type: "money" }
      ];
    }
  },
  {
    slug: "revenue-forecast",
    title: "Revenue Forecast",
    description: "Renewal value expected when active memberships end in the next 90 days.",
    group: "analysis",
    range: "future",
    span: 90,
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT to_char(s.end_date, 'YYYY-MM') AS month, COUNT(*) AS expiring,
          SUM(s.total_amount_paise) AS expected,
          SUM(CASE WHEN s.payment_status!='paid' THEN s.total_amount_paise ELSE 0 END) AS pending
        FROM subscriptions s
        WHERE s.branch_id = ${branchId} AND s.status='active'
          AND s.end_date BETWEEN ${from}::date AND ${to}::date
        GROUP BY month ORDER BY month`;
    },
    columns: [
      { key: "month", label: "Month" },
      { key: "expiring", label: "Expiring memberships" },
      { key: "expected", label: "Renewal value", type: "money" },
      { key: "pending", label: "Unpaid value", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Expected renewals", value: total(rows, "expiring") },
        { label: "Forecast value", value: total(rows, "expected"), type: "money" },
        { label: "Unpaid value", value: total(rows, "pending"), type: "money" }
      ];
    }
  },
  {
    slug: "measurement_list",
    title: "Weight Loss Analysis",
    description: "Recorded before-and-after transformations.",
    group: "analysis",
    range: "all",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone,
          u.name AS trainer_name, tr.weight_before, tr.weight_after, tr.notes, tr.created_at
        FROM transformation_records tr JOIN clients c ON c.id=tr.client_id LEFT JOIN users u ON u.id=tr.trainer_id
        WHERE c.branch_id = ${branchId}
          AND (tr.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ORDER BY tr.created_at DESC`;
    },
    columns: [
      { key: "client", label: "Member", type: "client" },
      { key: "trainer_name", label: "Trainer" },
      { key: "weight_before", label: "Before" },
      { key: "weight_after", label: "After" },
      { key: "notes", label: "Notes" },
      { key: "created_at", label: "Recorded", type: "date" }
    ],
    summary(rows) {
      return [
        { label: "Transformations", value: rows.length },
        { label: "Members", value: new Set(rows.map((row) => row.client_id)).size },
        {
          label: "Trainers",
          value: new Set(rows.map((row) => row.trainer_name).filter(Boolean)).size
        }
      ];
    }
  },
  {
    slug: "lead-source-analysis",
    title: "Lead Source Analysis",
    description: "Enquiry volume and expected value by lead source.",
    group: "analysis",
    build({ branchId, from, to }) {
      return Prisma.sql`SELECT COALESCE(e.source_enquiry, 'Unknown') AS source, COUNT(*) AS enquiries,
          SUM(CASE WHEN e.status='converted' THEN 1 ELSE 0 END) AS converted,
          SUM(e.expected_value_paise) AS expected
        FROM enquiries e
        WHERE e.branch_id = ${branchId}
          AND e.date BETWEEN ${from}::date AND ${to}::date
        GROUP BY source ORDER BY enquiries DESC`;
    },
    columns: [
      { key: "source", label: "Lead source" },
      { key: "enquiries", label: "Enquiries" },
      { key: "converted", label: "Converted" },
      { key: "expected", label: "Expected value", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Enquiries", value: total(rows, "enquiries") },
        { label: "Converted", value: total(rows, "converted") },
        { label: "Sources", value: rows.length }
      ];
    }
  },
  {
    slug: "multi-branch-analysis",
    title: "Branch Analysis",
    description: "Members, subscriptions, collections and expenses by branch.",
    group: "analysis",
    crossBranch: true,
    build({ from, to }) {
      return Prisma.sql`SELECT b.id, b.name,
          (SELECT COUNT(*) FROM clients c WHERE c.branch_id=b.id) AS members,
          (SELECT COUNT(*) FROM subscriptions s WHERE s.branch_id=b.id AND s.status='active') AS active_subs,
          (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.branch_id=b.id AND p.status='paid' AND p.paid_at BETWEEN ${from}::date AND ${to}::date) AS collected,
          (SELECT COALESCE(SUM(e.amount_paise),0) FROM expenses e WHERE e.branch_id=b.id AND e.date BETWEEN ${from}::date AND ${to}::date) AS expenses
        FROM branches b ORDER BY b.name`;
    },
    columns: [
      { key: "name", label: "Branch" },
      { key: "members", label: "Members" },
      { key: "active_subs", label: "Active subscriptions" },
      { key: "collected", label: "Collected", type: "money" },
      { key: "expenses", label: "Expenses", type: "money" },
      {
        key: "profit",
        label: "Net",
        type: "money",
        value: (row) => Number(row.collected) - Number(row.expenses)
      }
    ],
    summary(rows) {
      return [
        { label: "Branches", value: rows.length },
        { label: "Members", value: total(rows, "members") },
        { label: "Collected", value: total(rows, "collected"), type: "money" }
      ];
    }
  }
];
