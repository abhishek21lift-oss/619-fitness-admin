import { Prisma } from "../generated/prisma/client.js";
import type { ReportColumn, ReportDefinition } from "./report.types.js";

function search(like: string | null, extra?: Prisma.Sql): Prisma.Sql {
  if (!like) return Prisma.empty;
  const extraMatch = extra ? Prisma.sql` OR ${extra}` : Prisma.empty;
  return Prisma.sql`AND (c.first_name ILIKE ${like} OR c.last_name ILIKE ${like} OR c.phone ILIKE ${like}${extraMatch})`;
}

const EVENT_CONFIG = {
  cancel: {
    slug: "cancel-subs-register",
    title: "Cancel Subscription Register",
    description: "Cancelled memberships with the recorded reason and fee."
  },
  transfer: {
    slug: "transfer-subs-register",
    title: "Transfer Register",
    description: "Subscriptions transferred between members."
  },
  freeze: {
    slug: "freeze-subs-register",
    title: "Freeze Register",
    description: "Membership freezes with the frozen period."
  },
  upgrade: {
    slug: "upgrade-register",
    title: "Upgrade Register",
    description: "Plan upgrades with the new plan and amount."
  },
  extend: {
    slug: "extend-subs-register",
    title: "Extension Register",
    description: "Membership extensions with added days and amount."
  },
  downgrade: {
    slug: "downgrade-subs-register",
    title: "Downgrade Register",
    description: "Plan downgrades with the new plan and amount."
  }
} as const;

