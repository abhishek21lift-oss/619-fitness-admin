const CLIENT_SEARCH = "(c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ?)";

const memberColumns = [
  { key: "client_code", label: "Member code" },
  { key: "first_name", label: "First name" },
  { key: "last_name", label: "Last name" },
  { key: "phone", label: "Mobile" }
];

export const REGISTERS = [
  {
    path: "/gym-collection-report/",
    title: "Collection Report",
    description: "Every receipt recorded in the selected period, with mode and status.",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT p.id, p.receipt_no, p.invoice_no, p.paid_at, p.mode, p.total_paise, p.amount_paise, p.status,
            p.cgst_paise, p.sgst_paise, c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
          FROM payments p JOIN clients c ON c.id=p.client_id
          LEFT JOIN subscriptions s ON s.id=p.subscription_id LEFT JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE p.branch_id=? AND substr(p.paid_at,1,10) BETWEEN ? AND ?
          ${like ? `AND (${CLIENT_SEARCH} OR p.receipt_no LIKE ?)` : ""}
          ORDER BY p.paid_at DESC, p.id DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "receipt_no", label: "Receipt" }, { key: "invoice_no", label: "Invoice" },
      { key: "client", label: "Member", type: "client" }, { key: "plan_name", label: "Plan" },
      { key: "paid_at", label: "Date", type: "date" }, { key: "mode", label: "Mode" },
      { key: "total_paise", label: "Bill total", type: "money" }, { key: "amount_paise", label: "Paid", type: "money" },
      { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Receipts", value: rows.length },
        { label: "Collected", value: rows.filter((r) => r.status === "paid").reduce((n, r) => n + r.amount_paise, 0), type: "money" },
        { label: "Billed", value: rows.reduce((n, r) => n + r.total_paise, 0), type: "money" },
        { label: "Cancelled", value: rows.filter((r) => r.status === "cancelled").length }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/sales-resgister/",
    title: "Subscriptions Register",
    description: "Membership sales with plan, period, billed amount and collected balance.",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status, s.payment_status,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name,
            (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled') AS paid_paise
          FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE s.branch_id=? AND s.start_date BETWEEN ? AND ? ${like ? `AND (${CLIENT_SEARCH} OR s.code LIKE ?)` : ""}
          ORDER BY s.start_date DESC, s.id DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "code", label: "Subscription" }, { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" }, { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "End", type: "date" }, { key: "total_amount_paise", label: "Total", type: "money" },
      { key: "paid_paise", label: "Paid", type: "money" },
      { key: "balance", label: "Balance", type: "money", value: (r) => Math.max(0, r.total_amount_paise - r.paid_paise) },
      { key: "status", label: "Status", type: "badge" }, { key: "payment_status", label: "Payment", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Subscriptions", value: rows.length },
        { label: "Sale value", value: rows.reduce((n, r) => n + r.total_amount_paise, 0), type: "money" },
        { label: "Collected", value: rows.reduce((n, r) => n + r.paid_paise, 0), type: "money" },
        { label: "Balance", value: rows.reduce((n, r) => n + Math.max(0, r.total_amount_paise - r.paid_paise), 0), type: "money" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/cash-payment-register/",
    title: "Cash Register",
    description: "Cash receipts recorded in the selected period.",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT p.id, p.receipt_no, p.paid_at, p.total_paise, p.amount_paise, p.status,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
          FROM payments p JOIN clients c ON c.id=p.client_id
          LEFT JOIN subscriptions s ON s.id=p.subscription_id LEFT JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE p.branch_id=? AND p.mode='Cash' AND substr(p.paid_at,1,10) BETWEEN ? AND ?
          ${like ? `AND (${CLIENT_SEARCH} OR p.receipt_no LIKE ?)` : ""}
          ORDER BY p.paid_at DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "receipt_no", label: "Receipt" }, { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" }, { key: "paid_at", label: "Date", type: "date" },
      { key: "total_paise", label: "Bill total", type: "money" }, { key: "amount_paise", label: "Cash received", type: "money" },
      { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Cash receipts", value: rows.filter((r) => r.status === "paid").length },
        { label: "Cash collected", value: rows.filter((r) => r.status === "paid").reduce((n, r) => n + r.amount_paise, 0), type: "money" },
        { label: "Cancelled", value: rows.filter((r) => r.status === "cancelled").length }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/pt-register/",
    title: "Session Register",
    description: "Personal-training session feedback and requests, newest first.",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT sf.*, c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, u.name AS trainer_name
          FROM session_feedback sf JOIN clients c ON c.id=sf.client_id LEFT JOIN users u ON u.id=sf.trainer_id
          WHERE c.branch_id=? AND substr(sf.created_at,1,10) BETWEEN ? AND ?
          ${like ? `AND (${CLIENT_SEARCH} OR u.name LIKE ?)` : ""}
          ORDER BY sf.created_at DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "client", label: "Member", type: "client" }, { key: "trainer_name", label: "Trainer" },
      { key: "rating", label: "Rating", type: "number" }, { key: "comments", label: "Comments" },
      { key: "status", label: "Status", type: "badge" }, { key: "created_at", label: "Recorded", type: "datetime" }
    ],
    summary(rows) {
      return [
        { label: "Sessions", value: rows.length },
        { label: "Average rating", value: rows.length ? (rows.reduce((n, r) => n + r.rating, 0) / rows.length).toFixed(1) : "—" },
        { label: "Open requests", value: rows.filter((r) => r.status === "open").length }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/recorded_session/",
    title: "Recorded Session Register",
    description: "Closed personal-training sessions with feedback.",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT sf.*, c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, u.name AS trainer_name
          FROM session_feedback sf JOIN clients c ON c.id=sf.client_id LEFT JOIN users u ON u.id=sf.trainer_id
          WHERE c.branch_id=? AND sf.status='closed' AND substr(sf.created_at,1,10) BETWEEN ? AND ?
          ${like ? `AND (${CLIENT_SEARCH} OR u.name LIKE ?)` : ""}
          ORDER BY sf.created_at DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "client", label: "Member", type: "client" }, { key: "trainer_name", label: "Trainer" },
      { key: "rating", label: "Rating", type: "number" }, { key: "comments", label: "Comments" },
      { key: "created_at", label: "Recorded", type: "datetime" }
    ],
    summary(rows) {
      return [
        { label: "Recorded sessions", value: rows.length },
        { label: "Average rating", value: rows.length ? (rows.reduce((n, r) => n + r.rating, 0) / rows.length).toFixed(1) : "—" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/delete-pt-register/",
    title: "Deleted Session Register",
    description: "Session records removed from the active register. Delete a session from Session Requests & Feedbacks.",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT sf.*, c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, u.name AS trainer_name
          FROM session_feedback sf JOIN clients c ON c.id=sf.client_id LEFT JOIN users u ON u.id=sf.trainer_id
          WHERE c.branch_id=? AND sf.status='deleted' AND substr(sf.created_at,1,10) BETWEEN ? AND ?
          ${like ? `AND (${CLIENT_SEARCH} OR u.name LIKE ?)` : ""}
          ORDER BY sf.created_at DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "client", label: "Member", type: "client" }, { key: "trainer_name", label: "Trainer" },
      { key: "rating", label: "Rating", type: "number" }, { key: "comments", label: "Comments" },
      { key: "created_at", label: "Deleted on", type: "datetime" }
    ],
    summary(rows) {
      return [{ label: "Deleted sessions", value: rows.length }];
    }
  },
  {
    path: "/merchant/fitness-center/customers/coupon-code-register/",
    title: "Coupon Code Register",
    description: "Coupon codes, their value, validity and redemption count.",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT * FROM coupons WHERE branch_id=? AND substr(created_at,1,10) BETWEEN ? AND ?
          ${like ? "AND (code LIKE ? OR name LIKE ?)" : ""} ORDER BY id DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "code", label: "Coupon code" }, { key: "name", label: "Name" },
      { key: "type", label: "Type" }, { key: "value", label: "Value", type: "text" },
      { key: "valid_from", label: "Valid from", type: "date" }, { key: "valid_to", label: "Valid to", type: "date" },
      { key: "used_count", label: "Used" }, { key: "usage_limit", label: "Limit" },
      { key: "active", label: "Status", type: "badge", value: (r) => (r.active ? "active" : "inactive") }
    ],
    summary(rows) {
      return [
        { label: "Coupons", value: rows.length },
        { label: "Redemptions", value: rows.reduce((n, r) => n + r.used_count, 0) },
        { label: "Active", value: rows.filter((r) => r.active).length }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/expiry-membership-resgister/",
    title: "Expired Membership Register",
    description: "Memberships whose end date has passed. Renew from the member profile.",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status, s.payment_status,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name,
            (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled') AS paid_paise
          FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE s.branch_id=? AND s.end_date BETWEEN ? AND ? AND s.status NOT IN ('cancelled','deleted') AND c.status!='deleted'
          ${like ? `AND (${CLIENT_SEARCH} OR s.code LIKE ?)` : ""}
          ORDER BY s.end_date DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "client", label: "Member", type: "client" }, { key: "plan_name", label: "Plan" },
      { key: "start_date", label: "Start", type: "date" }, { key: "end_date", label: "Expired on", type: "date" },
      { key: "total_amount_paise", label: "Total", type: "money" }, { key: "paid_paise", label: "Paid", type: "money" },
      { key: "status", label: "Status", type: "badge" }, { key: "payment_status", label: "Payment", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Expired memberships", value: rows.length },
        { label: "Sale value", value: rows.reduce((n, r) => n + r.total_amount_paise, 0), type: "money" },
        { label: "Outstanding", value: rows.reduce((n, r) => n + Math.max(0, r.total_amount_paise - r.paid_paise), 0), type: "money" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/expiry-membership-resgister-future/",
    title: "Expired Session Register",
    description: "Memberships that expire in the next 30 days. These still have remaining sessions.",
    range: "future",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.sessions_total, s.sessions_used, s.status, s.payment_status,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
          FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE s.branch_id=? AND s.end_date BETWEEN ? AND ? AND s.status NOT IN ('cancelled','deleted') AND c.status!='deleted'
          ${like ? `AND (${CLIENT_SEARCH} OR s.code LIKE ?)` : ""}
          ORDER BY s.end_date LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "client", label: "Member", type: "client" }, { key: "plan_name", label: "Plan" },
      { key: "start_date", label: "Start", type: "date" }, { key: "end_date", label: "Ends", type: "date" },
      { key: "sessions_used", label: "Sessions used" }, { key: "sessions_total", label: "Sessions total" },
      { key: "total_amount_paise", label: "Total", type: "money" }, { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Expiring soon", value: rows.length },
        { label: "Remaining sessions", value: rows.reduce((n, r) => n + Math.max(0, (r.sessions_total || 0) - (r.sessions_used || 0)), 0) }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/balance-due-register/",
    title: "Balance Due Register",
    description: "Subscriptions with an outstanding balance, based on recorded receipts.",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.payment_status,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name,
            (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled') AS paid_paise,
            (SELECT MIN(p.next_due_date) FROM payments p WHERE p.subscription_id=s.id AND p.next_due_date IS NOT NULL) AS next_due_date
          FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE s.branch_id=? AND s.status NOT IN ('cancelled','deleted') AND s.end_date BETWEEN ? AND ?
            AND s.total_amount_paise > (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled')
          ${like ? `AND (${CLIENT_SEARCH} OR s.code LIKE ?)` : ""}
          ORDER BY s.end_date DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "client", label: "Member", type: "client" }, { key: "plan_name", label: "Plan" },
      { key: "start_date", label: "Start", type: "date" }, { key: "end_date", label: "End", type: "date" },
      { key: "next_due_date", label: "Balance due date", type: "date" },
      { key: "total_amount_paise", label: "Total bill", type: "money" }, { key: "paid_paise", label: "Paid", type: "money" },
      { key: "balance", label: "Balance", type: "money", value: (r) => Math.max(0, r.total_amount_paise - r.paid_paise) },
      { key: "payment_status", label: "Payment", type: "badge" }
    ],
    summary(rows) {
      const balances = rows.map((r) => Math.max(0, r.total_amount_paise - r.paid_paise));
      return [
        { label: "Members in arrears", value: rows.length },
        { label: "Total balance", value: balances.reduce((n, v) => n + v, 0), type: "money" },
        { label: "Largest balance", value: Math.max(0, ...balances), type: "money" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/gst-register/",
    title: "TAX Register",
    description: "Receipts that include CGST or SGST.",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT p.id, p.receipt_no, p.invoice_no, p.paid_at, p.total_paise, p.cgst_paise, p.sgst_paise, p.status,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone
          FROM payments p JOIN clients c ON c.id=p.client_id
          WHERE p.branch_id=? AND substr(p.paid_at,1,10) BETWEEN ? AND ? AND (p.cgst_paise+p.sgst_paise) > 0
          ${like ? `AND (${CLIENT_SEARCH} OR p.receipt_no LIKE ?)` : ""}
          ORDER BY p.paid_at DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "receipt_no", label: "Receipt" }, { key: "invoice_no", label: "Invoice" },
      { key: "client", label: "Member", type: "client" }, { key: "paid_at", label: "Date", type: "date" },
      { key: "total_paise", label: "Total", type: "money" }, { key: "cgst_paise", label: "CGST", type: "money" },
      { key: "sgst_paise", label: "SGST", type: "money" },
      { key: "tax", label: "Total tax", type: "money", value: (r) => r.cgst_paise + r.sgst_paise },
      { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      const cgst = rows.reduce((n, r) => n + r.cgst_paise, 0);
      const sgst = rows.reduce((n, r) => n + r.sgst_paise, 0);
      return [
        { label: "Tax receipts", value: rows.length },
        { label: "CGST", value: cgst, type: "money" },
        { label: "SGST", value: sgst, type: "money" },
        { label: "Total tax", value: cgst + sgst, type: "money" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/write-off-register/",
    title: "Write Off Register",
    description: "Balances written off by the front desk.",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT w.*, c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, u.name AS created_by_name
          FROM write_offs w LEFT JOIN clients c ON c.id=w.client_id LEFT JOIN users u ON u.id=w.created_by
          WHERE w.branch_id=? AND w.date BETWEEN ? AND ? ${like ? "AND (c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ?)" : ""}
          ORDER BY w.date DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "date", label: "Date", type: "date" }, { key: "client", label: "Member", type: "client" },
      { key: "amount_paise", label: "Written off", type: "money" }, { key: "reason", label: "Reason" },
      { key: "created_by_name", label: "Recorded by" }
    ],
    summary(rows) {
      return [
        { label: "Write offs", value: rows.length },
        { label: "Total written off", value: rows.reduce((n, r) => n + r.amount_paise, 0), type: "money" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/deleted-subs-register/",
    title: "Deleted Subscription Register",
    description: "Subscriptions belonging to deleted members, or individually marked deleted.",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status, c.status AS client_status,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
          FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE s.branch_id=? AND (s.status='deleted' OR c.status='deleted') AND s.start_date BETWEEN ? AND ?
          ${like ? `AND (${CLIENT_SEARCH} OR s.code LIKE ?)` : ""}
          ORDER BY s.start_date DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "code", label: "Subscription" }, { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" }, { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "End", type: "date" }, { key: "total_amount_paise", label: "Total", type: "money" },
      { key: "status", label: "Subscription", type: "badge" }, { key: "client_status", label: "Member", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Deleted subscriptions", value: rows.length },
        { label: "Value", value: rows.reduce((n, r) => n + r.total_amount_paise, 0), type: "money" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/trial-subs-register/",
    title: "Trial Register",
    description: "Subscriptions sold on free-trial plans.",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status, s.payment_status,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
          FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE s.branch_id=? AND pl.is_free_trial=1 AND s.start_date BETWEEN ? AND ?
          ${like ? `AND (${CLIENT_SEARCH} OR s.code LIKE ?)` : ""}
          ORDER BY s.start_date DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "client", label: "Member", type: "client" }, { key: "plan_name", label: "Trial plan" },
      { key: "start_date", label: "Start", type: "date" }, { key: "end_date", label: "End", type: "date" },
      { key: "total_amount_paise", label: "Value", type: "money" }, { key: "status", label: "Status", type: "badge" },
      { key: "payment_status", label: "Payment", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Trials", value: rows.length },
        { label: "Active trials", value: rows.filter((r) => r.status === "active").length },
        { label: "Converted / other", value: rows.filter((r) => r.status !== "active").length }
      ];
    }
  },
  ...["cancel", "transfer", "freeze", "upgrade", "extend", "downgrade"].map((type) => {
    const titles = {
      cancel: "Cancel Subscription Register",
      transfer: "Transfer Register",
      freeze: "Freeze Register",
      upgrade: "Upgrade Register",
      extend: "Extension Register",
      downgrade: "Downgrade Register"
    };
    const descriptions = {
      cancel: "Cancelled memberships with the recorded reason and fee.",
      transfer: "Subscriptions transferred between members.",
      freeze: "Membership freezes with the frozen period.",
      upgrade: "Plan upgrades with the new plan and amount.",
      extend: "Membership extensions with added days and amount.",
      downgrade: "Plan downgrades with the new plan and amount."
    };
    const columns = [
      { key: "client", label: "Member", type: "client" },
      { key: "plan_name", label: "Plan" },
      ...(type === "transfer" ? [{ key: "to_client", label: "Transferred to" }] : []),
      ...(type === "upgrade" || type === "downgrade" ? [{ key: "new_plan_name", label: "New plan" }] : []),
      ...(type === "freeze" || type === "extend" ? [
        { key: "from_date", label: "From", type: "date" },
        { key: "to_date", label: "To", type: "date" },
        { key: "days", label: "Days" }
      ] : []),
      { key: "amount_paise", label: "Amount", type: "money" },
      { key: "fee_paise", label: "Fee", type: "money" },
      { key: "reason", label: "Reason" },
      { key: "created_at", label: "Recorded", type: "datetime" }
    ];
    return {
      path: type === "cancel" ? "/merchant/fitness-center/customers/cancel-subs-register/"
        : type === "transfer" ? "/merchant/fitness-center/customers/transfer-subs-register/"
        : type === "freeze" ? "/merchant/fitness-center/customers/freeze-subs-register/"
        : type === "upgrade" ? "/merchant/fitness-center/customers/upgrade-register/"
        : type === "extend" ? "/merchant/fitness-center/customers/extend-subs-register/"
        : "/merchant/fitness-center/customers/downgrade-subs-register/",
      title: titles[type],
      description: descriptions[type],
      range: "all",
      searchable: true,
      build({ branchId, from, to, like }) {
        return {
          sql: `SELECT e.*, s.code, s.start_date, s.end_date, c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone,
              pl.name AS plan_name, np.name AS new_plan_name, nc.first_name || ' ' || COALESCE(nc.last_name,'') AS to_client
            FROM subscription_events e JOIN subscriptions s ON s.id=e.subscription_id JOIN clients c ON c.id=s.client_id
            JOIN membership_plans pl ON pl.id=s.plan_id LEFT JOIN membership_plans np ON np.id=e.new_plan_id
            LEFT JOIN clients nc ON nc.id=e.new_client_id
            WHERE s.branch_id=? AND e.type=? AND substr(e.created_at,1,10) BETWEEN ? AND ?
            ${like ? `AND (${CLIENT_SEARCH} OR s.code LIKE ?)` : ""}
            ORDER BY e.created_at DESC LIMIT 1000`,
          params: like ? [branchId, type, from, to, like, like, like, like] : [branchId, type, from, to]
        };
      },
      columns,
      summary(rows) {
        return [
          { label: "Records", value: rows.length },
          { label: "Amount", value: rows.reduce((n, r) => n + r.amount_paise, 0), type: "money" },
          { label: "Fees", value: rows.reduce((n, r) => n + r.fee_paise, 0), type: "money" }
        ];
      }
    };
  }),
  {
    path: "/fitness-centers/course-my-orders/",
    title: "Course Orders",
    description: "Program enrolments. Course fees are collected at the front desk and are not linked to a payment gateway.",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT pm.id, pm.joined_at, p.name AS program_name, p.start_date, p.end_date, p.price_paise,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone,
            CASE WHEN p.price_paise=0 THEN 'free' ELSE 'not_collected' END AS fee_status
          FROM program_members pm JOIN programs p ON p.id=pm.program_id JOIN clients c ON c.id=pm.client_id
          WHERE p.branch_id=? AND substr(pm.joined_at,1,10) BETWEEN ? AND ?
          ${like ? `AND (${CLIENT_SEARCH} OR p.name LIKE ?)` : ""}
          ORDER BY pm.joined_at DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "joined_at", label: "Invoice date", type: "date" }, { key: "client", label: "Member", type: "client" },
      { key: "program_name", label: "Course" }, { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "Validity", type: "date" }, { key: "price_paise", label: "Sale amount", type: "money" },
      { key: "fee_status", label: "Payment status", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Course orders", value: rows.length },
        { label: "Recorded value", value: rows.reduce((n, r) => n + r.price_paise, 0), type: "money" },
        { label: "Free enrolments", value: rows.filter((r) => r.price_paise === 0).length }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/updated-receipt-register/",
    title: "Receipt Register Log",
    description: "Receipts ordered by the time they were entered into the system.",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT p.id, p.receipt_no, p.invoice_no, p.paid_at, p.created_at, p.mode, p.total_paise, p.amount_paise, p.status,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name
          FROM payments p JOIN clients c ON c.id=p.client_id
          LEFT JOIN subscriptions s ON s.id=p.subscription_id LEFT JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE p.branch_id=? AND substr(p.created_at,1,10) BETWEEN ? AND ?
          ${like ? `AND (${CLIENT_SEARCH} OR p.receipt_no LIKE ?)` : ""}
          ORDER BY p.created_at DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "invoice_no", label: "Invoice" }, { key: "receipt_no", label: "Receipt" },
      { key: "paid_at", label: "Receipt date", type: "date" }, { key: "created_at", label: "Created", type: "datetime" },
      { key: "client", label: "Member", type: "client" }, { key: "plan_name", label: "Plan" },
      { key: "mode", label: "Mode" }, { key: "total_paise", label: "Bill total", type: "money" },
      { key: "amount_paise", label: "Paid", type: "money" }, { key: "status", label: "Status", type: "badge" }
    ],
    summary(rows) {
      return [
        { label: "Receipts", value: rows.length },
        { label: "Paid total", value: rows.filter((r) => r.status === "paid").reduce((n, r) => n + r.amount_paise, 0), type: "money" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/recurring-subs-register/",
    title: "Recurring Payments Register",
    description: "Subscriptions with an outstanding balance and their next recorded due date.",
    range: "all",
    searchable: true,
    build({ branchId, from, to, like }) {
      return {
        sql: `SELECT s.id, s.code, s.start_date, s.end_date, s.total_amount_paise, s.status, s.payment_status, s.created_at,
            c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone, pl.name AS plan_name,
            (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled') AS paid_paise,
            (SELECT MIN(p.next_due_date) FROM payments p WHERE p.subscription_id=s.id AND p.next_due_date IS NOT NULL) AS next_due_date
          FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE s.branch_id=? AND s.status NOT IN ('cancelled','deleted') AND s.end_date BETWEEN ? AND ?
            AND (s.payment_status IN ('pending','partial') OR s.total_amount_paise > (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled'))
          ${like ? `AND (${CLIENT_SEARCH} OR s.code LIKE ?)` : ""}
          ORDER BY s.end_date DESC LIMIT 1000`,
        params: like ? [branchId, from, to, like, like, like, like] : [branchId, from, to]
      };
    },
    columns: [
      { key: "client", label: "Member", type: "client" }, { key: "created_at", label: "Purchase date", type: "date" },
      { key: "plan_name", label: "Plan" }, { key: "start_date", label: "Start", type: "date" },
      { key: "end_date", label: "End", type: "date" }, { key: "status", label: "Plan status", type: "badge" },
      { key: "total_amount_paise", label: "Total price", type: "money" },
      { key: "balance", label: "Balance", type: "money", value: (r) => Math.max(0, r.total_amount_paise - r.paid_paise) },
      { key: "paid_paise", label: "Paid", type: "money" }, { key: "next_due_date", label: "Next due date", type: "date" }
    ],
    summary(rows) {
      return [
        { label: "Recurring plans", value: rows.length },
        { label: "Outstanding", value: rows.reduce((n, r) => n + Math.max(0, r.total_amount_paise - r.paid_paise), 0), type: "money" }
      ];
    }
  }
];

export const REGISTER_MAP = new Map(REGISTERS.map((def) => [def.path, def]));

export { memberColumns };
