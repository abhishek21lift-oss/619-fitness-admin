import { Prisma } from "../generated/prisma/client.js";
import type { ReportDefinition } from "./report.types.js";

function search(like: string | null, extra?: Prisma.Sql): Prisma.Sql {
  if (!like) return Prisma.empty;
  const extraMatch = extra ? Prisma.sql` OR ${extra}` : Prisma.empty;
  return Prisma.sql`AND (c.first_name ILIKE ${like} OR c.last_name ILIKE ${like} OR c.phone ILIKE ${like}${extraMatch})`;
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