function eventRegister(type: keyof typeof EVENT_CONFIG): ReportDefinition {
  const columns: ReportColumn[] = [
    { key: "client", label: "Member", type: "client" },
    { key: "plan_name", label: "Plan" },
    ...(type === "transfer" ? [{ key: "to_client", label: "Transferred to" }] : []),
    ...(type === "upgrade" || type === "downgrade"
      ? [{ key: "new_plan_name", label: "New plan" }]
      : []),
    ...(type === "freeze" || type === "extend"
      ? [
          { key: "from_date", label: "From", type: "date" as const },
          { key: "to_date", label: "To", type: "date" as const },
          { key: "days", label: "Days" }
        ]
      : []),
    { key: "amount_paise", label: "Amount", type: "money" },
    { key: "fee_paise", label: "Fee", type: "money" },
    { key: "reason", label: "Reason" },
    { key: "created_at", label: "Recorded", type: "datetime" }
  ];

  return {
    ...EVENT_CONFIG[type],
    group: "registers",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT e.id, e.from_date, e.to_date, e.days, COALESCE(e.amount_paise, 0) AS amount_paise,
          COALESCE(e.fee_paise, 0) AS fee_paise, e.reason, e.created_at, s.code, s.start_date, s.end_date,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone,
          pl.name AS plan_name, np.name AS new_plan_name,
          TRIM(nc.first_name || ' ' || COALESCE(nc.last_name, '')) AS to_client
        FROM subscription_events e JOIN subscriptions s ON s.id=e.subscription_id JOIN clients c ON c.id=s.client_id
        JOIN membership_plans pl ON pl.id=s.plan_id LEFT JOIN membership_plans np ON np.id=e.new_plan_id
        LEFT JOIN clients nc ON nc.id=e.new_client_id
        WHERE s.branch_id = ${branchId} AND e.type = ${type}
          AND (e.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`s.code ILIKE ${like}`)}
        ORDER BY e.created_at DESC LIMIT 1000`;
    },
    columns,
    summary(rows) {
      return [
        { label: "Records", value: rows.length },
        {
          label: "Amount",
          value: rows.reduce((total, row) => total + Number(row.amount_paise), 0),
          type: "money"
        },
        {
          label: "Fees",
          value: rows.reduce((total, row) => total + Number(row.fee_paise), 0),
          type: "money"
        }
      ];
    }
  };
}

export const REGISTERS: ReportDefinition[] = [
  {
    slug: "gym-collection-report",
    title: "Collection Report",
    description: "Every receipt recorded in the selected period, with mode and status.",
    group: "registers",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT p.id, p.receipt_no, p.invoice_no, p.paid_at, p.mode, p.total_paise, p.amount_paise, p.status,
          p.cgst_paise, p.sgst_paise, c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
        FROM payments p JOIN clients c ON c.id=p.client_id
        LEFT JOIN subscriptions s ON s.id=p.subscription_id LEFT JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE p.branch_id = ${branchId} AND p.paid_at BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`p.receipt_no ILIKE ${like}`)}
        ORDER BY p.paid_at DESC, p.id DESC LIMIT 1000`;
    },
    columns: [
      { key: "receipt_no", label: "Receipt" },
      { key: "invoice_no", label: "Invoice" },
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" },
      { key: "paid_at", label: "Date", type: "date" },
      { key: "mode", label: "Mode" },
      { key: "total_paise", label: "Bill total", type: "money" },
      { key: "amount_paise", label: "Paid", type: "money" },
      { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Receipts", value: rows.length },
        {
          label: "Collected",
          value: rows
            .filter((row) => row.status === "paid")
            .reduce((total, row) => total + Number(row.amount_paise), 0),
          type: "money"
        },
        {
          label: "Billed",
          value: rows.reduce((total, row) => total + Number(row.total_paise), 0),
          type: "money"
        },
        {
          label: "Cancelled",
          value: rows.filter((row) => row.status === "cancelled").length
        }
      ];
    }
  },
  {
    slug: "sales-resgister",
    title: "Subscriptions Register",
    description: "Membership sales with plan, period, billed amount and collected balance.",
    group: "registers",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status, s.payment_status,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name,
          (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled') AS paid_paise
        FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE s.branch_id = ${branchId} AND s.start_date BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`s.code ILIKE ${like}`)}
        ORDER BY s.start_date DESC, s.id DESC LIMIT 1000`;
    },
    columns: [
      { key: "code", label: "Subscription" },
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" },
      { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "End", type: "date" },
      { key: "total_amount_paise", label: "Total", type: "money" },
      { key: "paid_paise", label: "Paid", type: "money" },
      {
        key: "balance",
        label: "Balance",
        type: "money",
        value: (row) => Math.max(0, Number(row.total_amount_paise) - Number(row.paid_paise))
      },
      { key: "status", label: "Status", type: "badge" },
      { key: "payment_status", label: "Payment", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Subscriptions", value: rows.length },
        {
          label: "Sale value",
          value: rows.reduce((total, row) => total + Number(row.total_amount_paise), 0),
          type: "money"
        },
        {
          label: "Collected",
          value: rows.reduce((total, row) => total + Number(row.paid_paise), 0),
          type: "money"
        },
        {
          label: "Balance",
          value: rows.reduce(
            (total, row) =>
              total + Math.max(0, Number(row.total_amount_paise) - Number(row.paid_paise)),
            0
          ),
          type: "money"
        }
      ];
    }
  },
  {
    slug: "cash-payment-register",
    title: "Cash Register",
    description: "Cash receipts recorded in the selected period.",
    group: "registers",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT p.id, p.receipt_no, p.paid_at, p.total_paise, p.amount_paise, p.status,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
        FROM payments p JOIN clients c ON c.id=p.client_id
        LEFT JOIN subscriptions s ON s.id=p.subscription_id LEFT JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE p.branch_id = ${branchId} AND p.mode='Cash' AND p.paid_at BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`p.receipt_no ILIKE ${like}`)}
        ORDER BY p.paid_at DESC LIMIT 1000`;
    },
    columns: [
      { key: "receipt_no", label: "Receipt" },
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" },
      { key: "paid_at", label: "Date", type: "date" },
      { key: "total_paise", label: "Bill total", type: "money" },
      { key: "amount_paise", label: "Cash received", type: "money" },
      { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      return [
        {
          label: "Cash receipts",
          value: rows.filter((row) => row.status === "paid").length
        },
        {
          label: "Cash collected",
          value: rows
            .filter((row) => row.status === "paid")
            .reduce((total, row) => total + Number(row.amount_paise), 0),
          type: "money"
        },
        {
          label: "Cancelled",
          value: rows.filter((row) => row.status === "cancelled").length
        }
      ];
    }
  },
  {
    slug: "pt-register",
    title: "Session Register",
    description: "Personal-training session feedback and requests, newest first.",
    group: "registers",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT sf.id, sf.rating, sf.comments, sf.status, sf.created_at,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, u.name AS trainer_name
        FROM session_feedback sf JOIN clients c ON c.id=sf.client_id LEFT JOIN users u ON u.id=sf.trainer_id
        WHERE c.branch_id = ${branchId}
          AND (sf.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`u.name ILIKE ${like}`)}
        ORDER BY sf.created_at DESC LIMIT 1000`;
    },
    columns: [
      { key: "client", label: "Member", type: "client" },
      { key: "trainer_name", label: "Trainer" },
      { key: "rating", label: "Rating", type: "number" },
      { key: "comments", label: "Comments" },
      { key: "status", label: "Status", type: "badge" },
      { key: "created_at", label: "Recorded", type: "datetime" }
    ],
    summary(rows) {
      return [
        { label: "Sessions", value: rows.length },
        {
          label: "Average rating",
          value: rows.length
            ? (rows.reduce((total, row) => total + Number(row.rating), 0) / rows.length).toFixed(1)
            : "—"
        },
        { label: "Open requests", value: rows.filter((row) => row.status === "open").length }
      ];
    }
  },
  {
    slug: "recorded_session",
    title: "Recorded Session Register",
    description: "Closed personal-training sessions with feedback.",
    group: "registers",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT sf.id, sf.rating, sf.comments, sf.status, sf.created_at,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, u.name AS trainer_name
        FROM session_feedback sf JOIN clients c ON c.id=sf.client_id LEFT JOIN users u ON u.id=sf.trainer_id
        WHERE c.branch_id = ${branchId} AND sf.status='closed'
          AND (sf.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`u.name ILIKE ${like}`)}
        ORDER BY sf.created_at DESC LIMIT 1000`;
    },
    columns: [
      { key: "client", label: "Member", type: "client" },
      { key: "trainer_name", label: "Trainer" },
      { key: "rating", label: "Rating", type: "number" },
      { key: "comments", label: "Comments" },
      { key: "created_at", label: "Recorded", type: "datetime" }
    ],
    summary(rows) {
      return [
        { label: "Recorded sessions", value: rows.length },
        {
          label: "Average rating",
          value: rows.length
            ? (rows.reduce((total, row) => total + Number(row.rating), 0) / rows.length).toFixed(1)
            : "—"
        }
      ];
    }
  },
  {
    slug: "delete-pt-register",
    title: "Deleted Session Register",
    description:
      "Session records removed from the active register. Delete a session from Session Requests & Feedbacks.",
    group: "registers",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT sf.id, sf.rating, sf.comments, sf.status, sf.created_at,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, u.name AS trainer_name
        FROM session_feedback sf JOIN clients c ON c.id=sf.client_id LEFT JOIN users u ON u.id=sf.trainer_id
        WHERE c.branch_id = ${branchId} AND sf.status='deleted'
          AND (sf.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`u.name ILIKE ${like}`)}
        ORDER BY sf.created_at DESC LIMIT 1000`;
    },
    columns: [
      { key: "client", label: "Member", type: "client" },
      { key: "trainer_name", label: "Trainer" },
      { key: "rating", label: "Rating", type: "number" },
      { key: "comments", label: "Comments" },
      { key: "created_at", label: "Deleted on", type: "datetime" }
    ],
    summary(rows) {
      return [{ label: "Deleted sessions", value: rows.length }];
    }
  },
  {
    slug: "coupon-code-register",
    title: "Coupon Code Register",
    description: "Coupon codes, their value, validity and redemption count.",
    group: "registers",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT * FROM coupons
        WHERE branch_id = ${branchId}
          AND (created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ${like ? Prisma.sql`AND (code ILIKE ${like} OR name ILIKE ${like})` : Prisma.empty}
        ORDER BY id DESC LIMIT 1000`;
    },
    columns: [
      { key: "code", label: "Coupon code" },
      { key: "name", label: "Name" },
      { key: "type", label: "Type" },
      { key: "value", label: "Value", type: "text" },
      { key: "valid_from", label: "Valid from", type: "date" },
      { key: "valid_to", label: "Valid to", type: "date" },
      { key: "used_count", label: "Used" },
      { key: "usage_limit", label: "Limit" },
      {
        key: "active",
        label: "Status",
        type: "badge",
        value: (row) => (row.active ? "active" : "inactive")
      }
    ],
    summary(rows) {
      return [
        { label: "Coupons", value: rows.length },
        {
          label: "Redemptions",
          value: rows.reduce((total, row) => total + Number(row.used_count), 0)
        },
        { label: "Active", value: rows.filter((row) => row.active).length }
      ];
    }
  },
  {
    slug: "expiry-membership-resgister",
    title: "Expired Membership Register",
    description: "Memberships whose end date has passed. Renew from the member profile.",
    group: "registers",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status, s.payment_status,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name,
          (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled') AS paid_paise
        FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE s.branch_id = ${branchId} AND s.end_date BETWEEN ${from}::date AND ${to}::date
          AND s.status NOT IN ('cancelled','deleted') AND c.status!='deleted'
        ${search(like, Prisma.sql`s.code ILIKE ${like}`)}
        ORDER BY s.end_date DESC LIMIT 1000`;
    },
    columns: [
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" },
      { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "Expired on", type: "date" },
      { key: "total_amount_paise", label: "Total", type: "money" },
      { key: "paid_paise", label: "Paid", type: "money" },
      { key: "status", label: "Status", type: "badge" },
      { key: "payment_status", label: "Payment", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Expired memberships", value: rows.length },
        {
          label: "Sale value",
          value: rows.reduce((total, row) => total + Number(row.total_amount_paise), 0),
          type: "money"
        },
        {
          label: "Outstanding",
          value: rows.reduce(
            (total, row) =>
              total + Math.max(0, Number(row.total_amount_paise) - Number(row.paid_paise)),
            0
          ),
          type: "money"
        }
      ];
    }
  },
  {
    slug: "expiry-membership-resgister-future",
    title: "Expired Session Register",
    description: "Memberships that expire in the next 30 days. These still have remaining sessions.",
    group: "registers",
    range: "future",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.sessions_total,
          s.sessions_used, s.status, s.payment_status,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
        FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE s.branch_id = ${branchId} AND s.end_date BETWEEN ${from}::date AND ${to}::date
          AND s.status NOT IN ('cancelled','deleted') AND c.status!='deleted'
        ${search(like, Prisma.sql`s.code ILIKE ${like}`)}
        ORDER BY s.end_date LIMIT 1000`;
    },
    columns: [
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" },
      { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "Ends", type: "date" },
      { key: "sessions_used", label: "Sessions used" },
      { key: "sessions_total", label: "Sessions total" },
      { key: "total_amount_paise", label: "Total", type: "money" },
      { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Expiring soon", value: rows.length },
        {
          label: "Remaining sessions",
          value: rows.reduce(
            (total, row) =>
              total +
              Math.max(0, Number(row.sessions_total ?? 0) - Number(row.sessions_used ?? 0)),
            0
          )
        }
      ];
    }
  },
  {
    slug: "balance-due-register",
    title: "Balance Due Register",
    description: "Subscriptions with an outstanding balance, based on recorded receipts.",
    group: "registers",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.payment_status,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name,
          (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled') AS paid_paise,
          (SELECT MIN(p.next_due_date) FROM payments p WHERE p.subscription_id=s.id AND p.next_due_date IS NOT NULL) AS next_due_date
        FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE s.branch_id = ${branchId} AND s.status NOT IN ('cancelled','deleted') AND s.end_date BETWEEN ${from}::date AND ${to}::date
          AND s.total_amount_paise > (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled')
        ${search(like, Prisma.sql`s.code ILIKE ${like}`)}
        ORDER BY s.end_date DESC LIMIT 1000`;
    },
    columns: [
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" },
      { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "End", type: "date" },
      { key: "next_due_date", label: "Balance due date", type: "date" },
      { key: "total_amount_paise", label: "Total bill", type: "money" },
      { key: "paid_paise", label: "Paid", type: "money" },
      {
        key: "balance",
        label: "Balance",
        type: "money",
        value: (row) => Math.max(0, Number(row.total_amount_paise) - Number(row.paid_paise))
      },
      { key: "payment_status", label: "Payment", type: "badge" }
    ],
    summary(rows) {
      const balances = rows.map((row) =>
        Math.max(0, Number(row.total_amount_paise) - Number(row.paid_paise))
      );
      return [
        { label: "Members in arrears", value: rows.length },
        {
          label: "Total balance",
          value: balances.reduce((total, balance) => total + balance, 0),
          type: "money"
        },
        { label: "Largest balance", value: Math.max(0, ...balances), type: "money" }
      ];
    }
  },
  {
    slug: "gst-register",
    title: "TAX Register",
    description: "Receipts that include CGST or SGST.",
    group: "registers",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT p.id, p.receipt_no, p.invoice_no, p.paid_at, p.total_paise, p.cgst_paise, p.sgst_paise, p.status,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone
        FROM payments p JOIN clients c ON c.id=p.client_id
        WHERE p.branch_id = ${branchId} AND p.paid_at BETWEEN ${from}::date AND ${to}::date AND (p.cgst_paise+p.sgst_paise) > 0
        ${search(like, Prisma.sql`p.receipt_no ILIKE ${like}`)}
        ORDER BY p.paid_at DESC LIMIT 1000`;
    },
    columns: [
      { key: "receipt_no", label: "Receipt" },
      { key: "invoice_no", label: "Invoice" },
      { key: "client", label: "Member", type: "client" },
      { key: "paid_at", label: "Date", type: "date" },
      { key: "total_paise", label: "Total", type: "money" },
      { key: "cgst_paise", label: "CGST", type: "money" },
      { key: "sgst_paise", label: "SGST", type: "money" },
      {
        key: "tax",
        label: "Total tax",
        type: "money",
        value: (row) => Number(row.cgst_paise) + Number(row.sgst_paise)
      },
      { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      const cgst = rows.reduce((total, row) => total + Number(row.cgst_paise), 0);
      const sgst = rows.reduce((total, row) => total + Number(row.sgst_paise), 0);
      return [
        { label: "Tax receipts", value: rows.length },
        { label: "CGST", value: cgst, type: "money" },
        { label: "SGST", value: sgst, type: "money" },
        { label: "Total tax", value: cgst + sgst, type: "money" }
      ];
    }
  },
  {
    slug: "write-off-register",
    title: "Write Off Register",
    description: "Balances written off by the front desk.",
    group: "registers",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT w.date, w.amount_paise, w.reason, c.id AS client_id, c.code AS client_code,
          c.first_name, c.last_name, c.phone, u.name AS created_by_name
        FROM write_offs w LEFT JOIN clients c ON c.id=w.client_id LEFT JOIN users u ON u.id=w.created_by
        WHERE w.branch_id = ${branchId} AND w.date BETWEEN ${from}::date AND ${to}::date
        ${search(like)}
        ORDER BY w.date DESC LIMIT 1000`;
    },
    columns: [
      { key: "date", label: "Date", type: "date" },
      { key: "client", label: "Member", type: "client" },
      { key: "amount_paise", label: "Written off", type: "money" },
      { key: "reason", label: "Reason" },
      { key: "created_by_name", label: "Recorded by" }
    ],
    summary(rows) {
      return [
        { label: "Write offs", value: rows.length },
        {
          label: "Total written off",
          value: rows.reduce((total, row) => total + Number(row.amount_paise), 0),
          type: "money"
        }
      ];
    }
  },
  {
    slug: "deleted-subs-register",
    title: "Deleted Subscription Register",
    description: "Subscriptions belonging to deleted members, or individually marked deleted.",
    group: "registers",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status,
          c.status AS client_status, c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone,
          pl.name AS plan_name
        FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE s.branch_id = ${branchId} AND (s.status='deleted' OR c.status='deleted')
          AND s.start_date BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`s.code ILIKE ${like}`)}
        ORDER BY s.start_date DESC LIMIT 1000`;
    },
    columns: [
      { key: "code", label: "Subscription" },
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" },
      { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "End", type: "date" },
      { key: "total_amount_paise", label: "Total", type: "money" },
      { key: "status", label: "Subscription", type: "badge" },
      { key: "client_status", label: "Member", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Deleted subscriptions", value: rows.length },
        {
          label: "Value",
          value: rows.reduce((total, row) => total + Number(row.total_amount_paise), 0),
          type: "money"
        }
      ];
    }
  },
  {
    slug: "trial-subs-register",
    title: "Trial Register",
    description: "Subscriptions sold on free-trial plans.",
    group: "registers",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status, s.payment_status,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
        FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE s.branch_id = ${branchId} AND pl.is_free_trial = true
          AND s.start_date BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`s.code ILIKE ${like}`)}
        ORDER BY s.start_date DESC LIMIT 1000`;
    },
    columns: [
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Trial plan" },
      { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "End", type: "date" },
      { key: "total_amount_paise", label: "Value", type: "money" },
      { key: "status", label: "Status", type: "badge" },
      { key: "payment_status", label: "Payment", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Trials", value: rows.length },
        { label: "Active trials", value: rows.filter((row) => row.status === "active").length },
        {
          label: "Converted / other",
          value: rows.filter((row) => row.status !== "active").length
        }
      ];
    }
  },
  ...(["cancel", "transfer", "freeze", "upgrade", "extend", "downgrade"] as const).map(
    eventRegister
  ),
  {
    slug: "course-my-orders",
    title: "Course Orders",
    description:
      "Program enrolments. Course fees are collected at the front desk and are not linked to a payment gateway.",
    group: "registers",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT pm.id, (pm.joined_at AT TIME ZONE 'Asia/Kolkata')::date AS joined_at,
          p.name AS program_name, p.start_date, p.end_date, p.price_paise,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone,
          CASE WHEN p.price_paise=0 THEN 'free' ELSE 'not_collected' END AS fee_status
        FROM program_members pm JOIN programs p ON p.id=pm.program_id JOIN clients c ON c.id=pm.client_id
        WHERE p.branch_id = ${branchId}
          AND (pm.joined_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`p.name ILIKE ${like}`)}
        ORDER BY pm.joined_at DESC LIMIT 1000`;
    },
    columns: [
      { key: "joined_at", label: "Invoice date", type: "date" },
      { key: "client", label: "Member", type: "client" },
      { key: "program_name", label: "Course" },
      { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "Validity", type: "date" },
      { key: "price_paise", label: "Sale amount", type: "money" },
      { key: "fee_status", label: "Payment status", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Course orders", value: rows.length },
        {
          label: "Recorded value",
          value: rows.reduce((total, row) => total + Number(row.price_paise), 0),
          type: "money"
        },
        {
          label: "Free enrolments",
          value: rows.filter((row) => Number(row.price_paise) === 0).length
        }
      ];
    }
  },
  {
    slug: "updated-receipt-register",
    title: "Receipt Register Log",
    description: "Receipts ordered by the time they were entered into the system.",
    group: "registers",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT p.id, p.receipt_no, p.invoice_no, p.paid_at, p.created_at, p.mode, p.total_paise,
          p.amount_paise, p.status, c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone,
          pl.name AS plan_name
        FROM payments p JOIN clients c ON c.id=p.client_id
        LEFT JOIN subscriptions s ON s.id=p.subscription_id LEFT JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE p.branch_id = ${branchId}
          AND (p.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
        ${search(like, Prisma.sql`p.receipt_no ILIKE ${like}`)}
        ORDER BY p.created_at DESC LIMIT 1000`;
    },
    columns: [
      { key: "invoice_no", label: "Invoice" },
      { key: "receipt_no", label: "Receipt" },
      { key: "paid_at", label: "Receipt date", type: "date" },
      { key: "created_at", label: "Created", type: "datetime" },
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" },
      { key: "mode", label: "Mode" },
      { key: "total_paise", label: "Bill total", type: "money" },
      { key: "amount_paise", label: "Paid", type: "money" },
      { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Receipts", value: rows.length },
        {
          label: "Paid total",
          value: rows
            .filter((row) => row.status === "paid")
            .reduce((total, row) => total + Number(row.amount_paise), 0),
          type: "money"
        }
      ];
    }
  },
  {
    slug: "recurring-subs-register",
    title: "Recurring Payments Register",
    description: "Subscriptions with an outstanding balance and their next recorded due date.",
    group: "registers",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return Prisma.sql`SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status, s.payment_status,
          to_char(s.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS created_at,
          c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name,
          (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled') AS paid_paise,
          (SELECT MIN(p.next_due_date) FROM payments p WHERE p.subscription_id=s.id AND p.next_due_date IS NOT NULL) AS next_due_date
        FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
        WHERE s.branch_id = ${branchId} AND s.status NOT IN ('cancelled','deleted') AND s.end_date BETWEEN ${from}::date AND ${to}::date
          AND (s.payment_status IN ('pending','partial') OR s.total_amount_paise > (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled'))
        ${search(like, Prisma.sql`s.code ILIKE ${like}`)}
        ORDER BY s.end_date DESC LIMIT 1000`;
    },
    columns: [
      { key: "client", label: "Member", type: "client" },
      { key: "created_at", label: "Purchase date", type: "date" },
      { key: "plan_name", label: "Plan" },
      { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "End", type: "date" },
      { key: "status", label: "Plan status", type: "badge" },
      { key: "total_amount_paise", label: "Total price", type: "money" },
      {
        key: "balance",
        label: "Balance",
        type: "money",
        value: (row) => Math.max(0, Number(row.total_amount_paise) - Number(row.paid_paise))
      },
      { key: "paid_paise", label: "Paid", type: "money" },
      { key: "next_due_date", label: "Next due date", type: "date" }
    ],
    summary(rows) {
      return [
        { label: "Recurring plans", value: rows.length },
        {
          label: "Outstanding",
          value: rows.reduce(
            (total, row) =>
              total + Math.max(0, Number(row.total_amount_paise) - Number(row.paid_paise)),
            0
          ),
          type: "money"
        }
      ];
    }
  }
];
